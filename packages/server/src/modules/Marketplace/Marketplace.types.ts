import { ApiScope } from '@/common/types/Scopes';
import { ScopeTier } from '@/common/types/ScopeTiers';

/**
 * Lifecycle of a marketplace app listing.
 * An app may only move draft -> in_review -> published, or -> suspended
 * from any state.
 */
export enum AppStatus {
  Draft = 'draft',
  InReview = 'in_review',
  Published = 'published',
  Suspended = 'suspended',
  /**
   * Taken out of the marketplace by the app list without being stopped:
   * existing installations keep working, nobody new can install it.
   */
  Unlisted = 'unlisted',
}

/**
 * Where a listing comes from. `app_list` rows are copied from the signed app
 * list (MARKETPLACE_APP_LIST_URL) and can't be edited or reviewed here.
 */
export enum AppSource {
  Local = 'local',
  AppList = 'app_list',
}

/**
 * Lifecycle of a single tenant's installation of an app.
 */
export enum InstallationStatus {
  Active = 'active',
  Uninstalled = 'uninstalled',
  Suspended = 'suspended',
}

/**
 * A scope value paired with its human-readable label, its risk tier and the
 * scopes it grants without declaring them, so the consent screen and the
 * review ledger can both render a permission list without a second lookup.
 */
/**
 * What an app last reported about the build of itself that is running.
 *
 * Every field is either something the app derived from its own package and
 * deployment, or null. Nothing here is a secret: a version, a public commit,
 * two timestamps and a deployment name.
 */
export interface IAppBuild {
  version: string;
  commit: string | null;
  builtAt: string | null;
  environment: string | null;
  /** When the platform last heard, as opposed to when the build was made. */
  reportedAt: string | null;
}

export interface IScopeDescriptor {
  scope: ApiScope | string;
  label: string;
  tier: ScopeTier | null;
  implies: string[];
}

/**
 * Result of a successful install. The plaintext API key is present exactly
 * once, in this payload, and can never be read again.
 */
export interface IInstallAppResult {
  installation: Record<string, any>;
  apiKey: {
    id: number;
    key: string;
  };
  /** Whether the key was also handed straight to the app at its install url. */
  keyDelivered: boolean;
  /** Why it couldn't be, when the app declares an install url. */
  keyDeliveryProblem?: string;
}

/** Payload of `events.marketplace.appInstalled` / `appUninstalled`. */
export interface IMarketplaceAppInstallationEventPayload {
  tenantId: number;
  organizationId: string;
  installationId: number;
  appId: number;
  appSlug: string;
}
