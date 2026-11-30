/**
 * API scopes for third-party marketplace apps.
 *
 * A scope narrows what an API key may do; it can never widen beyond the
 * permissions the owning user's role already grants. Enforcement is a two-step
 * gate: `ScopeGuard` checks the key's granted scopes, then the existing
 * `PermissionGuard` checks the user's CASL ability. Both must pass.
 *
 * JWT-authenticated (first-party webapp) requests have no scopes attached and
 * bypass the scope gate entirely — scopes only constrain API-key traffic.
 */
export enum ApiScope {
  // Sales
  InvoicesRead = 'invoices:read',
  InvoicesWrite = 'invoices:write',
  EstimatesRead = 'estimates:read',
  EstimatesWrite = 'estimates:write',
  ReceiptsRead = 'receipts:read',
  ReceiptsWrite = 'receipts:write',
  PaymentsReceivedRead = 'payments_received:read',
  PaymentsReceivedWrite = 'payments_received:write',
  CreditNotesRead = 'credit_notes:read',
  CreditNotesWrite = 'credit_notes:write',
  PaymentLinksRead = 'payment_links:read',
  PaymentLinksWrite = 'payment_links:write',

  // Purchases
  BillsRead = 'bills:read',
  BillsWrite = 'bills:write',
  BillPaymentsRead = 'bill_payments:read',
  BillPaymentsWrite = 'bill_payments:write',
  VendorCreditsRead = 'vendor_credits:read',
  VendorCreditsWrite = 'vendor_credits:write',
  ExpensesRead = 'expenses:read',
  ExpensesWrite = 'expenses:write',

  // Contacts
  CustomersRead = 'customers:read',
  CustomersWrite = 'customers:write',
  VendorsRead = 'vendors:read',
  VendorsWrite = 'vendors:write',

  /*
   * The combined contacts listing, which spans customers and vendors. It is
   * its own scope rather than the union of the two: an app that only needs a
   * name lookup should not have to ask for both ledgers to get one.
   */
  ContactsRead = 'contacts:read',

  // Catalogue
  ItemsRead = 'items:read',
  ItemsWrite = 'items:write',
  InventoryRead = 'inventory:read',
  InventoryWrite = 'inventory:write',
  WarehousesRead = 'warehouses:read',
  WarehousesWrite = 'warehouses:write',
  BranchesRead = 'branches:read',
  BranchesWrite = 'branches:write',

  // Accounting
  AccountsRead = 'accounts:read',
  AccountsWrite = 'accounts:write',
  ManualJournalsRead = 'manual_journals:read',
  ManualJournalsWrite = 'manual_journals:write',
  ReportsRead = 'reports:read',
  TaxRatesRead = 'tax_rates:read',
  TaxRatesWrite = 'tax_rates:write',
  CurrenciesRead = 'currencies:read',
  CurrenciesWrite = 'currencies:write',
  ExchangeRatesRead = 'exchange_rates:read',
  ExchangeRatesWrite = 'exchange_rates:write',

  /*
   * Opening and closing an accounting period. It writes no transaction of its
   * own, but it decides which periods anything else may still write to, so it
   * is ranked with the scopes that move the books rather than with settings.
   */
  TransactionsLockingRead = 'transactions_locking:read',
  TransactionsLockingWrite = 'transactions_locking:write',

  // Banking
  BankingRead = 'banking:read',
  BankingWrite = 'banking:write',

  // Organization
  OrganizationRead = 'organization:read',
  OrganizationWrite = 'organization:write',
  SettingsRead = 'settings:read',
  SettingsWrite = 'settings:write',
  DashboardRead = 'dashboard:read',
  SubscriptionRead = 'subscription:read',
  AuditLogsRead = 'audit_logs:read',
  WorkspacesRead = 'workspaces:read',
  WorkspacesWrite = 'workspaces:write',

  /*
   * Membership and role assignment. Kept out of the financial tier on the same
   * reasoning as the tax identifiers scope: the tiers rank what a scope can
   * *do* to the books, and these change neither. Their real weight is that an
   * app has to name them, and the consent screen says what they mean — a role
   * edit is how a narrow grant becomes a wide one.
   */
  UsersRead = 'users:read',
  UsersWrite = 'users:write',
  RolesRead = 'roles:read',
  RolesWrite = 'roles:write',

  // Supporting resources
  AttachmentsRead = 'attachments:read',
  AttachmentsWrite = 'attachments:write',
  PdfTemplatesRead = 'pdf_templates:read',
  PdfTemplatesWrite = 'pdf_templates:write',
  ViewsRead = 'views:read',
  ViewsWrite = 'views:write',
  ResourcesRead = 'resources:read',
  PaymentServicesRead = 'payment_services:read',
  PaymentServicesWrite = 'payment_services:write',

  /*
   * Bulk movement of tenant data in and out. Both are deliberately separate
   * from the per-resource scopes: `export:read` can drain a ledger an app was
   * never granted a read on, and `import:write` can create transactions across
   * every resource at once.
   */
  ExportRead = 'export:read',
  ImportWrite = 'import:write',

  /*
   * Deliberately narrower than organization:read. Everything in the company
   * profile is public register data that anyone can look up; a tax reference
   * is not published anywhere and was given to us by the company. An app that
   * wants it has to ask for it by name, and the consent screen says so.
   */
  CompanyTaxIdentifiersRead = 'company_tax_identifiers:read',

  /*
   * The VAT return boxes for a period. Narrower than reports:read, so an app
   * that prepares VAT returns can be granted exactly this and no other report.
   */
  VatReturnRead = 'vat_return:read',

  /*
   * A sole trader's or partnership's self-employment summary for a period,
   * with the transaction count and record hash a filing needs.
   * Narrower than reports:read for the same reason as the VAT return scope.
   */
  SelfAssessmentRead = 'self_assessment:read',

  // Marketplace plumbing
  WebhooksManage = 'webhooks:manage',

  /*
   * Open the organisation's installed apps: sign a launch into an app's own
   * interface, as the webapp does when a person clicks an app. For keys a
   * person makes for themselves, such as a desktop app's device key. An app
   * can never request it (see USER_ONLY_SCOPES) and an app installation's
   * key is refused at the route even if it somehow held it, so no app can
   * open another app in the organisation's name.
   */
  AppsLaunch = 'apps:launch',
}

/**
 * Scopes only a person may put on a key they make. A marketplace app can
 * never declare, be granted or hold them.
 */
export const USER_ONLY_SCOPES: ApiScope[] = [ApiScope.AppsLaunch];

/**
 * Every scope value, for validation and for the consent screen.
 */
export const ALL_API_SCOPES: ApiScope[] = Object.values(ApiScope);

/**
 * Human-readable labels shown on the install consent screen.
 * Written from the installing user's point of view, not the system's.
 */
export const API_SCOPE_LABELS: Record<ApiScope, string> = {
  [ApiScope.InvoicesRead]: 'View your invoices',
  [ApiScope.InvoicesWrite]: 'Create and edit invoices',
  [ApiScope.EstimatesRead]: 'View your quotes',
  [ApiScope.EstimatesWrite]: 'Create and edit quotes',
  [ApiScope.ReceiptsRead]: 'View your receipts',
  [ApiScope.ReceiptsWrite]: 'Create and edit receipts',
  [ApiScope.PaymentsReceivedRead]: 'View payments received',
  [ApiScope.PaymentsReceivedWrite]: 'Record and edit payments received',
  [ApiScope.CreditNotesRead]: 'View your credit notes',
  [ApiScope.CreditNotesWrite]: 'Create and edit credit notes',
  [ApiScope.PaymentLinksRead]: 'View your payment links',
  [ApiScope.PaymentLinksWrite]: 'Create and revoke payment links',
  [ApiScope.BillsRead]: 'View your bills',
  [ApiScope.BillsWrite]: 'Create and edit bills',
  [ApiScope.BillPaymentsRead]: 'View payments made',
  [ApiScope.BillPaymentsWrite]: 'Record and edit payments made',
  [ApiScope.VendorCreditsRead]: 'View vendor credits',
  [ApiScope.VendorCreditsWrite]: 'Create and edit vendor credits',
  [ApiScope.ExpensesRead]: 'View your expenses',
  [ApiScope.ExpensesWrite]: 'Create and edit expenses',
  [ApiScope.CustomersRead]: 'View your customers',
  [ApiScope.CustomersWrite]: 'Create and edit customers',
  [ApiScope.VendorsRead]: 'View your vendors',
  [ApiScope.VendorsWrite]: 'Create and edit vendors',
  [ApiScope.ContactsRead]: 'View your customers and vendors',
  [ApiScope.ItemsRead]: 'View your items',
  [ApiScope.ItemsWrite]: 'Create and edit items',
  [ApiScope.InventoryRead]: 'View your stock levels and adjustments',
  [ApiScope.InventoryWrite]: 'Adjust stock and recompute inventory cost',
  [ApiScope.WarehousesRead]: 'View your warehouses',
  [ApiScope.WarehousesWrite]: 'Create, edit and transfer between warehouses',
  [ApiScope.BranchesRead]: 'View your branches',
  [ApiScope.BranchesWrite]: 'Create and edit branches',
  [ApiScope.AccountsRead]: 'View your chart of accounts',
  [ApiScope.AccountsWrite]: 'Create and edit accounts',
  [ApiScope.ManualJournalsRead]: 'View manual journals',
  [ApiScope.ManualJournalsWrite]: 'Create and edit manual journals',
  [ApiScope.ReportsRead]: 'View your financial reports',
  [ApiScope.TaxRatesRead]: 'View your tax rates',
  [ApiScope.TaxRatesWrite]: 'Create and edit tax rates',
  [ApiScope.CurrenciesRead]: 'View your currencies',
  [ApiScope.CurrenciesWrite]: 'Add and remove currencies',
  [ApiScope.ExchangeRatesRead]: 'View your exchange rates',
  [ApiScope.ExchangeRatesWrite]: 'Add and edit exchange rates',
  [ApiScope.TransactionsLockingRead]: 'See which accounting periods are locked',
  [ApiScope.TransactionsLockingWrite]: 'Lock and unlock accounting periods',
  [ApiScope.BankingRead]: 'View your bank accounts and transactions',
  [ApiScope.BankingWrite]: 'Categorize and edit bank transactions',
  [ApiScope.OrganizationRead]: 'View your organization profile',
  [ApiScope.OrganizationWrite]: 'Edit your organization profile',
  [ApiScope.SettingsRead]: 'View your organization settings',
  [ApiScope.SettingsWrite]: 'Change your organization settings',
  [ApiScope.DashboardRead]: 'View your dashboard summary',
  [ApiScope.SubscriptionRead]: 'View your subscription and plan',
  [ApiScope.AuditLogsRead]: 'View your audit log',
  [ApiScope.WorkspacesRead]: 'View your workspaces',
  [ApiScope.WorkspacesWrite]: 'Create and edit workspaces',
  [ApiScope.UsersRead]: 'View the people in your organization',
  [ApiScope.UsersWrite]: 'Invite, edit and deactivate people',
  [ApiScope.RolesRead]: 'View your roles and their permissions',
  [ApiScope.RolesWrite]: 'Create and edit roles, and what they may do',
  [ApiScope.AttachmentsRead]: 'Download your attached files',
  [ApiScope.AttachmentsWrite]: 'Upload and delete attached files',
  [ApiScope.PdfTemplatesRead]: 'View your document templates',
  [ApiScope.PdfTemplatesWrite]: 'Create and edit document templates',
  [ApiScope.ViewsRead]: 'View your saved views',
  [ApiScope.ViewsWrite]: 'Create and edit saved views',
  [ApiScope.ResourcesRead]: 'View the shape of your resources and their fields',
  [ApiScope.PaymentServicesRead]: 'View your connected payment providers',
  [ApiScope.PaymentServicesWrite]: 'Connect and disconnect payment providers',
  [ApiScope.ExportRead]: 'Export your data in bulk',
  [ApiScope.ImportWrite]: 'Import records in bulk',
  [ApiScope.CompanyTaxIdentifiersRead]: 'View your company tax reference (UTR)',
  [ApiScope.VatReturnRead]: 'View your VAT return figures',
  [ApiScope.SelfAssessmentRead]: 'Read Self Assessment summaries',
  [ApiScope.WebhooksManage]: 'Manage its own event subscriptions',
  [ApiScope.AppsLaunch]: 'Open your installed apps',
};

/**
 * Determines whether the granted scope list satisfies a required scope.
 * A `*:write` scope implies the matching `*:read` scope.
 * @param {string[]} granted - Scopes attached to the authenticating API key.
 * @param {ApiScope} required - Scope demanded by the route.
 * @returns {boolean}
 */
export function scopesSatisfy(
  granted: string[] | null | undefined,
  required: ApiScope,
): boolean {
  if (!granted || granted.length === 0) {
    return false;
  }
  if (granted.includes(required)) {
    return true;
  }
  // A write scope implies its read counterpart.
  if (required.endsWith(':read')) {
    const writeEquivalent = `${required.slice(0, -':read'.length)}:write`;
    return granted.includes(writeEquivalent);
  }
  return false;
}

/**
 * Validates that every given value is a known scope.
 * @param {string[]} scopes
 * @returns {string[]} The subset of values that are not valid scopes.
 */
export function findUnknownScopes(scopes: string[]): string[] {
  const known = new Set<string>(ALL_API_SCOPES);

  return scopes.filter((scope) => !known.has(scope));
}

/**
 * Narrows a requested scope list to those the app is permitted to hold.
 * Used at install time so a granted set can never exceed what was declared.
 * @param {string[]} requested
 * @param {string[]} ceiling
 * @returns {string[]}
 */
export function intersectScopes(
  requested: string[],
  ceiling: string[],
): string[] {
  const allowed = new Set(ceiling);

  return requested.filter((scope) => allowed.has(scope));
}

/**
 * CLS keys carrying the authenticated API key context. Set by the API key
 * authorization service; read by ScopeGuard and the per-key throttler.
 */
export const CLS_API_KEY_ID = 'apiKeyId';
export const CLS_API_KEY_SCOPES = 'apiKeyScopes';
export const CLS_APP_INSTALLATION_ID = 'appInstallationId';
/**
 * The organisation of a request authenticated with a plain API key (one for
 * no client and no app), read by the plan's API rate limit. Unset otherwise.
 */
export const CLS_PLAIN_API_KEY_TENANT_ID = 'plainApiKeyTenantId';
