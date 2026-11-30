import type { MarketplaceAppsQuery } from './types';

// Query key constants
export const MARKETPLACE_APPS = 'MARKETPLACE_APPS';
export const MARKETPLACE_APP = 'MARKETPLACE_APP';
export const MARKETPLACE_INSTALLATIONS = 'MARKETPLACE_INSTALLATIONS';
export const API_KEY_SCOPES = 'API_KEY_SCOPES';

// Query key factory
export const marketplaceKeys = {
  all: () => [MARKETPLACE_APPS] as const,
  apps: (query?: MarketplaceAppsQuery) => [MARKETPLACE_APPS, query] as const,
  app: (slug: string | null | undefined) => [MARKETPLACE_APP, slug] as const,

  /**
   * Every public app-detail query, whatever slug it is keyed by. `all()` does
   * not reach these: the directory listing and the detail view sit under two
   * different constants (`MARKETPLACE_APPS` / `MARKETPLACE_APP`), and a
   * partial match compares elements for equality rather than by prefix of the
   * string. A mutation that changes what `GET /marketplace/apps/:slug`
   * answers has to invalidate this prefix as well.
   */
  appDetails: () => [MARKETPLACE_APP] as const,

  installations: () => [MARKETPLACE_INSTALLATIONS] as const,
  scopes: () => [API_KEY_SCOPES] as const,
};

// Grouped object for use in components/hooks
export const MarketplaceQueryKeys = {
  MARKETPLACE_APPS,
  MARKETPLACE_APP,
  MARKETPLACE_INSTALLATIONS,
  API_KEY_SCOPES,
} as const;
