import type { components } from '@bigcapital/sdk-ts';

/** The business types the server's API takes, from the generated SDK schema. */
type ApiBusinessType = NonNullable<
  components['schemas']['UpdateOrganizationDto']['businessType']
>;

/*
 * The legal form of a UK business (GLOSSARY.md, "Business type"). Only an
 * organisation in Great Britain has one; the server requires it when such an
 * organisation is built and refuses it for any other location.
 *
 * Typed against the generated SDK schema both ways: an entry the server does
 * not take fails `satisfies`, and a business type the server adds fails the
 * exhaustiveness check below, so a server-side change fails the typecheck
 * here rather than drifting silently.
 */
export const BUSINESS_TYPES = [
  'sole_trader',
  'partnership',
  'limited_company',
  'llp',
] as const satisfies readonly ApiBusinessType[];
export type BusinessType = (typeof BUSINESS_TYPES)[number];

/** Every business type the server takes is in BUSINESS_TYPES. */
type MissingBusinessTypes = Exclude<ApiBusinessType, BusinessType>;
export const BUSINESS_TYPES_ARE_EXHAUSTIVE: [MissingBusinessTypes] extends [
  never,
]
  ? true
  : MissingBusinessTypes = true;

/**
 * Whether an organisation of this business type reports through Self
 * Assessment's self-employment pages: only sole traders and partnerships do,
 * so only they have tax categories, business use, use of home and the
 * self-employment summary. The server makes the same check.
 * @param {string} businessType
 * @returns {boolean}
 */
export const usesSelfAssessment = (
  businessType: string | null | undefined,
): boolean => businessType === 'sole_trader' || businessType === 'partnership';

/** ISO 3166-1 alpha-2 for the United Kingdom, as used by the location field. */
export const UNITED_KINGDOM = 'GB';

/** The fields only a GB organisation is asked for. */
const UK_ONLY_FIELDS = [
  'businessType',
  'tradingName',
  'companyNumber',
  'utr',
  'vatRegistered',
  'vatNumber',
  'vatScheme',
  'vatQuarterPattern',
] as const;

type Maybe<T> = T | null | undefined;

interface BusinessDetails {
  location?: Maybe<string>;
  businessType?: Maybe<string>;
  tradingName?: Maybe<string>;
  utr?: Maybe<string>;
  companyNumber?: Maybe<string>;
  vatRegistered?: Maybe<boolean>;
}

/** The VAT registration a business only has when it is VAT registered. */
const VAT_REGISTRATION_FIELDS = [
  'vatNumber',
  'vatScheme',
  'vatQuarterPattern',
] as const;

/** The values with the UK details in the shape the API takes them. */
export type WithBusinessDetails<T> = Omit<
  T,
  'businessType' | 'tradingName' | 'utr'
> & {
  businessType?: BusinessType | null;
  tradingName?: string | null;
  utr?: string | null;
};

/**
 * Whether the business is a registered company, so is asked for its Companies
 * House number and can verify it. A sole trader or partnership never is.
 * @param {string} businessType
 * @returns {boolean}
 */
export const asksForCompanyNumber = (businessType: Maybe<string>): boolean =>
  businessType === 'limited_company' || businessType === 'llp';

/**
 * The intl key of the hint under the legal name, or null when there is none:
 * outside GB, or before a business type is chosen.
 * @param {string} location
 * @param {string} businessType
 * @returns {string | null}
 */
export const legalNameHintKey = (
  location: Maybe<string>,
  businessType: Maybe<string>,
): string | null => {
  if (location !== UNITED_KINGDOM || !businessType) return null;

  return asksForCompanyNumber(businessType)
    ? 'organization.legal_name.hint.companies_house'
    : 'organization.legal_name.hint.hmrc';
};

const normaliseUtr = (value: Maybe<string>): string | null => {
  const normalised = (value ?? '').replace(/\s+/g, '');
  return normalised === '' ? null : normalised;
};

const blankToNull = (value: Maybe<string>): string | null => {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
};

/**
 * Whether the value is a Unique Taxpayer Reference, 10 digits once spaces are
 * dropped, as the server checks it. Blank is fine: the UTR is optional.
 * @param {string} value
 * @returns {boolean}
 */
export const isUtr = (value: Maybe<string>): boolean => {
  const utr = normaliseUtr(value);
  return utr === null || /^\d{10}$/.test(utr);
};

/**
 * Whether the UTR may be saved over the stored one, as the server checks an
 * update: the stored UTR sent back unchanged passes whatever its format (one
 * saved before UTRs were checked), and only a changed UTR must be 10 digits.
 * @param {string} value - The UTR in the form.
 * @param {string} storedUtr - The UTR the form started with.
 * @returns {boolean}
 */
export const isUtrForUpdate = (
  value: Maybe<string>,
  storedUtr: Maybe<string>,
): boolean => normaliseUtr(value) === normaliseUtr(storedUtr) || isUtr(value);

/**
 * The setup or Create Workspace values as the build expects them. Outside GB
 * nothing UK-only is sent; a sole trader or partnership sends no company
 * number, and a business that is not VAT registered no VAT details, even ones
 * typed before the answer changed.
 * @param {T} values
 * @returns {WithBusinessDetails<T>}
 */
export const businessDetailsForBuild = <T extends BusinessDetails>(
  values: T,
): WithBusinessDetails<T> => {
  const details = { ...values } as Record<string, unknown>;

  if (values.location !== UNITED_KINGDOM) {
    UK_ONLY_FIELDS.forEach((field) => delete details[field]);
    return details as WithBusinessDetails<T>;
  }
  if (!asksForCompanyNumber(values.businessType)) {
    delete details.companyNumber;
  }
  if (!values.vatRegistered) {
    VAT_REGISTRATION_FIELDS.forEach((field) => delete details[field]);
  }
  details.tradingName = blankToNull(values.tradingName);
  details.utr = normaliseUtr(values.utr);

  return details as WithBusinessDetails<T>;
};

/**
 * The Preferences values as the update expects them. Outside GB the business
 * type is cleared. Company number and VAT details are kept even while hidden,
 * so correcting a country never loses them.
 * @param {T} values
 * @returns {WithBusinessDetails<T>}
 */
export const businessDetailsForUpdate = <T extends BusinessDetails>(
  values: T,
): WithBusinessDetails<T> => {
  const details = {
    ...values,
    businessType:
      values.location === UNITED_KINGDOM ? values.businessType || null : null,
    tradingName: blankToNull(values.tradingName),
  } as unknown as Record<string, unknown>;
  if ('utr' in values) {
    details.utr = normaliseUtr(values.utr);
  }
  return details as WithBusinessDetails<T>;
};
