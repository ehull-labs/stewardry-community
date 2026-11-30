import type { components } from '@bigcapital/sdk-ts';
import { usesSelfAssessment } from '@/components/Organization/businessType';
import { ACCOUNT_ROOT_TYPE, ACCOUNT_TYPES } from '@/constants/accountTypes';

/** A tax category key, as the generated SDK schema has it. */
export type TaxCategory = components['schemas']['TaxCategory'];

type TaxCategoryKind = 'income' | 'expense';

/*
 * The tax categories (GLOSSARY.md, "Tax category"): the SA103F boxes an
 * account's income or costs are reported in, in HMRC's order. The keys are
 * the SDK's TaxCategory enum; the server's SelfAssessment/TaxCategories
 * module holds the list. The SDK carries no runtime values, so this only
 * adds which accounts take each one. Keyed by the SDK type, a category the
 * server adds or drops fails the typecheck here instead of drifting.
 */
const TAX_CATEGORY_KINDS: Record<TaxCategory, TaxCategoryKind> = {
  turnover: 'income',
  other_business_income: 'income',
  cost_of_goods: 'expense',
  construction_subcontractors: 'expense',
  staff_costs: 'expense',
  travel: 'expense',
  premises_costs: 'expense',
  repairs: 'expense',
  office_costs: 'expense',
  advertising: 'expense',
  interest: 'expense',
  financial_charges: 'expense',
  bad_debts: 'expense',
  professional_fees: 'expense',
  depreciation: 'expense',
  other_expenses: 'expense',
  use_of_home: 'expense',
};

export interface TaxCategoryOption {
  key: TaxCategory;
  /** The intl key of the category's name, as HMRC names the box. */
  labelKey: string;
}

type Maybe<T> = T | null | undefined;

/**
 * The kind of tax category an account type takes: income accounts income
 * categories, expense and cost of sales accounts expense ones, and balance
 * sheet accounts none.
 * @param {string} accountType
 * @returns {TaxCategoryKind | null}
 */
const kindForAccountType = (
  accountType: Maybe<string>,
): TaxCategoryKind | null => {
  const rootType = ACCOUNT_TYPES.find((t) => t.key === accountType)?.rootType;

  if (rootType === ACCOUNT_ROOT_TYPE.INCOME) return 'income';
  if (rootType === ACCOUNT_ROOT_TYPE.EXPENSE) return 'expense';
  return null;
};

/**
 * Whether the account dialog asks for a tax category: only sole traders and
 * partnerships have one, and only on income and expense accounts.
 * @param {string} businessType - The organisation's business type.
 * @param {string} accountType
 * @returns {boolean}
 */
export const asksForTaxCategory = (
  businessType: Maybe<string>,
  accountType: Maybe<string>,
): boolean =>
  usesSelfAssessment(businessType) && kindForAccountType(accountType) !== null;

/**
 * The tax categories an account of this type can take, in HMRC's order.
 * @param {string} accountType
 * @returns {TaxCategoryOption[]}
 */
export const taxCategoryOptions = (
  accountType: Maybe<string>,
): TaxCategoryOption[] => {
  const kind = kindForAccountType(accountType);

  return (Object.keys(TAX_CATEGORY_KINDS) as TaxCategory[])
    .filter((key) => TAX_CATEGORY_KINDS[key] === kind)
    .map((key) => ({ key, labelKey: `tax_category.${key}` }));
};

/**
 * The account request with its tax category as the server takes it. When
 * the dialog asks for one, the chosen category is sent, or null to clear it
 * (also for a category left from another account type). Otherwise none is
 * sent, so the server keeps what it has.
 * @param {T} form
 * @param {string} businessType
 * @returns {T}
 */
export const taxCategoryForRequest = <
  T extends { accountType?: Maybe<string>; taxCategory?: Maybe<string> },
>(
  form: T,
  businessType: Maybe<string>,
): Omit<T, 'taxCategory'> & { taxCategory?: TaxCategory | null } => {
  const { taxCategory, ...rest } = form;

  if (!asksForTaxCategory(businessType, form.accountType)) {
    return rest;
  }
  const fits = taxCategoryOptions(form.accountType).some(
    (option) => option.key === taxCategory,
  );
  return {
    ...rest,
    taxCategory: fits ? (taxCategory as TaxCategory) : null,
  };
};
