import { sumBy } from 'lodash';
import { DiscountType } from '@/common/types/Discount';
import { ItemEntry } from './models/ItemEntry';

/**
 * A document discount comes off the whole document after every line
 * discount, and VAT is due on what is actually charged. So it lowers each
 * line's VAT in proportion: a 10% document discount takes 10% off every
 * line's VAT. These helpers keep that one rule in one place for the stored
 * tax, the ledger and the totals of invoices, receipts, credit notes, bills
 * and vendor credits.
 */
export interface DiscountableDocument {
  discount?: number | null;
  discountType?: DiscountType | string | null;
  isInclusiveTax?: boolean | number | null;
}

/**
 * The document discount for the given subtotal (the lines after their own
 * discounts). A document with no discount type is a percentage.
 */
export const getDocumentDiscountAmount = (
  document: DiscountableDocument,
  subtotal: number,
): number => {
  const discount = document.discount || 0;
  return document.discountType === DiscountType.Amount
    ? discount
    : subtotal * (discount / 100);
};

/**
 * The share of the subtotal the document discount takes away, from 0 to 1.
 */
export const getDocumentDiscountRatio = (
  document: DiscountableDocument,
  subtotal: number,
): number => {
  if (!subtotal || subtotal <= 0) return 0;
  const ratio = getDocumentDiscountAmount(document, subtotal) / subtotal;
  return Math.min(Math.max(ratio, 0), 1);
};

/**
 * A line's VAT once the document discount has taken its share.
 */
export const getEntryTaxAfterDocumentDiscount = (
  entry: Pick<ItemEntry, 'taxAmount'>,
  ratio: number,
): number => (entry.taxAmount || 0) * (1 - ratio);

/**
 * The VAT the document discount takes away from the lines.
 */
export const getDocumentDiscountTax = (
  entries: Array<Pick<ItemEntry, 'taxAmount'>>,
  ratio: number,
): number => sumBy(entries, (entry) => entry.taxAmount || 0) * ratio;

/**
 * The document discount without VAT: what income (or cost) actually loses.
 * On a document whose prices include VAT, the discount includes VAT too, and
 * the VAT part has already come off the VAT line.
 */
export const getDocumentDiscountExcludingTax = (
  document: DiscountableDocument & { discountAmount: number },
  entries: Array<Pick<ItemEntry, 'taxAmount'>>,
  ratio: number,
): number =>
  document.isInclusiveTax
    ? document.discountAmount - getDocumentDiscountTax(entries, ratio)
    : document.discountAmount;
