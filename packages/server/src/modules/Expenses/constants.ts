import { ACCOUNT_TYPE } from '@/constants/accounts';

export const DEFAULT_VIEW_COLUMNS = [];
export const ExpenseDefaultViews = [
  {
    name: 'Draft',
    slug: 'draft',
    rolesLogicExpression: '1',
    roles: [
      { index: 1, fieldKey: 'status', comparator: 'equals', value: 'draft' },
    ],
    columns: DEFAULT_VIEW_COLUMNS,
  },
  {
    name: 'Published',
    slug: 'published',
    rolesLogicExpression: '1',
    roles: [
      {
        index: 1,
        fieldKey: 'status',
        comparator: 'equals',
        value: 'published',
      },
    ],
    columns: DEFAULT_VIEW_COLUMNS,
  },
];

export const ERRORS = {
  EXPENSE_NOT_FOUND: 'expense_not_found',
  EXPENSES_NOT_FOUND: 'EXPENSES_NOT_FOUND',
  PAYMENT_ACCOUNT_NOT_FOUND: 'payment_account_not_found',
  SOME_ACCOUNTS_NOT_FOUND: 'some_expenses_not_found',
  TOTAL_AMOUNT_EQUALS_ZERO: 'total_amount_equals_zero',
  PAYMENT_ACCOUNT_HAS_INVALID_TYPE: 'payment_account_has_invalid_type',
  EXPENSES_ACCOUNT_HAS_INVALID_TYPE: 'expenses_account_has_invalid_type',
  EXPENSE_ALREADY_PUBLISHED: 'expense_already_published',
  EXPENSE_HAS_ASSOCIATED_LANDED_COST: 'EXPENSE_HAS_ASSOCIATED_LANDED_COST',
  MILEAGE_MUST_BE_POSITIVE: 'MILEAGE_MUST_BE_POSITIVE',
  MILEAGE_VEHICLE_TYPE_INVALID: 'MILEAGE_VEHICLE_TYPE_INVALID',
  EXPENSE_IS_MILEAGE_CLAIM: 'EXPENSE_IS_MILEAGE_CLAIM',
  MILEAGE_FIELDS_NOT_ACCEPTED: 'MILEAGE_FIELDS_NOT_ACCEPTED',
  EXPENSE_IS_NOT_MILEAGE_CLAIM: 'EXPENSE_IS_NOT_MILEAGE_CLAIM',
  EXPENSE_IS_USE_OF_HOME_CLAIM: 'EXPENSE_IS_USE_OF_HOME_CLAIM',
  EXPENSE_IS_NOT_USE_OF_HOME_CLAIM: 'EXPENSE_IS_NOT_USE_OF_HOME_CLAIM',
  USE_OF_HOME_FIELDS_NOT_ACCEPTED: 'USE_OF_HOME_FIELDS_NOT_ACCEPTED',
  USE_OF_HOME_MONTH_INVALID: 'USE_OF_HOME_MONTH_INVALID',
  USE_OF_HOME_TOO_FEW_HOURS: 'USE_OF_HOME_TOO_FEW_HOURS',
  USE_OF_HOME_MONTH_ALREADY_CLAIMED: 'USE_OF_HOME_MONTH_ALREADY_CLAIMED',
  USE_OF_HOME_ACCOUNT_NOT_FOUND: 'USE_OF_HOME_ACCOUNT_NOT_FOUND',
  USE_OF_HOME_BUSINESS_TYPE: 'USE_OF_HOME_BUSINESS_TYPE',
};

/**
 * The warnings a saved expense can come back with: it was saved, but look
 * again. Stable keys the webapp words in the user's language.
 */
export const EXPENSE_WARNINGS = {
  USE_OF_HOME_ALREADY_CLAIMED: 'USE_OF_HOME_ALREADY_CLAIMED',
} as const;
export type ExpenseWarningType =
  (typeof EXPENSE_WARNINGS)[keyof typeof EXPENSE_WARNINGS];

export const ExpensesSampleData = [
  {
    'Payment Date': '2024-03-01',
    'Reference No.': 'REF-1',
    'Payment Account': 'Petty Cash',
    Description: 'Vel et dolorem architecto veniam.',
    'Currency Code': '',
    'Exchange Rate': '',
    'Expense Account': 'Utilities Expense',
    Amount: 9000,
    'Line Description': 'Voluptates voluptas corporis vel.',
    Publish: 'T',
  },
  {
    'Payment Date': '2024-03-02',
    'Reference No.': 'REF-2',
    'Payment Account': 'Petty Cash',
    Description: 'Id est molestias.',
    'Currency Code': '',
    'Exchange Rate': '',
    'Expense Account': 'Utilities Expense',
    Amount: 9000,
    'Line Description': 'Eos voluptatem cumque et voluptate reiciendis.',
    Publish: 'T',
  },
  {
    'Payment Date': '2024-03-03',
    'Reference No.': 'REF-3',
    'Payment Account': 'Petty Cash',
    Description: 'Quam cupiditate at nihil dicta dignissimos non fugit illo.',
    'Currency Code': '',
    'Exchange Rate': '',
    'Expense Account': 'Utilities Expense',
    Amount: 9000,
    'Line Description':
      'Hic alias rerum sed commodi dolores sint animi perferendis.',
    Publish: 'T',
  },
];

// An expense can also be met by the owner personally (equity: capital
// introduced or drawings) or owed to a director (a loan account liability),
// which is how a sole trader's mileage allowance is posted.
export const SUPPORTED_EXPENSE_PAYMENT_ACCOUNT_TYPES = [
  ACCOUNT_TYPE.CASH,
  ACCOUNT_TYPE.BANK,
  ACCOUNT_TYPE.CREDIT_CARD,
  ACCOUNT_TYPE.OTHER_CURRENT_ASSET,
  ACCOUNT_TYPE.NON_CURRENT_ASSET,
  ACCOUNT_TYPE.FIXED_ASSET,
  ACCOUNT_TYPE.EQUITY,
  ACCOUNT_TYPE.OTHER_CURRENT_LIABILITY,
  ACCOUNT_TYPE.LOGN_TERM_LIABILITY,
];
