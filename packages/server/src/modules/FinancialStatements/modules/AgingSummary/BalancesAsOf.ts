import { defaultTo } from 'lodash';
import * as moment from 'moment';

/**
 * Amounts settled against each document on or before the report date,
 * keyed by document id.
 */
export interface SettledAsOf {
  payments: Map<number, number>;
  credits: Map<number, number>;
}

interface AgingDocument {
  id: number;
  paymentAmount: number;
  creditedAmount: number;
  dueAmount: number;
}

interface WrittenOffDocument extends AgingDocument {
  writtenoffAmount: number;
  writtenoffAt?: Date | string | null;
}

/**
 * Turns `[{ id, amount }]` rows into an id → amount map.
 */
export const toAmountMap = (rows: object[]): Map<number, number> =>
  new Map(
    (rows as Array<{ id: number; amount: number | string | null }>).map(
      (row) => [row.id, Number(defaultTo(row.amount, 0))],
    ),
  );

const toDate = (date: Date | string) => moment(date).format('YYYY-MM-DD');

const isOnOrBefore = (
  date: Date | string | null | undefined,
  asDate: Date | string,
) => !!date && toDate(date) <= toDate(asDate);

/**
 * Rewinds each document to what was owed on it at the report date, and keeps
 * only those with something still owed then.
 *
 * The stored payment, credit and write-off counters include everything settled
 * since, so they are replaced with the settlements dated on or before the
 * report date.
 */
export function balancesAsOf<T extends AgingDocument>(
  documents: T[],
  settled: SettledAsOf,
  asDate: Date | string,
): T[] {
  return documents.filter((document) => {
    document.paymentAmount = settled.payments.get(document.id) ?? 0;
    document.creditedAmount = settled.credits.get(document.id) ?? 0;

    if ('writtenoffAmount' in document) {
      const writtenOff = document as unknown as WrittenOffDocument;

      if (!isOnOrBefore(writtenOff.writtenoffAt, asDate)) {
        writtenOff.writtenoffAmount = 0;
      }
    }
    return document.dueAmount > 0;
  });
}
