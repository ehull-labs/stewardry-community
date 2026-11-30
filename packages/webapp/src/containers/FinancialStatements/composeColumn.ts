import * as R from 'ramda';

/**
 * Applies a chain of conditional mappers to one financial report column.
 *
 * Every report builds its table columns the same way: take the column the
 * server sent, run it past a list of `R.when(isColumnKey(...), mapper)`
 * branches, and keep whatever the matching branch returned.
 *
 * Ramda cannot type that chain. `R.when` widens each step to
 * `mapped | identity`, and folding those through `R.compose` collapses to a
 * union with `(a: never) => never`, which no longer matches the column type the
 * mappers actually return — so the call and its result are both rejected. The
 * branches do all map a column to a column, so asserting that here is honest,
 * and doing it in one place spares every report file its own escape hatch.
 *
 * @param branches - Conditional mappers, applied right to left as `R.compose`.
 * @returns A function from the server's column to the mapped table column.
 */
export const composeColumn =
  <TColumn>(...branches: Array<(column: any) => any>) =>
  (column: unknown): TColumn =>
    (R.compose as (...fns: Array<(x: any) => any>) => (x: unknown) => TColumn)(
      ...branches,
    )(column);
