import { AppStatus } from './Marketplace.types';

export const ERRORS = {
  APP_NOT_FOUND: 'APP_NOT_FOUND',
  APP_NOT_PUBLISHED: 'APP_NOT_PUBLISHED',
  APP_NOT_ON_SALE: 'APP_NOT_ON_SALE',
  APP_MANAGED_BY_APP_LIST: 'APP_MANAGED_BY_APP_LIST',
  APP_NOT_ENTITLED: 'APP_NOT_ENTITLED',
  APP_SLUG_NOT_UNIQUE: 'APP_SLUG_NOT_UNIQUE',
  APP_SCOPES_UNKNOWN: 'APP_SCOPES_UNKNOWN',
  APP_SCOPES_RESERVED: 'APP_SCOPES_RESERVED',
  APP_INSTALL_URL_UNSAFE: 'APP_INSTALL_URL_UNSAFE',
  INSTALLATION_KEY_NOT_DELIVERED: 'INSTALLATION_KEY_NOT_DELIVERED',
  APP_SCOPES_EMPTY: 'APP_SCOPES_EMPTY',
  APP_EVENTS_NOT_SUBSCRIBABLE: 'APP_EVENTS_NOT_SUBSCRIBABLE',
  APP_WEBHOOK_URL_MISSING: 'APP_WEBHOOK_URL_MISSING',
  APP_STATUS_TRANSITION_INVALID: 'APP_STATUS_TRANSITION_INVALID',
  APP_NOT_OWNED_BY_USER: 'APP_NOT_OWNED_BY_USER',
  APP_NOT_EDITABLE_IN_REVIEW: 'APP_NOT_EDITABLE_IN_REVIEW',
  APP_REVIEWED_FIELDS_IMMUTABLE: 'APP_REVIEWED_FIELDS_IMMUTABLE',
  APP_ATTESTATION_INCOMPLETE: 'APP_ATTESTATION_INCOMPLETE',
  INSTALLATION_NOT_FOUND: 'INSTALLATION_NOT_FOUND',
  INSTALLATION_ALREADY_EXISTS: 'INSTALLATION_ALREADY_EXISTS',
  INSTALLATION_SUSPENDED: 'INSTALLATION_SUSPENDED',
  INSTALL_SCOPES_EXCEED_CEILING: 'INSTALL_SCOPES_EXCEED_CEILING',
  INSTALL_SCOPES_EMPTY: 'INSTALL_SCOPES_EMPTY',
  INSTALL_WEBHOOK_SUBSCRIPTION_CONFLICT:
    'INSTALL_WEBHOOK_SUBSCRIPTION_CONFLICT',
};

/**
 * How long a billing-service answer about an app is trusted without asking
 * again. Past this it's kept only for when the service can't be reached.
 */
export const APP_ENTITLEMENT_CACHE_TTL_MS = 60_000;

/**
 * How old a last known answer may be and still stand in while the billing
 * service can't be reached. Past this, an app that requires an entitlement is
 * refused.
 */
export const APP_ENTITLEMENT_STALE_LIMIT_MS = 24 * 60 * 60 * 1000;

/**
 * How long installing or launching an app may wait on the billing service.
 */
export const APP_ENTITLEMENT_TIMEOUT_MS = 3_000;

/**
 * Default page size of the marketplace directory listing.
 */
export const MARKETPLACE_APPS_PAGE_SIZE = 20;

/**
 * Hard ceiling of the marketplace directory page size, so a single request can
 * never drag the whole listing through the transformer.
 */
export const MARKETPLACE_APPS_MAX_PAGE_SIZE = 100;

/**
 * Prefix of the API key name minted for an installation, so an app credential
 * reads sensibly next to the hand-made keys of the api keys screen.
 */
export const INSTALLATION_API_KEY_NAME_PREFIX = 'App:';

/**
 * How long fetching the app list may take, and how large it may be.
 */
export const APP_LIST_FETCH_TIMEOUT_MS = 10_000;
export const APP_LIST_MAX_BYTES = 5 * 1024 * 1024;
