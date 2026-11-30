/*
 * An organisation's VAT registration, as recorded on its company profile.
 *
 * Only the facts a VAT return needs: the registration number, the accounting
 * scheme, and which months the quarters end in. Nothing here files anything.
 */

export const VAT_SCHEMES = ['standard', 'flat_rate', 'cash'] as const;
export type VatScheme = (typeof VAT_SCHEMES)[number];

/*
 * Named by the months the VAT quarters end in, or monthly returns.
 */
export const VAT_QUARTER_PATTERNS = [
  'jan_apr_jul_oct',
  'feb_may_aug_nov',
  'mar_jun_sep_dec',
  'monthly',
] as const;
export type VatQuarterPattern = (typeof VAT_QUARTER_PATTERNS)[number];

/*
 * A GB VAT number: 9 digits, or 12 for a branch trader, optionally prefixed
 * GB; or a government department (GD) or health authority (HA) number of 3
 * digits, which always carries the prefix.
 */
export const GB_VAT_NUMBER_PATTERN = /^(GB)?\d{9}(\d{3})?$|^GB(GD|HA)\d{3}$/;

/**
 * Normalises a VAT number as people type it: spaces dropped, uppercased.
 * Blank input becomes null so the field can be cleared.
 * @param {string | null | undefined} value
 * @returns {string | null}
 */
export const normaliseVatNumber = (
  value: string | null | undefined,
): string | null => {
  if (value === null || value === undefined) return null;
  const normalised = String(value).replace(/\s+/g, '').toUpperCase();

  return normalised === '' ? null : normalised;
};

/**
 * Whether the given, already normalised, value is a GB VAT number.
 * @param {string} value
 * @returns {boolean}
 */
export const isGbVatNumber = (value: string): boolean =>
  GB_VAT_NUMBER_PATTERN.test(value);
