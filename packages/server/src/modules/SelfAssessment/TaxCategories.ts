/*
 * The tax categories: the boxes on HMRC's full self-employment pages
 * (SA103F) that an account's income or costs are reported in, plus use of
 * home, which is its own category but reports within the premises costs box.
 *
 * This is the one list of tax categories. Account validation, the seeded
 * charts, the self-employment summary and its API all read it from here; the
 * short layout (SA103S) is a mapping from these keys, not a second list. The
 * webapp names each category with an intl key of its own.
 *
 * Only sole traders and partnerships use tax categories: limited companies
 * and LLPs file corporation tax or partnership returns, not these pages.
 */
import { ACCOUNT_ROOT_TYPE } from '@/constants/accounts';
import { AccountTypesUtils } from '@/libs/accounts-utils/AccountTypesUtils';

/** Whether a tax category is for income or for costs. */
export type TaxCategoryKind = 'income' | 'expense';

export interface TaxCategoryDefinition {
  key: string;
  kind: TaxCategoryKind;
  /** The SA103F box the category reports in: its own key, except use of home. */
  box: string;
}

/**
 * Every tax category, in the order of HMRC's boxes. HMRC's box names:
 * turnover; any other business income; cost of goods bought for resale or
 * goods used; construction industry payments to subcontractors; wages,
 * salaries and other staff costs; car, van and travel expenses; rent, rates,
 * power and insurance costs; repairs and maintenance of property and
 * equipment; phone, fax, stationery and other office costs; advertising and
 * business entertainment costs; interest on bank and other loans; bank,
 * credit card and other financial charges; irrecoverable debts written off;
 * accountancy, legal and other professional fees; depreciation and loss or
 * profit on sale of assets; other business expenses.
 */
export const TAX_CATEGORIES = [
  { key: 'turnover', kind: 'income', box: 'turnover' },
  {
    key: 'other_business_income',
    kind: 'income',
    box: 'other_business_income',
  },
  { key: 'cost_of_goods', kind: 'expense', box: 'cost_of_goods' },
  {
    key: 'construction_subcontractors',
    kind: 'expense',
    box: 'construction_subcontractors',
  },
  { key: 'staff_costs', kind: 'expense', box: 'staff_costs' },
  { key: 'travel', kind: 'expense', box: 'travel' },
  { key: 'premises_costs', kind: 'expense', box: 'premises_costs' },
  { key: 'repairs', kind: 'expense', box: 'repairs' },
  { key: 'office_costs', kind: 'expense', box: 'office_costs' },
  { key: 'advertising', kind: 'expense', box: 'advertising' },
  { key: 'interest', kind: 'expense', box: 'interest' },
  { key: 'financial_charges', kind: 'expense', box: 'financial_charges' },
  { key: 'bad_debts', kind: 'expense', box: 'bad_debts' },
  { key: 'professional_fees', kind: 'expense', box: 'professional_fees' },
  { key: 'depreciation', kind: 'expense', box: 'depreciation' },
  { key: 'other_expenses', kind: 'expense', box: 'other_expenses' },
  { key: 'use_of_home', kind: 'expense', box: 'premises_costs' },
] as const satisfies readonly TaxCategoryDefinition[];

export type TaxCategory = (typeof TAX_CATEGORIES)[number]['key'];

/** Every tax category key, in box order. */
export const TAX_CATEGORY_KEYS: readonly TaxCategory[] = TAX_CATEGORIES.map(
  (category) => category.key,
);

/** The SA103F boxes, in order: every category's box, once. */
export const TAX_CATEGORY_BOXES: readonly TaxCategory[] = [
  ...new Set(TAX_CATEGORIES.map((category) => category.box)),
];

const BY_KEY = new Map<string, TaxCategoryDefinition>(
  TAX_CATEGORIES.map((category) => [category.key, category]),
);

/**
 * Whether a value is a tax category key.
 * @param {unknown} value
 * @returns {boolean}
 */
export const isTaxCategory = (value: unknown): value is TaxCategory =>
  typeof value === 'string' && BY_KEY.has(value);

/**
 * The definition of a tax category, or undefined for an unknown key.
 * @param {string} key
 * @returns {TaxCategoryDefinition | undefined}
 */
export const getTaxCategory = (
  key: string,
): TaxCategoryDefinition | undefined => BY_KEY.get(key);

/**
 * The tax categories of one kind, in box order.
 * @param {TaxCategoryKind} kind
 * @returns {TaxCategory[]}
 */
export const taxCategoriesOfKind = (kind: TaxCategoryKind): TaxCategory[] =>
  TAX_CATEGORIES.filter((category) => category.kind === kind).map(
    (category) => category.key,
  );

/**
 * The kind of tax category an account type takes: income accounts take
 * income categories, expense accounts (including cost of sales) expense
 * ones, and balance sheet accounts none.
 * @param {string} accountType - An account type key, such as `other-income`.
 * @returns {TaxCategoryKind | null}
 */
export const taxCategoryKindForAccountType = (
  accountType: string,
): TaxCategoryKind | null => {
  const rootType = AccountTypesUtils.getType(accountType, 'rootType');

  if (rootType === ACCOUNT_ROOT_TYPE.INCOME) return 'income';
  if (rootType === ACCOUNT_ROOT_TYPE.EXPENSE) return 'expense';
  return null;
};

/**
 * Whether a tax category fits an account type.
 * @param {string} taxCategory
 * @param {string} accountType
 * @returns {boolean}
 */
export const taxCategoryFitsAccountType = (
  taxCategory: string,
  accountType: string,
): boolean => {
  const kind = taxCategoryKindForAccountType(accountType);
  return kind !== null && getTaxCategory(taxCategory)?.kind === kind;
};

/** The two layouts of HMRC's self-employment pages. */
export type SelfEmploymentLayout = 'short' | 'full';

/**
 * Turnover for the tax year so far below which the short layout (SA103S) is
 * suggested; at or above it, the full layout (SA103F). HMRC's value, which
 * changes from time to time.
 */
export const SHORT_LAYOUT_TURNOVER_THRESHOLD = 90_000;

/**
 * The layout the self-employment summary suggests for a tax year's turnover
 * so far.
 * @param {number} turnover
 * @returns {SelfEmploymentLayout}
 */
export const suggestedLayout = (turnover: number): SelfEmploymentLayout =>
  turnover < SHORT_LAYOUT_TURNOVER_THRESHOLD ? 'short' : 'full';

export interface ShortLayoutBoxDefinition {
  /** The short box's key: the full box's key where the two are the same box. */
  key: string;
  kind: TaxCategoryKind;
  /** The SA103F boxes summed into it, in HMRC's order. */
  boxes: readonly TaxCategory[];
}

/**
 * The short layout (SA103S): its boxes in HMRC's order, each the sum of one
 * or more SA103F boxes. HMRC's short box names: turnover; any other business
 * income; costs of goods bought for resale or goods used; car, van and travel
 * expenses; wages, salaries and other staff costs; rent, rates, power and
 * insurance costs; repairs and maintenance of property and equipment;
 * accountancy, legal and other professional fees; interest and bank and
 * credit card financial charges; phone, fax, stationery and other office
 * costs; other allowable business expenses. The short pages have no boxes for
 * subcontractors, advertising, bad debts or depreciation, so those go in
 * other allowable business expenses.
 */
export const SHORT_LAYOUT_BOXES = [
  { key: 'turnover', kind: 'income', boxes: ['turnover'] },
  {
    key: 'other_business_income',
    kind: 'income',
    boxes: ['other_business_income'],
  },
  { key: 'cost_of_goods', kind: 'expense', boxes: ['cost_of_goods'] },
  { key: 'travel', kind: 'expense', boxes: ['travel'] },
  { key: 'staff_costs', kind: 'expense', boxes: ['staff_costs'] },
  { key: 'premises_costs', kind: 'expense', boxes: ['premises_costs'] },
  { key: 'repairs', kind: 'expense', boxes: ['repairs'] },
  { key: 'professional_fees', kind: 'expense', boxes: ['professional_fees'] },
  {
    key: 'interest_and_financial_charges',
    kind: 'expense',
    boxes: ['interest', 'financial_charges'],
  },
  { key: 'office_costs', kind: 'expense', boxes: ['office_costs'] },
  {
    key: 'other_expenses',
    kind: 'expense',
    boxes: [
      'construction_subcontractors',
      'advertising',
      'bad_debts',
      'depreciation',
      'other_expenses',
    ],
  },
] as const satisfies readonly ShortLayoutBoxDefinition[];

export type ShortLayoutBox = (typeof SHORT_LAYOUT_BOXES)[number]['key'];

/** The short layout's box keys, in HMRC's order. */
export const SHORT_LAYOUT_BOX_KEYS: readonly ShortLayoutBox[] =
  SHORT_LAYOUT_BOXES.map((box) => box.key);
