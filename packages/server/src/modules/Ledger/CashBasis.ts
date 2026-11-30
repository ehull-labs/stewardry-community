/*
 * Cash basis is the accrual ledger moved to the day the money moves.
 *
 * An invoice posts its income, VAT, discount and adjustment against the
 * debtor on the invoice date; on cash basis the same lines belong to each
 * payment, in proportion to what it paid. So a payment's cash-basis entries
 * are the invoice's own accrual entries less the debtor line, scaled by the
 * share paid and dated on the payment. Bills, credit note refunds and vendor
 * credit refunds work the same way against the creditor.
 *
 * Deriving them from the document's ledger, rather than from its lines again,
 * keeps every rule of the accrual writer (line and document discounts, VAT
 * after the document discount, adjustments) without repeating it.
 *
 * Kept free of path aliases and Nest: the tenant migration that backfills
 * historical payments uses the same arithmetic on the stored rows.
 */
import { AccountingBasis } from '../../common/types/AccountingBasis';
import type { ILedgerEntry } from './types/Ledger.types';

export interface DebitCredit {
  debit: number;
  credit: number;
}

const round2 = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const netCredit = (lines: DebitCredit[]) =>
  lines.reduce((sum, line) => sum + (line.credit || 0) - (line.debit || 0), 0);

/**
 * Scales the lines so their net credit (credits less debits) comes to
 * `target`, rounds each to the penny, and puts what rounding leaves over on
 * the largest line, so the result always nets to `target` exactly.
 *
 * Returns nothing when there is nothing to share out, or when the target
 * points the other way from the lines (which would turn credits into debits).
 * @param {T[]} lines
 * @param {number} target - The net credit the scaled lines must come to.
 * @returns {T[]}
 */
export const apportionLines = <T extends DebitCredit>(
  lines: T[],
  target: number,
): T[] => {
  const original = netCredit(lines);

  if (Math.abs(original) < 1e-9 || Math.abs(round2(target)) < 0.005) {
    return [];
  }
  const factor = target / original;

  if (factor <= 0) {
    return [];
  }
  const scaled = lines
    .map((line) => ({
      ...line,
      debit: round2((line.debit || 0) * factor),
      credit: round2((line.credit || 0) * factor),
    }))
    .filter((line) => line.debit || line.credit);

  if (scaled.length === 0) {
    return [];
  }
  const residual = round2(round2(target) - netCredit(scaled));

  if (residual !== 0) {
    const largest = scaled.reduce((max, line) =>
      Math.abs(line.credit - line.debit) > Math.abs(max.credit - max.debit)
        ? line
        : max,
    );
    if (largest.credit >= largest.debit) {
      largest.credit = round2(largest.credit + residual);
    } else {
      largest.debit = round2(largest.debit - residual);
    }
  }
  return scaled;
};

/**
 * The share of a document a settlement covers, in the document's currency:
 * never below nothing nor above the whole document.
 * @param {number} settledAmount
 * @param {number} documentTotal
 * @returns {number}
 */
export const settledShare = (
  settledAmount: number,
  documentTotal: number,
): number => {
  if (!documentTotal || documentTotal <= 0 || !settledAmount) {
    return 0;
  }
  return Math.min(Math.max(settledAmount / documentTotal, 0), 1);
};

export interface CashBasisSettlement {
  /**
   * The settled document's accrual ledger entries.
   */
  documentEntries: ILedgerEntry[];

  /**
   * Picks the document's debtor or creditor line, which the settlement
   * replaces with the bank.
   */
  isControlEntry: (entry: ILedgerEntry) => boolean;

  /**
   * The share of the document settled, from `settledShare`.
   */
  share: number;

  /**
   * What the entries take from the settlement: its date, type, id, numbers,
   * currency, branch and author.
   */
  common: Partial<ILedgerEntry>;
}

/**
 * The cash-basis entries one settlement brings across from its document.
 * Their net credit is the document's control line times the share, so for an
 * invoice they credit income and VAT by the share of the invoice paid, and for
 * a bill they debit its costs and VAT.
 * @param {CashBasisSettlement} settlement
 * @returns {ILedgerEntry[]}
 */
export const getCashBasisSettlementEntries = ({
  documentEntries,
  isControlEntry,
  share,
  common,
}: CashBasisSettlement): ILedgerEntry[] => {
  if (share <= 0) return [];

  const controlEntries = documentEntries.filter(isControlEntry);
  const lines = documentEntries.filter(
    (entry) => !isControlEntry(entry) && (entry.debit || entry.credit),
  );
  const target = -netCredit(controlEntries) * share;

  return apportionLines(lines, target).map((line) => ({
    ...line,
    ...common,
    debit: line.debit,
    credit: line.credit,
    accountId: line.accountId,
    accountNormal: line.accountNormal,
    contactId: line.contactId,
    itemId: line.itemId,
    projectId: line.projectId ?? common.projectId,
    note: line.note,
    taxRateId: line.taxRateId,
    taxRate: line.taxRate,
    index: line.index,
    indexGroup: 50 + (line.indexGroup || 0),
    costable: false,
    entryId: undefined,
    basis: AccountingBasis.Cash,
  }));
};

/**
 * The cash-basis line that makes the entries come to `expectedNetCredit`:
 * on a foreign-currency payment, the exchange difference between the
 * document's rate and the payment's; on an overpayment, the amount left with
 * the customer. Nothing when they already agree to the penny.
 * @param {ILedgerEntry[]} entries
 * @param {number} expectedNetCredit
 * @param {Partial<ILedgerEntry>} entry - The line's account and metadata.
 * @returns {ILedgerEntry[]}
 */
export const getCashBasisDifferenceEntries = (
  entries: DebitCredit[],
  expectedNetCredit: number,
  entry: Partial<ILedgerEntry>,
): ILedgerEntry[] => {
  const difference = round2(expectedNetCredit - netCredit(entries));

  if (Math.abs(difference) < 0.005) {
    return [];
  }
  return [
    {
      ...entry,
      credit: difference > 0 ? difference : 0,
      debit: difference < 0 ? -difference : 0,
      basis: AccountingBasis.Cash,
    } as ILedgerEntry,
  ];
};

/**
 * The net credit of the given entries, rounded to the penny.
 * @param {DebitCredit[]} entries
 * @returns {number}
 */
export const getNetCredit = (entries: DebitCredit[]): number =>
  round2(netCredit(entries));

export { round2 as roundToPenny };
