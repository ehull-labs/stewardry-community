import { ALL_API_SCOPES, ApiScope } from './Scopes';

/**
 * Risk tier of an API scope, the vocabulary the app review console orders its
 * permission ledger by.
 *
 * The table lives here rather than in the webapp so a new scope cannot be
 * added without a tier: `SCOPE_TIERS` is a total `Record<ApiScope, ScopeTier>`
 * and the compiler refuses an incomplete one. The console keeps its own copy
 * only as a render fallback.
 */
export enum ScopeTier {
  /**
   * Moves money, or moves the books that money is reconciled against. The only
   * tier a reviewer has to attest to individually before an app is published.
   */
  Financial = 'financial',

  /**
   * Every other `*:write` scope: it changes tenant records, but a mistake is
   * an editing mistake rather than a financial one.
   */
  Mutating = 'mutating',

  /**
   * Every `*:read` scope. It cannot change anything, but it can see it.
   */
  Read = 'read',

  /**
   * The app's ability to keep receiving tenant data after the fact, which is
   * its own category rather than a stronger read.
   */
  Egress = 'egress',
}

/**
 * The tier of every API scope. Financial control is the deliberately short
 * list: the scopes that move money or the ledger it is reconciled against,
 * each carrying a comment saying why it is on the list. Everything else falls
 * out of the `:read` / `:write` suffix.
 */
export const SCOPE_TIERS: Record<ApiScope, ScopeTier> = {
  // Sales
  [ApiScope.InvoicesRead]: ScopeTier.Read,
  [ApiScope.InvoicesWrite]: ScopeTier.Mutating,
  [ApiScope.EstimatesRead]: ScopeTier.Read,
  [ApiScope.EstimatesWrite]: ScopeTier.Mutating,
  [ApiScope.ReceiptsRead]: ScopeTier.Read,
  [ApiScope.ReceiptsWrite]: ScopeTier.Mutating,
  [ApiScope.PaymentsReceivedRead]: ScopeTier.Read,
  [ApiScope.PaymentsReceivedWrite]: ScopeTier.Financial,
  [ApiScope.CreditNotesRead]: ScopeTier.Read,
  [ApiScope.CreditNotesWrite]: ScopeTier.Mutating,
  [ApiScope.PaymentLinksRead]: ScopeTier.Read,

  /*
   * Financial: a payment link is a public, unauthenticated invitation to pay.
   * Minting one reaches outside the tenant in a way no other `*:write` does.
   */
  [ApiScope.PaymentLinksWrite]: ScopeTier.Financial,

  // Purchases
  [ApiScope.BillsRead]: ScopeTier.Read,
  [ApiScope.BillsWrite]: ScopeTier.Mutating,
  [ApiScope.BillPaymentsRead]: ScopeTier.Read,
  [ApiScope.BillPaymentsWrite]: ScopeTier.Financial,
  [ApiScope.VendorCreditsRead]: ScopeTier.Read,
  [ApiScope.VendorCreditsWrite]: ScopeTier.Mutating,
  [ApiScope.ExpensesRead]: ScopeTier.Read,
  [ApiScope.ExpensesWrite]: ScopeTier.Mutating,

  // Contacts
  [ApiScope.CustomersRead]: ScopeTier.Read,
  [ApiScope.CustomersWrite]: ScopeTier.Mutating,
  [ApiScope.VendorsRead]: ScopeTier.Read,
  [ApiScope.VendorsWrite]: ScopeTier.Mutating,
  [ApiScope.ContactsRead]: ScopeTier.Read,

  // Catalogue
  [ApiScope.ItemsRead]: ScopeTier.Read,
  [ApiScope.ItemsWrite]: ScopeTier.Mutating,
  [ApiScope.InventoryRead]: ScopeTier.Read,

  /*
   * Financial: a stock adjustment writes inventory ledger entries, and a cost
   * recompute rewrites the cost of goods sold behind every closed period.
   */
  [ApiScope.InventoryWrite]: ScopeTier.Financial,
  [ApiScope.WarehousesRead]: ScopeTier.Read,
  [ApiScope.WarehousesWrite]: ScopeTier.Mutating,
  [ApiScope.BranchesRead]: ScopeTier.Read,
  [ApiScope.BranchesWrite]: ScopeTier.Mutating,

  // Accounting
  [ApiScope.AccountsRead]: ScopeTier.Read,
  [ApiScope.AccountsWrite]: ScopeTier.Financial,
  [ApiScope.ManualJournalsRead]: ScopeTier.Read,
  [ApiScope.ManualJournalsWrite]: ScopeTier.Financial,
  [ApiScope.ReportsRead]: ScopeTier.Read,
  [ApiScope.TaxRatesRead]: ScopeTier.Read,
  [ApiScope.TaxRatesWrite]: ScopeTier.Mutating,
  [ApiScope.CurrenciesRead]: ScopeTier.Read,
  [ApiScope.CurrenciesWrite]: ScopeTier.Mutating,
  [ApiScope.ExchangeRatesRead]: ScopeTier.Read,

  /*
   * Financial: every multi-currency balance in the books is restated through
   * these rates, so editing one silently moves figures nobody touched.
   */
  [ApiScope.ExchangeRatesWrite]: ScopeTier.Financial,
  [ApiScope.TransactionsLockingRead]: ScopeTier.Read,

  /*
   * Financial: it writes no transaction itself, it decides which periods
   * anything else may still write to. Unlocking a closed year is the single
   * most consequential write in the product.
   */
  [ApiScope.TransactionsLockingWrite]: ScopeTier.Financial,

  // Banking
  [ApiScope.BankingRead]: ScopeTier.Read,
  [ApiScope.BankingWrite]: ScopeTier.Financial,

  // Organization
  [ApiScope.OrganizationRead]: ScopeTier.Read,
  [ApiScope.OrganizationWrite]: ScopeTier.Mutating,
  [ApiScope.SettingsRead]: ScopeTier.Read,
  [ApiScope.SettingsWrite]: ScopeTier.Mutating,
  [ApiScope.DashboardRead]: ScopeTier.Read,
  [ApiScope.SubscriptionRead]: ScopeTier.Read,
  [ApiScope.AuditLogsRead]: ScopeTier.Read,
  [ApiScope.WorkspacesRead]: ScopeTier.Read,
  [ApiScope.WorkspacesWrite]: ScopeTier.Mutating,

  /*
   * Mutating, on the same reasoning as the tax identifiers scope below: the
   * tiers rank what a scope does to the books, and a role edit does nothing
   * to them directly. Its weight is that it is the scope by which a narrow
   * grant becomes a wide one, which is handled by making an app name it.
   */
  [ApiScope.UsersRead]: ScopeTier.Read,
  [ApiScope.UsersWrite]: ScopeTier.Mutating,
  [ApiScope.RolesRead]: ScopeTier.Read,
  [ApiScope.RolesWrite]: ScopeTier.Mutating,

  // Supporting resources
  [ApiScope.AttachmentsRead]: ScopeTier.Read,
  [ApiScope.AttachmentsWrite]: ScopeTier.Mutating,
  [ApiScope.PdfTemplatesRead]: ScopeTier.Read,
  [ApiScope.PdfTemplatesWrite]: ScopeTier.Mutating,
  [ApiScope.ViewsRead]: ScopeTier.Read,
  [ApiScope.ViewsWrite]: ScopeTier.Mutating,
  [ApiScope.ResourcesRead]: ScopeTier.Read,
  [ApiScope.PaymentServicesRead]: ScopeTier.Read,

  /*
   * Financial: it decides which payment provider the money collected against
   * this organization's invoices is routed to.
   */
  [ApiScope.PaymentServicesWrite]: ScopeTier.Financial,

  /*
   * Egress rather than read: it is bulk removal of tenant data, and it can
   * drain a ledger the app holds no per-resource read on.
   */
  [ApiScope.ExportRead]: ScopeTier.Egress,

  /*
   * Financial: a bulk import creates transactions across every resource at
   * once, which is the widest single write the API offers.
   */
  [ApiScope.ImportWrite]: ScopeTier.Financial,

  /*
   * Read: it changes nothing. Worth saying why it is not Financial even so —
   * a tax reference is sensitive, but the tiers rank what a scope can *do*,
   * and this one can only look. Its sensitivity is handled by being a
   * separate scope an app must name, not by inflating its tier.
   */
  [ApiScope.CompanyTaxIdentifiersRead]: ScopeTier.Read,

  // Read: it works out figures from the books and changes nothing.
  [ApiScope.VatReturnRead]: ScopeTier.Read,

  // Read, like the VAT return: it works out figures and changes nothing.
  [ApiScope.SelfAssessmentRead]: ScopeTier.Read,

  // Marketplace plumbing
  [ApiScope.WebhooksManage]: ScopeTier.Egress,
  /*
   * Egress: opening an app hands the organisation's identity to another
   * product. Never seen in review, since apps cannot request it, but the
   * table is total and this is the honest tier.
   */
  [ApiScope.AppsLaunch]: ScopeTier.Egress,
};

/**
 * Human-readable tier names, the section headings of the permission ledger.
 */
export const SCOPE_TIER_LABELS: Record<ScopeTier, string> = {
  [ScopeTier.Financial]: 'Financial control',
  [ScopeTier.Mutating]: 'Mutating',
  [ScopeTier.Read]: 'Read',
  [ScopeTier.Egress]: 'Egress',
};

/**
 * Heaviest first. The ledger renders in this order, never alphabetically.
 */
export const SCOPE_TIER_ORDER: ScopeTier[] = [
  ScopeTier.Financial,
  ScopeTier.Egress,
  ScopeTier.Mutating,
  ScopeTier.Read,
];

/**
 * Every financial-control scope. The publish attestation is checked against
 * the intersection of this list and what the app actually asked for.
 */
export const FINANCIAL_TIER_SCOPES: ApiScope[] = ALL_API_SCOPES.filter(
  (scope) => SCOPE_TIERS[scope] === ScopeTier.Financial,
);

/**
 * Retrieves the tier of the given scope.
 * @param {string} scope - The scope value.
 * @returns {ScopeTier | null} The tier, or null when the scope is unknown.
 */
export function getScopeTier(scope: string): ScopeTier | null {
  return SCOPE_TIERS[scope as ApiScope] || null;
}

/**
 * Retrieves the scopes the given scope grants without declaring them.
 *
 * A `*:write` scope implies the matching `*:read` scope — the same rule
 * `scopesSatisfy` enforces at request time — so a listing that declares both
 * is asking for one permission, not two.
 * @param {string} scope - The scope value.
 * @returns {string[]} The implied scopes, empty when the scope implies nothing.
 */
export function getImpliedScopes(scope: string): string[] {
  if (!scope.endsWith(':write')) {
    return [];
  }
  const readEquivalent = `${scope.slice(0, -':write'.length)}:read`;

  return SCOPE_TIERS[readEquivalent as ApiScope] ? [readEquivalent] : [];
}

/**
 * Narrows the given scope list to the members of a single tier.
 * @param {string[]} scopes - The scopes to filter.
 * @param {ScopeTier} tier - The tier to keep.
 * @returns {string[]}
 */
export function filterScopesByTier(
  scopes: string[] | null | undefined,
  tier: ScopeTier,
): string[] {
  return (scopes || []).filter((scope) => getScopeTier(scope) === tier);
}
