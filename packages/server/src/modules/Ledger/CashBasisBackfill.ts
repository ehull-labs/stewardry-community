/*
 * Builds the cash-basis rows of a payment or refund recorded before the
 * ledger had a basis, from what is already stored.
 *
 * The live writers rebuild the paid document's accrual ledger in memory; for
 * history the stored rows are that ledger, exactly as the accrual reports
 * show it. Each settlement gets the paid document's rows less its debtor or
 * creditor row, scaled by the share paid and dated on the settlement, the same
 * arithmetic as `getCashBasisSettlementEntries`.
 *
 * Plain rows in, plain rows out (camelCase, as the tenant knex's snake case
 * mappers return them), so the tenant migration can use it without Nest. No
 * path aliases for that reason.
 */
import {
  apportionLines,
  DebitCredit,
  getNetCredit,
  roundToPenny,
} from './CashBasis';

export interface StoredLedgerRow {
  id?: number;
  credit: number | string | null;
  debit: number | string | null;
  accountId: number;
  contactId?: number | null;
  costable?: boolean | number | null;
  indexGroup?: number | null;
  [column: string]: unknown;
}

export interface BackfillDocument {
  /** The paid document's stored rows. */
  rows: StoredLedgerRow[];
  /** What the settlement paid of it, in the document's currency. */
  paidAmount: number;
  /** The document's exchange rate to the base currency. */
  exchangeRate: number;
}

export interface BackfillSettlement {
  /** The settlement's own stored rows: bank, debtor or creditor, exchange. */
  rows: StoredLedgerRow[];
  documents: BackfillDocument[];
  /**
   * The part of the settlement applied to no document, as a net credit in the
   * base currency (a payment received is positive, a payment made negative).
   */
  unappliedNetCredit?: number;
}

export interface BackfillAccounts {
  /** Debtor and creditor accounts: the lines a settlement stands in for. */
  controlAccountIds: Set<number>;
  /** The exchange gain or loss account, when the organisation has one. */
  exchangeAccountId?: number | null;
}

/**
 * Settlement columns the cash rows take over from the document's rows.
 */
const SETTLEMENT_COLUMNS = [
  'referenceType',
  'referenceId',
  'transactionType',
  'transactionNumber',
  'referenceNumber',
  'date',
  'currencyCode',
  'exchangeRate',
  'branchId',
  'userId',
  'createdAt',
];

const toNumber = (value: unknown) => Number(value) || 0;

const normalise = (row: StoredLedgerRow) => ({
  ...row,
  credit: toNumber(row.credit),
  debit: toNumber(row.debit),
});

const pick = (row: StoredLedgerRow) =>
  Object.fromEntries(SETTLEMENT_COLUMNS.map((key) => [key, row[key]]));

/**
 * The cash-basis rows of one historical settlement, ready to insert.
 * @param {BackfillSettlement} settlement
 * @param {BackfillAccounts} accounts
 * @returns {StoredLedgerRow[]}
 */
export const buildCashBasisBackfillRows = (
  settlement: BackfillSettlement,
  accounts: BackfillAccounts,
): StoredLedgerRow[] => {
  const { controlAccountIds, exchangeAccountId } = accounts;
  const isControl = (row: StoredLedgerRow) =>
    controlAccountIds.has(row.accountId);

  const rows = settlement.rows.map(normalise);
  const controlRow = rows.find(isControl);
  const general = rows.filter(
    (row) => !isControl(row) && row.accountId !== exchangeAccountId,
  );
  if (general.length === 0 || !controlRow) return [];

  // The bank moved this much; the cash rows must answer it exactly.
  const expected = -getNetCredit(general);
  const common = pick(general[0]);

  const toCashRow = (row: StoredLedgerRow, extra: Partial<StoredLedgerRow>) => {
    const rest = { ...row };
    delete rest.id;

    return {
      ...rest,
      ...common,
      costable: false,
      basis: 'cash',
      ...extra,
    } as StoredLedgerRow;
  };

  const settled = settlement.documents.flatMap((document) => {
    const documentRows = document.rows
      .map(normalise)
      .filter((row) => !row.costable);
    const control = documentRows.filter(isControl);
    const lines = documentRows.filter(
      (row) => !isControl(row) && (row.credit || row.debit),
    );
    const controlNet = getNetCredit(control);
    const paidLocal = document.paidAmount * (document.exchangeRate || 1);
    const target =
      -Math.sign(controlNet) * Math.min(paidLocal, Math.abs(controlNet));

    return apportionLines(lines, target).map((line) =>
      toCashRow(line, { indexGroup: 50 + toNumber(line.indexGroup) }),
    );
  });

  const controlLine = (amount: number) =>
    toCashRow(controlRow, {
      credit: amount > 0 ? amount : 0,
      debit: amount < 0 ? -amount : 0,
      indexGroup: 50,
    });

  if (settled.length === 0) {
    return expected ? [controlLine(expected)] : [];
  }
  const unapplied = roundToPenny(settlement.unappliedNetCredit || 0);
  const result = unapplied ? [...settled, controlLine(unapplied)] : settled;
  const difference = roundToPenny(
    expected - getNetCredit(result as DebitCredit[]),
  );

  if (Math.abs(difference) < 0.005) return result;

  // The exchange difference between the documents' rates and the bank's.
  const differenceRow = exchangeAccountId
    ? toCashRow(controlRow, {
        accountId: exchangeAccountId,
        contactId: null,
        exchangeRate: 1,
        credit: difference > 0 ? difference : 0,
        debit: difference < 0 ? -difference : 0,
        indexGroup: 50,
      })
    : controlLine(difference);

  return [...result, differenceRow];
};
