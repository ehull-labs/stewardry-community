import { TaxType } from '@/interfaces/TaxRates';
import { formattedAmount } from '@/utils';

type TaxedEntry = { taxAmount?: string | number | null };

/**
 * The tax type a saved document was entered with.
 */
export const getDocumentTaxType = (document: {
  isInclusiveTax?: boolean | null;
}): TaxType =>
  document.isInclusiveTax ? TaxType.Inclusive : TaxType.Exclusive;

/**
 * The tax on a document's entries.
 */
export const getEntriesTaxAmount = (entries: TaxedEntry[]): number =>
  entries.reduce((total, entry) => total + (Number(entry.taxAmount) || 0), 0);

/**
 * The share of the subtotal a document discount takes away, from 0 to 1.
 * VAT is due on what is actually charged, so a document discount lowers every
 * line's VAT by this share (the server applies the same rule).
 */
export const getDocumentDiscountRatio = (
  subtotal: number,
  discountAmount: number,
): number =>
  subtotal > 0 ? Math.min(Math.max(discountAmount / subtotal, 0), 1) : 0;

/**
 * The entries' tax once a document discount has taken its share.
 */
export const getTaxAfterDocumentDiscount = (
  taxAmount: number,
  subtotal: number,
  discountAmount: number,
): number =>
  taxAmount * (1 - getDocumentDiscountRatio(subtotal, discountAmount));

/**
 * A document's total: entered amounts already hold inclusive tax, so only
 * exclusive tax adds to them. `taxAmount` is the entries' tax before the
 * document discount, which lowers it here.
 */
export const getDocumentTotal = ({
  subtotal,
  discountAmount,
  adjustmentAmount,
  taxAmount,
  taxType,
}: {
  subtotal: number;
  discountAmount: number;
  adjustmentAmount: number;
  taxAmount: number;
  taxType: TaxType;
}): number =>
  subtotal -
  discountAmount +
  adjustmentAmount +
  (taxType === TaxType.Exclusive
    ? getTaxAfterDocumentDiscount(taxAmount, subtotal, discountAmount)
    : 0);

/**
 * The tax rate of a line for a request. A line with no tax rate leaves it out:
 * the API refuses a blank one, and clears the rate of a line sent without it.
 */
export const getEntryTaxRequest = (entry: {
  taxRateId?: string | number | null;
}): { taxRateId?: string | number } =>
  entry.taxRateId ? { taxRateId: entry.taxRateId } : {};

/**
 * Lowers each aggregated tax rate line by the document discount's share.
 */
export const applyDocumentDiscountToTaxRates = <
  T extends { taxAmount: number; taxAmountFormatted?: string },
>(
  taxRates: T[],
  subtotal: number,
  discountAmount: number,
  currencyCode: string,
): T[] => {
  const ratio = getDocumentDiscountRatio(subtotal, discountAmount);
  if (ratio === 0) return taxRates;

  return taxRates.map((taxRate) => {
    const taxAmount = taxRate.taxAmount * (1 - ratio);
    return {
      ...taxRate,
      taxAmount,
      taxAmountFormatted: formattedAmount(taxAmount, currencyCode),
    };
  });
};
