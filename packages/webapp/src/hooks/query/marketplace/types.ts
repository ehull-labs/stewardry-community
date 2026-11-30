/**
 * Marketplace resource shapes.
 *
 * These interfaces are hand-written rather than generated, because the
 * marketplace endpoints are not part of the published OpenAPI schema yet.
 * The server serializes responses to snake_case, so every hook in this folder
 * runs the payload through `transformToCamelCase` before it reaches here.
 */

/**
 * A single permission an app can ask for, paired with the plain-language
 * label shown to the person approving the install.
 */
export interface ApiScopeOption {
  scope: string;
  label: string;
}

/**
 * The build of itself an app last reported, for one installation.
 *
 * Reported by the app through that installation's credential rather than typed
 * by anyone, so it goes stale only if the app stops reporting — and
 * `reportedAt` is how you tell that it has. Belongs to the installation rather
 * than the app: each workspace sees what its own installation reported, and
 * nothing another workspace sent.
 */
export interface AppBuild {
  version: string;
  commit: string | null;
  builtAt: string | null;
  environment: string | null;
  /** When the platform last heard, as opposed to when the build was made. */
  reportedAt: string | null;
}

/**
 * A published app in the marketplace directory.
 */
export interface MarketplaceApp {
  /**
   * Where the app's own interface lives, if it publishes one. Apps are
   * separate products on their own origins; the platform links out to them.
   */
  launchUrl?: string | null;
  id: number;
  slug: string;
  name: string;

  /** Company or person that publishes the app. */
  publisherName: string;

  /** Where to reach the publisher. */
  publisherEmail?: string;

  /** One-line summary shown on the directory card. */
  shortDescription?: string;

  /** Long-form description shown on the app detail page. */
  description?: string;

  iconUrl?: string;
  websiteUrl?: string;
  supportUrl?: string;

  /** The raw permission keys the app declared. */
  scopesRequested: string[];

  /** The declared permissions, already carrying their consent labels. */
  scopes: ApiScopeOption[];

  webhookUrl?: string;
  webhookEvents?: string[];
  redirectUri?: string;

  status: string;
  isPublished: boolean;

  /** False when the app takes no new installations; existing ones keep working. */
  onSale?: boolean;

  /** A one-line price published by the app list, shown at consent. */
  priceSummary?: string | null;

  /** Whether using the app needs a billing entitlement (a paid app). */
  requiresEntitlement?: boolean;
  reviewedAt?: string;
  publishedAt?: string;
  publishedAtFormatted?: string;
  createdAt?: string;
}

/**
 * Pagination envelope of the directory listing.
 */
export interface MarketplaceAppsPagination {
  page: number;
  pageSize: number;
  total: number;
}

/**
 * Response of the marketplace directory listing.
 */
export interface MarketplaceAppsResponse {
  data: MarketplaceApp[];
  pagination: MarketplaceAppsPagination;
}

/**
 * Query parameters accepted by the marketplace directory listing.
 */
export interface MarketplaceAppsQuery {
  page?: number;
  pageSize?: number;

  /** Searches the app name, slug and publisher name. */
  search?: string;
}

/**
 * An app the current organization has connected.
 */
export interface AppInstallation {
  id: number;
  appId: number;

  /** The raw permission keys granted at consent time. */
  scopesGranted: string[];

  /** The granted permissions, already carrying their consent labels. */
  scopes: ApiScopeOption[];

  /**
   * What the app's listing now asks for beyond the grant, labelled the same
   * way. Empty unless the listing widened since the install; the app keeps its
   * old access until someone approves.
   */
  pendingScopes?: ApiScopeOption[];

  status: string;
  isActive: boolean;
  installedAt?: string;
  installedAtFormatted?: string;
  uninstalledAt?: string | null;
  uninstalledAtFormatted?: string;

  /** The connected app, graph-fetched by the installations endpoint. */
  app?: MarketplaceApp;

  /**
   * What this workspace's installation last reported about its build.
   *
   * Null until the app reports, which most never will — reporting is offered
   * to publishers, not required of them.
   */
  build?: AppBuild | null;
}

/**
 * Result of connecting an app. The key is the one moment the plaintext value
 * exists — it is never returned again.
 */
export interface InstallMarketplaceAppResponse {
  installation: AppInstallation;
  apiKey: {
    id: number;
    key: string;
  };
  /** Whether the key was handed straight to the app at its install url. */
  keyDelivered?: boolean;
  /** Why it couldn't be, when the app declares an install url. */
  keyDeliveryProblem?: string;
}

/**
 * Result of removing an app, summarising what was torn down with it.
 */
export interface UninstallMarketplaceAppResponse {
  id: number;
  uninstalled: boolean;
  revokedApiKeys: number;
  deletedWebhookSubscriptions: number;
}

/**
 * Values sent when connecting an app.
 */
export interface InstallMarketplaceAppValues {
  slug: string;
  scopes: string[];
}

/**
 * Lifecycle status of an app listing, mirrored from the server `AppStatus`
 * enum. The public directory only ever sees `published`; the admin review
 * console sees all four.
 */
export type MarketplaceAppStatus =
  | 'draft'
  | 'in_review'
  | 'published'
  | 'suspended';

/**
 * Risk tier of a permission. Owned by the server so the ordering cannot drift
 * from the scope table the day a thirty-fourth scope is added.
 *
 * - `financial` — moves money or rewrites the ledger.
 * - `mutating` — every other write.
 * - `read` — read-only access.
 * - `egress` — the app's ability to keep receiving data after the fact.
 */
export type ApiScopeTier = 'financial' | 'mutating' | 'read' | 'egress';

/**
 * A permission carrying everything the review screen needs to rank it: its
 * risk tier, and the scopes it implies (a `*:write` implies its `*:read`, so
 * a redundantly declared read folds into the write row).
 *
 * `tier` is nullable and both fields are optional on purpose. The webapp keeps
 * a static tier table as a render fallback, for an unrecognised scope and for
 * a server that predates the tiered `/api-keys/scopes` payload.
 */
export interface ApiScopeDescriptor extends ApiScopeOption {
  tier?: ApiScopeTier | null;
  implies?: string[];
}
