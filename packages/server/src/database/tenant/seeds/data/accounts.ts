import { DRAWINGS_DESCRIPTION } from '@/modules/Accounts/repair/OwnerAccountsRepair';
import type { BusinessType } from '@/modules/Organization/BusinessType';
import type { TaxCategory } from '@/modules/SelfAssessment/TaxCategories';

export const OtherExpensesAccount = {
  name: 'Other Expenses',
  slug: 'other-expenses',
  account_type: 'other-expense',
  code: '40011',
  description: '',
  active: 1,
  index: 1,
  predefined: 1,
};

export const TaxPayableAccount = {
  name: 'Tax Payable',
  slug: 'tax-payable',
  account_type: 'tax-payable',
  code: '20006',
  description: '',
  active: 1,
  index: 1,
  predefined: 1,
};

export const UnearnedRevenueAccount = {
  name: 'Unearned Revenue',
  slug: 'unearned-revenue',
  account_type: 'other-current-liability',
  parent_account_id: null,
  description: '',
  code: '50005',
  active: true,
  index: 1,
  predefined: true,
};

export const PrepardExpenses = {
  name: 'Prepaid Expenses',
  slug: 'prepaid-expenses',
  account_type: 'other-current-asset',
  parent_account_id: null,
  description: '',
  code: '100010',
  active: true,
  index: 1,
  predefined: true,
};

export const StripeClearingAccount = {
  name: 'Stripe Clearing',
  slug: 'stripe-clearing',
  account_type: 'other-current-asset',
  parent_account_id: null,
  description: '',
  code: '100020',
  active: true,
  index: 1,
  predefined: true,
};

export const DiscountExpenseAccount = {
  name: 'Discount',
  slug: 'discount',
  account_type: 'other-income',
  description: '',
  code: '40008',
  active: true,
  index: 1,
  predefined: true,
};

export const PurchaseDiscountAccount = {
  name: 'Purchase Discount',
  slug: 'purchase-discount',
  account_type: 'other-expense',
  description: '',
  code: '40009',
  active: true,
  index: 1,
  predefined: true,
};

export const OtherChargesAccount = {
  name: 'Other Charges',
  slug: 'other-charges',
  account_type: 'other-income',
  description: '',
  code: '40010',
  active: true,
  index: 1,
  predefined: true,
};

export const AccountsData = [
  {
    name: 'Bank Account',
    slug: 'bank-account',
    account_type: 'bank',
    code: '10001',
    description: '',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Saving Bank Account',
    slug: 'saving-bank-account',
    account_type: 'bank',
    code: '10002',
    description: '',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: 'Undeposited Funds',
    slug: 'undeposited-funds',
    account_type: 'cash',
    code: '10003',
    description: '',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Petty Cash',
    slug: 'petty-cash',
    account_type: 'cash',
    code: '10004',
    description: '',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Computer Equipment',
    slug: 'computer-equipment',
    code: '10005',
    account_type: 'fixed-asset',
    predefined: 0,
    parent_account_id: null,
    index: 1,
    active: 1,
    description: '',
  },
  {
    name: 'Office Equipment',
    slug: 'office-equipment',
    code: '10006',
    account_type: 'fixed-asset',
    predefined: 0,
    parent_account_id: null,
    index: 1,
    active: 1,
    description: '',
  },
  {
    name: 'Accounts Receivable (A/R)',
    slug: 'accounts-receivable',
    account_type: 'accounts-receivable',
    code: '10007',
    description: '',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Inventory Asset',
    slug: 'inventory-asset',
    code: '10008',
    account_type: 'inventory',
    predefined: 1,
    parent_account_id: null,
    index: 1,
    active: 1,
    description:
      'An account that holds valuation of products or goods that available for sale.',
  },

  // Libilities
  {
    name: 'Accounts Payable (A/P)',
    slug: 'accounts-payable',
    account_type: 'accounts-payable',
    parent_account_id: null,
    code: '20001',
    description: '',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Loan',
    slug: 'loan',
    account_type: 'other-current-liability',
    code: '20003',
    description: 'Money that has been borrowed from a creditor.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: 'Opening Balance Liabilities',
    slug: 'opening-balance-liabilities',
    account_type: 'other-current-liability',
    code: '20004',
    description:
      'This account will hold the difference in the debits and credits entered during the opening balance..',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: 'Revenue Received in Advance',
    slug: 'revenue-received-in-advance',
    account_type: 'other-current-liability',
    parent_account_id: null,
    code: '20005',
    description: 'When customers pay in advance for products/services.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  TaxPayableAccount,

  // Equity
  {
    name: 'Retained Earnings',
    slug: 'retained-earnings',
    account_type: 'equity',
    code: '30001',
    description:
      'Retained earnings tracks net income from previous financial years.',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Opening Balance Equity',
    slug: 'opening-balance-equity',
    account_type: 'equity',
    code: '30002',
    description:
      'When you enter opening balances to the accounts, the amounts enter in Opening balance equity. This ensures that you have a correct trial balance sheet for your company, without even specific the second credit or debit entry.',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: "Owner's Equity",
    slug: 'owner-equity',
    account_type: 'equity',
    code: '30003',
    description: '',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: `Drawings`,
    slug: 'drawings',
    account_type: 'equity',
    code: '30004',
    description: DRAWINGS_DESCRIPTION,
    active: 1,
    index: 1,
    predefined: 1,
  },

  // Expenses
  OtherExpensesAccount,
  {
    name: 'Cost of Goods Sold',
    slug: 'cost-of-goods-sold',
    account_type: 'cost-of-goods-sold',
    parent_account_id: null,
    code: '40002',
    description: 'Tracks the direct cost of the goods sold.',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Office expenses',
    slug: 'office-expenses',
    account_type: 'expense',
    parent_account_id: null,
    code: '40003',
    description: '',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: 'Rent',
    slug: 'rent',
    account_type: 'expense',
    parent_account_id: null,
    code: '40004',
    description: '',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: 'Exchange Gain or Loss',
    slug: 'exchange-grain-loss',
    account_type: 'other-expense',
    parent_account_id: null,
    code: '40005',
    description: 'Tracks the gain and losses of the exchange differences.',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Bank Fees and Charges',
    slug: 'bank-fees-and-charges',
    account_type: 'expense',
    parent_account_id: null,
    code: '40006',
    description:
      'Any bank fees levied is recorded into the bank fees and charges account. A bank account maintenance fee, transaction charges, a late payment fee are some examples.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: 'Depreciation Expense',
    slug: 'depreciation-expense',
    account_type: 'expense',
    parent_account_id: null,
    code: '40007',
    description: '',
    active: 1,
    index: 1,
    predefined: 0,
  },

  // Income
  {
    name: 'Sales of Product Income',
    slug: 'sales-of-product-income',
    account_type: 'income',
    predefined: 1,
    parent_account_id: null,
    code: '50001',
    index: 1,
    active: 1,
    description: '',
  },
  {
    name: 'Sales of Service Income',
    slug: 'sales-of-service-income',
    account_type: 'income',
    predefined: 0,
    parent_account_id: null,
    code: '50002',
    index: 1,
    active: 1,
    description: '',
  },
  {
    name: 'Uncategorised Income',
    slug: 'uncategorized-income',
    account_type: 'income',
    parent_account_id: null,
    code: '50003',
    description: '',
    active: 1,
    index: 1,
    predefined: 1,
  },
  {
    name: 'Other Income',
    slug: 'other-income',
    account_type: 'other-income',
    parent_account_id: null,
    code: '50004',
    description:
      'The income activities are not associated to the core business.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  UnearnedRevenueAccount,
  PrepardExpenses,
  DiscountExpenseAccount,
  PurchaseDiscountAccount,
  OtherChargesAccount,
];

/** Owner's Equity and Drawings: today's chart has them, a company's or LLP's does not. */
const OWNER_ACCOUNT_SLUGS = ['owner-equity', 'drawings'];

/** What a sole trader or partnership adds to today's chart. */
export const SoleTraderAccounts = [
  {
    name: 'Capital Introduced',
    slug: 'capital-introduced',
    account_type: 'equity',
    code: '30005',
    description: 'Money and assets the owner puts into the business.',
    active: 1,
    index: 1,
    predefined: 0,
  },
];

/**
 * The expense accounts a sole trader or partnership adds so that every SA103F
 * box has an account to post to on day one. Their names are intl keys
 * (`account.seeded.*`), translated in the organisation's language at seeding.
 */
export const SelfEmploymentAccounts = [
  ['40012', 'staff-costs', 'staff_costs'],
  ['40013', 'travel-and-vehicle-costs', 'travel'],
  ['40014', 'repairs-and-maintenance', 'repairs'],
  ['40015', 'advertising', 'advertising'],
  ['40016', 'loan-interest', 'interest'],
  ['40017', 'bad-debts', 'bad_debts'],
  ['40018', 'professional-fees', 'professional_fees'],
  ['40019', 'use-of-home', 'use_of_home'],
].map(([code, slug, key]) => ({
  name: `account.seeded.${key}`,
  slug,
  account_type: 'expense',
  parent_account_id: null,
  code,
  description: '',
  active: 1,
  index: 1,
  predefined: 0,
}));

/**
 * The default tax category of every seeded income and expense account in a
 * sole trader's or partnership's chart, by seeded account code. This is the
 * one mapping new organisations are seeded with; the backfill for existing
 * ones (#95) keeps its own copy as it stood then.
 */
export const SEEDED_TAX_CATEGORY_BY_CODE: Readonly<
  Record<string, TaxCategory>
> = {
  // Income
  '50001': 'turnover', // Sales of Product Income
  '50002': 'turnover', // Sales of Service Income
  '50003': 'turnover', // Uncategorised Income
  '40008': 'turnover', // Discount: sales discounts reduce turnover
  '50004': 'other_business_income', // Other Income
  '40010': 'other_business_income', // Other Charges

  // Expenses
  '40002': 'cost_of_goods', // Cost of Goods Sold
  '40009': 'cost_of_goods', // Purchase Discount: reduces what goods cost
  '40004': 'premises_costs', // Rent
  '40003': 'office_costs', // Office expenses
  '40006': 'financial_charges', // Bank Fees and Charges
  '40007': 'depreciation', // Depreciation Expense
  '40011': 'other_expenses', // Other Expenses
  '40005': 'other_expenses', // Exchange Gain or Loss
  '40012': 'staff_costs',
  '40013': 'travel',
  '40014': 'repairs',
  '40015': 'advertising',
  '40016': 'interest',
  '40017': 'bad_debts',
  '40018': 'professional_fees',
  '40019': 'use_of_home',
};

/**
 * The seeded accounts of a sole trader's or partnership's chart whose costs
 * are disallowable by default, by code: depreciation, which HMRC replaces
 * with capital allowances. The backfill for existing organisations (#97)
 * keeps its own copy as it stood then.
 */
export const SEEDED_DISALLOWABLE_CODES: ReadonlyArray<string> = ['40007'];

/** What a limited company adds to today's chart. */
export const CompanyAccounts = [
  {
    name: 'Share Capital',
    slug: 'share-capital',
    account_type: 'equity',
    code: '30006',
    description: 'The amount shareholders paid for their shares.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: 'Dividends',
    slug: 'dividends',
    account_type: 'equity',
    code: '30007',
    description: 'Profits paid out to shareholders.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: "Director's Loan",
    slug: 'directors-loan',
    account_type: 'other-current-liability',
    code: '20007',
    description:
      'Money the company owes a director, or a director owes the company.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: 'Corporation Tax',
    slug: 'corporation-tax',
    account_type: 'other-current-liability',
    code: '20008',
    description: 'Corporation Tax the company owes HMRC on its profits.',
    active: 1,
    index: 1,
    predefined: 0,
  },
];

/**
 * What an LLP adds to today's chart. It has members, not shareholders or
 * directors: they put in capital and draw their share of the profit, and the
 * LLP pays no Corporation Tax because its members are taxed on that share.
 */
export const LlpAccounts = [
  {
    name: "Members' Capital",
    slug: 'members-capital',
    account_type: 'equity',
    code: '30008',
    description: 'The capital the members have put into the LLP.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: "Members' Drawings",
    slug: 'members-drawings',
    account_type: 'equity',
    code: '30009',
    description:
      'Money the members take out of the LLP against their share of the profit.',
    active: 1,
    index: 1,
    predefined: 0,
  },
  {
    name: "Members' Loan",
    slug: 'members-loan',
    account_type: 'other-current-liability',
    code: '20009',
    description: 'Money the LLP owes a member, or a member owes the LLP.',
    active: 1,
    index: 1,
    predefined: 0,
  },
];

/**
 * A sole trader's or partnership's chart: today's chart, the owner and
 * self-employment accounts, and every account's default tax category.
 */
const selfEmployedChart = () =>
  [...AccountsData, ...SoleTraderAccounts, ...SelfEmploymentAccounts].map(
    (account) => ({
      ...account,
      tax_category: SEEDED_TAX_CATEGORY_BY_CODE[account.code] ?? null,
      disallowable: SEEDED_DISALLOWABLE_CODES.includes(account.code),
    }),
  );

/**
 * The chart of accounts a new organisation starts with, by business type.
 * Seeded once at build; changing the type later never touches it (ADR 0005).
 * @param {BusinessType | null | undefined} businessType
 */
export const chartFor = (businessType: BusinessType | null | undefined) => {
  switch (businessType) {
    case 'sole_trader':
    case 'partnership':
      return selfEmployedChart();
    case 'limited_company':
      return [
        ...AccountsData.filter((a) => !OWNER_ACCOUNT_SLUGS.includes(a.slug)),
        ...CompanyAccounts,
      ];
    case 'llp':
      return [
        ...AccountsData.filter((a) => !OWNER_ACCOUNT_SLUGS.includes(a.slug)),
        ...LlpAccounts,
      ];
    default:
      return AccountsData;
  }
};
