/*
 * The legal form of the business a UK organisation keeps books for. Null
 * means not chosen yet: an organisation outside Great Britain, or one that
 * existed before business types did. Changing it never changes the books an
 * organisation already has (ADR 0005).
 */
export const BUSINESS_TYPES = [
  'sole_trader',
  'partnership',
  'limited_company',
  'llp',
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

/**
 * Whether an organisation of this business type reports to HMRC through
 * Self Assessment's self-employment pages: only sole traders and
 * partnerships do. Tax categories, business use, use of home and the
 * self-employment summary are theirs alone; limited companies and LLPs, and
 * organisations with no business type, have none of them.
 * @param {BusinessType | null | undefined} businessType
 * @returns {boolean}
 */
export const usesSelfAssessment = (
  businessType: BusinessType | null | undefined,
): boolean => businessType === 'sole_trader' || businessType === 'partnership';

/** Only organisations in Great Britain have a business type. */
export const BUSINESS_TYPE_LOCATION = 'GB';

/**
 * Whether an organisation in the given location takes a business type.
 * @param {string | null | undefined} location - ISO 3166-1 alpha-2 code.
 * @returns {boolean}
 */
export const hasBusinessType = (location: string | null | undefined) =>
  location === BUSINESS_TYPE_LOCATION;

/** A Unique Taxpayer Reference: 10 digits. */
export const UTR_PATTERN = /^\d{10}$/;

/**
 * Normalises a UTR as people type it, spaces dropped. Blank input becomes
 * null so the field can be cleared.
 * @param {string | null | undefined} value
 * @returns {string | null}
 */
export const normaliseUtr = (
  value: string | null | undefined,
): string | null => {
  if (value === null || value === undefined) return null;
  const normalised = String(value).replace(/\s+/g, '');

  return normalised === '' ? null : normalised;
};

/**
 * Blank text becomes null, everything else is trimmed.
 * @param {string | null | undefined} value
 * @returns {string | null}
 */
export const normaliseOptionalText = (
  value: string | null | undefined,
): string | null => {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();

  return trimmed === '' ? null : trimmed;
};
