/** The ability names the billing service's two roles use. See BILLING_SERVICE.md. */
const view = (subject: string) => ({ subject, ability: 'View', value: true });
const grant = (subject: string, ability: string) => ({
  subject,
  ability,
  value: true,
});

export const REPORT_ABILITIES = [
  'read-balance-sheet',
  'read-trial-balance-sheet',
  'read-profit-loss',
  'read-journal',
  'read-general-ledger',
  'read-cashflow',
  'read-ar-aging-summary',
  'read-ap-aging-summary',
  'read-purchases-by-items',
  'read-sales-by-items',
  'read-customers-transactions',
  'read-vendors-transactions',
  'read-customers-summary-balance',
  'read-vendors-summary-balance',
  'read-inventory-valuation-summary',
  'read-inventory-item-details',
  'read-cashflow-account-transactions',
  'read-sales-tax-liability-summary',
];

const BOOK_SUBJECTS = [
  'Account',
  'ManualJournal',
  'Cashflow',
  'Item',
  'InventoryAdjustment',
  'Customer',
  'Vendor',
  'SaleEstimate',
  'SaleInvoice',
  'SaleReceipt',
  'CreditNote',
  'PaymentReceive',
  'Bill',
  'VendorCredit',
  'PaymentMade',
  'Expense',
  'TaxRate',
];

export const REVIEW_PERMISSIONS = [
  ...BOOK_SUBJECTS.map(view),
  ...REPORT_ABILITIES.map((ability) => grant('Report', ability)),
];

export const ACCOUNTANT_PERMISSIONS = [
  ...REVIEW_PERMISSIONS,
  grant('ManualJournal', 'Create'),
  grant('ManualJournal', 'Edit'),
  grant('ManualJournal', 'Delete'),
  grant('Cashflow', 'Create'),
  grant('Cashflow', 'Delete'),
  grant('Account', 'TransactionsLocking'),
  grant('InstalledApp', 'Launch'),
];
