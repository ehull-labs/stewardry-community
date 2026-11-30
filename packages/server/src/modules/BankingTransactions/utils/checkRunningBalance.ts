/**
 * One statement line as the running-balance check reads it: where it sits in
 * the file, its date, its signed amount (positive = money in) and the
 * balance the bank printed after it.
 */
export interface StatementBalanceLine {
  rowNumber: number;
  /** YYYY-MM-DD, or undefined when the date could not be read. */
  date?: string;
  amount: number;
  balance: number;
}

/** A place where the printed balance doesn't follow from the line before. */
export interface StatementBalanceBreak {
  rowNumber: number;
  previousRowNumber: number;
  /** The balance the previous line and this line's amount add up to. */
  expected: number;
  /** The balance the bank printed on this line. */
  actual: number;
}

export interface StatementBalanceCheck {
  /** How the file lists its lines. */
  order: 'oldest_first' | 'newest_first';
  /** The balance before the earliest line. */
  openingBalance: number;
  /** The balance after the latest line. */
  closingBalance: number;
  breaks: StatementBalanceBreak[];
}

const toPence = (value: number) => Math.round(value * 100);

/** The breaks when the lines are read in the given (chronological) order. */
const breaksIn = (lines: StatementBalanceLine[]): StatementBalanceBreak[] => {
  const breaks: StatementBalanceBreak[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const previous = lines[i - 1];
    const line = lines[i];
    const expected = (toPence(previous.balance) + toPence(line.amount)) / 100;
    if (toPence(expected) !== toPence(line.balance)) {
      breaks.push({
        rowNumber: line.rowNumber,
        previousRowNumber: previous.rowNumber,
        expected,
        actual: line.balance,
      });
    }
  }
  return breaks;
};

/**
 * Checks that each line of a statement moves the running balance by its own
 * amount, which finds a line that is missing or repeated in the file.
 *
 * Banks list lines oldest first or newest first. The dates decide which
 * when the first and last lines differ; when they don't (one day's lines,
 * or unreadable dates), the order with fewer breaks is taken.
 *
 * Returns null when fewer than two lines carry a balance, since there is
 * nothing to check.
 * @param {StatementBalanceLine[]} lines - In file order.
 * @returns {StatementBalanceCheck | null}
 */
export function checkRunningBalance(
  lines: StatementBalanceLine[],
): StatementBalanceCheck | null {
  if (lines.length < 2) return null;

  const first = lines[0].date;
  const last = lines[lines.length - 1].date;
  const oldestFirst = [...lines];
  const newestFirst = [...lines].reverse();

  let order: StatementBalanceCheck['order'];
  if (first && last && first !== last) {
    order = first < last ? 'oldest_first' : 'newest_first';
  } else {
    order =
      breaksIn(newestFirst).length < breaksIn(oldestFirst).length
        ? 'newest_first'
        : 'oldest_first';
  }
  const chronological = order === 'oldest_first' ? oldestFirst : newestFirst;
  const earliest = chronological[0];
  const latest = chronological[chronological.length - 1];

  return {
    order,
    openingBalance:
      (toPence(earliest.balance) - toPence(earliest.amount)) / 100,
    closingBalance: latest.balance,
    breaks: breaksIn(chronological),
  };
}
