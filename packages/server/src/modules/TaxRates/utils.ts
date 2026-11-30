/**
 * Get inclusive tax amount.
 * @param {number} amount
 * @param {number} taxRate
 * @returns {number}
 */
export const getInclusiveTaxAmount = (amount: number, taxRate: number) => {
  return (amount * taxRate) / (100 + taxRate);
};

/**
 * Get exclusive tax amount.
 * @param {number} amount
 * @param {number} taxRate
 * @returns {number}
 */
export const getExlusiveTaxAmount = (amount: number, taxRate: number) => {
  return (amount * taxRate) / 100;
};

/**
 * What a customer or vendor credit can be spent on: its lines, plus the tax
 * when the lines exclude it. Refunds and applications are measured against
 * this, so a credit's VAT can be spent along with the rest of it.
 * @param {number} amount - The sum of the document's lines.
 * @param {boolean} isInclusiveTax
 * @param {number} taxAmountWithheld
 * @returns {number}
 */
export const getCreditableAmount = (
  amount: number,
  isInclusiveTax: boolean,
  taxAmountWithheld: number,
) => {
  return isInclusiveTax ? amount : amount + (taxAmountWithheld || 0);
};

/**
 * The SQL counterpart of `getCreditableAmount`.
 */
export const CREDITABLE_AMOUNT_SQL = `(COALESCE(AMOUNT) + IF(IS_INCLUSIVE_TAX, 0, COALESCE(TAX_AMOUNT_WITHHELD, 0)))`;
