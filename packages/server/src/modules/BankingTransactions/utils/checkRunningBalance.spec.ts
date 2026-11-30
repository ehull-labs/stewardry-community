import { checkRunningBalance } from './checkRunningBalance';

// A clean statement, oldest first: opening 1,000.00.
const oldestFirst = [
  { rowNumber: 1, date: '2026-03-01', amount: -45.2, balance: 954.8 },
  { rowNumber: 2, date: '2026-03-02', amount: 1200, balance: 2154.8 },
  { rowNumber: 3, date: '2026-03-02', amount: -0.1, balance: 2154.7 },
  { rowNumber: 4, date: '2026-03-05', amount: -154.7, balance: 2000 },
];

/** The same lines as the bank would export them newest first. */
const newestFirst = () =>
  [...oldestFirst].reverse().map((line, i) => ({ ...line, rowNumber: i + 1 }));

describe('checkRunningBalance', () => {
  it('finds nothing wrong with a clean oldest-first statement', () => {
    expect(checkRunningBalance(oldestFirst)).toEqual({
      order: 'oldest_first',
      openingBalance: 1000,
      closingBalance: 2000,
      breaks: [],
    });
  });

  it('reads a newest-first statement from the bottom up', () => {
    expect(checkRunningBalance(newestFirst())).toEqual({
      order: 'newest_first',
      openingBalance: 1000,
      closingBalance: 2000,
      breaks: [],
    });
  });

  it('flags the line after a missing one', () => {
    const missing = oldestFirst.filter((line) => line.rowNumber !== 2);
    expect(checkRunningBalance(missing)?.breaks).toEqual([
      { rowNumber: 3, previousRowNumber: 1, expected: 954.7, actual: 2154.7 },
    ]);
  });

  it('flags a line repeated in the file', () => {
    const repeated = [
      ...oldestFirst.slice(0, 2),
      { ...oldestFirst[1], rowNumber: 3 },
      ...oldestFirst.slice(2).map((line) => ({
        ...line,
        rowNumber: line.rowNumber + 1,
      })),
    ];
    expect(checkRunningBalance(repeated)?.breaks).toEqual([
      { rowNumber: 3, previousRowNumber: 2, expected: 3354.8, actual: 2154.8 },
    ]);
  });

  it('works out the order from the balances when all lines share a date', () => {
    const oneDay = newestFirst().map((line) => ({
      ...line,
      date: '2026-03-02',
    }));
    expect(checkRunningBalance(oneDay)).toMatchObject({
      order: 'newest_first',
      breaks: [],
    });
  });

  it('adds up in pence, so floating point never makes a false break', () => {
    const pennies = [
      { rowNumber: 1, date: '2026-03-01', amount: 0.1, balance: 0.1 },
      { rowNumber: 2, date: '2026-03-01', amount: 0.2, balance: 0.3 },
    ];
    expect(checkRunningBalance(pennies)?.breaks).toEqual([]);
  });

  it('has nothing to check with fewer than two balances', () => {
    expect(checkRunningBalance([oldestFirst[0]])).toBeNull();
    expect(checkRunningBalance([])).toBeNull();
  });
});
