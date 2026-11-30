/*
 * The allowable/disallowable split (GLOSSARY.md, "Allowable expense",
 * "Disallowable expense", "Business use percentage"): how much of an
 * account's amount in the self-employment summary is an allowable expense
 * and how much is disallowable.
 *
 * Allowable is the amount times the business use percentage, to the penny;
 * the rest, including any part of a penny, is disallowable, so the two
 * always add up to the amount and the allowable share is never overstated.
 * A disallowable account reports everything as disallowable. A refund
 * (a negative amount) splits as the mirror of the cost it reverses.
 *
 * Only the self-employment summary and its API read the split: the ledger
 * and every other report keep the whole amount.
 */

/** What decides an account's split. */
export interface BusinessUse {
  disallowable: boolean;
  /** 0 to 100; null or undefined means 100. */
  businessUsePercent: number | null | undefined;
}

/** An amount split, in pence. */
export interface AllowableSplit {
  allowable: number;
  disallowable: number;
}

/** The business use percentage an account has when none is set. */
export const DEFAULT_BUSINESS_USE_PERCENT = 100;

/**
 * Splits an amount in pence into its allowable and disallowable parts.
 * @param {number} pence - Whole pence, may be negative.
 * @param {BusinessUse} use
 * @returns {AllowableSplit} in pence; the parts add up to `pence`.
 */
export const splitAllowable = (
  pence: number,
  use: BusinessUse,
): AllowableSplit => {
  if (use.disallowable) return { allowable: 0, disallowable: pence };

  const percent = use.businessUsePercent ?? DEFAULT_BUSINESS_USE_PERCENT;
  // Integer arithmetic, so no floating-point error decides a penny.
  const allowable =
    Math.sign(pence) * Math.floor((Math.abs(pence) * percent) / 100) || 0;

  return { allowable, disallowable: pence - allowable };
};
