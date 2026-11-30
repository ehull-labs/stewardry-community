/**
 * A box of the self-employment summary: its key, its kind, its accounts and
 * any number of money columns (amount, and allowable and disallowable when
 * the summary splits them).
 */
export interface LayoutBox {
  key: string;
  kind: string;
  accountIds: number[];
  /** Whether the General Ledger on its accounts totals the same. */
  drillDown?: boolean;
  [column: string]: unknown;
}

/** A short layout (SA103S) box, as the summary describes it. */
export interface ShortLayoutBoxDefinition {
  key: string;
  kind: string;
  /** The full (SA103F) boxes summed into it. */
  boxes: readonly string[];
}

const toPence = (amount: number) => Math.round(amount * 100);

/**
 * The short layout's boxes from the full layout's: each short box sums every
 * money column of the full boxes it names, penny-exact, and lists their
 * accounts once each. A full box missing from `boxes` counts as nothing. A
 * short box drills down when it has postings and every full box in it with
 * postings does.
 * @param {LayoutBox[]} boxes - The full layout's boxes.
 * @param {ShortLayoutBoxDefinition[]} shortLayout - The short boxes, in order.
 * @returns {LayoutBox[]} The short boxes, in `shortLayout` order.
 */
export const shortLayoutBoxes = (
  boxes: readonly LayoutBox[],
  shortLayout: readonly ShortLayoutBoxDefinition[],
): LayoutBox[] => {
  const byKey = new Map(boxes.map((box) => [box.key, box]));
  const columns = [
    ...new Set(
      boxes.flatMap((box) =>
        Object.keys(box).filter((column) => typeof box[column] === 'number'),
      ),
    ),
  ];

  return shortLayout.map((shortBox) => {
    const parts = shortBox.boxes
      .map((key) => byKey.get(key))
      .filter((box): box is LayoutBox => Boolean(box));
    const sums = Object.fromEntries(
      columns.map((column) => [
        column,
        parts.reduce(
          (pence, box) => pence + toPence(Number(box[column]) || 0),
          0,
        ) / 100,
      ]),
    );
    if (!('amount' in sums)) sums.amount = 0;

    return {
      key: shortBox.key,
      kind: shortBox.kind,
      ...sums,
      accountIds: [...new Set(parts.flatMap((box) => box.accountIds))],
      drillDown:
        parts.some((box) => box.accountIds.length > 0) &&
        parts
          .filter((box) => box.accountIds.length > 0)
          .every((box) => box.drillDown === true),
    };
  });
};
