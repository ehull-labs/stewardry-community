import { usesSelfAssessment } from '@/components/Organization/businessType';
import { ACCOUNT_ROOT_TYPE, ACCOUNT_TYPES } from '@/constants/accountTypes';

/*
 * Disallowable and the business use percentage in the account dialog
 * (GLOSSARY.md, "Disallowable expense", "Business use percentage"). Only
 * sole traders and partnerships have them, and only on expense accounts:
 * they split an account's costs in the self-employment summary and change
 * nothing else.
 */

type Maybe<T> = T | null | undefined;

/** The business use percentage an account has unless one is set. */
export const DEFAULT_BUSINESS_USE_PERCENT = 100;

/**
 * Whether the account dialog asks about disallowable and business use.
 * @param {string} businessType - The organisation's business type.
 * @param {string} accountType
 * @returns {boolean}
 */
export const asksForBusinessUse = (
  businessType: Maybe<string>,
  accountType: Maybe<string>,
): boolean =>
  usesSelfAssessment(businessType) &&
  ACCOUNT_TYPES.find((t) => t.key === accountType)?.rootType ===
    ACCOUNT_ROOT_TYPE.EXPENSE;

/**
 * The percentage a form value stands for: blank is 100%.
 * @param {number | string} value
 * @returns {number}
 */
const toPercent = (value: Maybe<number | string>): number =>
  value === '' || value === null || value === undefined
    ? DEFAULT_BUSINESS_USE_PERCENT
    : Number(value);

/**
 * The account request with disallowable and the business use percentage as
 * the server takes them, when the dialog asks for them; otherwise neither is
 * sent, so the server keeps what it has.
 * @param {T} form
 * @param {string} businessType
 * @returns {T}
 */
export const businessUseForRequest = <
  T extends {
    accountType?: Maybe<string>;
    disallowable?: Maybe<boolean>;
    businessUsePercent?: Maybe<number | string>;
    // The account form's values are open-ended.
    [key: string]: unknown;
  },
>(
  form: T,
  businessType: Maybe<string>,
): Omit<T, 'disallowable' | 'businessUsePercent'> & {
  disallowable?: boolean;
  businessUsePercent?: number;
} => {
  const { disallowable, businessUsePercent, ...rest } = form;

  if (!asksForBusinessUse(businessType, form.accountType)) return rest;

  return {
    ...rest,
    disallowable: Boolean(disallowable),
    businessUsePercent: toPercent(businessUsePercent),
  };
};

/**
 * Whether to warn that changing the business use percentage changes
 * earlier tax years' summaries too: when an existing account's percentage
 * is changed from what it was saved with.
 * @param {number} saved - The saved percentage, undefined for a new account.
 * @param {number | string} current - The form's value.
 * @returns {boolean}
 */
export const warnsOfEarlierTaxYears = (
  saved: Maybe<number>,
  current: Maybe<number | string>,
): boolean =>
  saved !== null && saved !== undefined && toPercent(current) !== saved;
