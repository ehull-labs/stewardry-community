import intl from 'react-intl-universal';
import type {
  ApiScopeOption,
  AppInstallation,
  MarketplaceApp,
} from '@/hooks/query/marketplace';

/**
 * Builds a lookup of permission key to the plain-language label published
 * for it. Apps carry their own labels, and the permissions catalogue carries
 * the authoritative ones, so the catalogue is merged in last.
 * @param {ApiScopeOption[][]} sources - Label sources, least authoritative first.
 * @returns {Record<string, string>} Lookup keyed by permission.
 */
export const buildScopeLabels = (
  ...sources: Array<ApiScopeOption[] | undefined>
): Record<string, string> =>
  sources.reduce<Record<string, string>>((labels, source) => {
    (source ?? []).forEach((option) => {
      labels[option.scope] = option.label;
    });
    return labels;
  }, {});

/**
 * Turns a raw permission key into a readable sentence. Only used as a
 * fallback when neither the app nor the catalogue names the permission.
 * @param {string} scope - The raw permission key.
 * @returns {string} A readable sentence.
 */
const humanizeScope = (scope: string): string => {
  const [resource, access] = scope.split(':');
  const subject = (resource ?? '').replace(/_/g, ' ');

  if (access === 'write') {
    return intl.get('marketplace.scope.write', { subject });
  }
  if (access === 'read') {
    return intl.get('marketplace.scope.read', { subject });
  }
  return intl.get('marketplace.scope.manage', { subject });
};

/**
 * Retrieves the label to display for the given permission.
 * @param {string} scope - The raw permission key.
 * @param {Record<string, string>} labels - The permission labels lookup.
 * @returns {string} The label to display.
 */
export const getScopeLabel = (
  scope: string,
  labels: Record<string, string>,
): string => labels[scope] || humanizeScope(scope);

/**
 * Retrieves the raw permission keys an app asks for.
 * @param {MarketplaceApp} app - The app being connected.
 * @returns {string[]} The requested permission keys.
 */
export const getRequestedScopes = (app: MarketplaceApp | undefined): string[] =>
  app?.scopesRequested ?? (app?.scopes ?? []).map((option) => option.scope);

/**
 * Retrieves the installations that are still connected.
 * @param {AppInstallation[]} installations - All the installations.
 * @returns {AppInstallation[]} The connected installations.
 */
export const getActiveInstallations = (
  installations: AppInstallation[] | undefined,
): AppInstallation[] =>
  (installations ?? []).filter((installation) => installation.isActive);

/**
 * Retrieves the ids of the apps the organization has connected.
 * @param {AppInstallation[]} installations - All the installations.
 * @returns {Set<number>} The connected app ids.
 */
export const getInstalledAppIds = (
  installations: AppInstallation[] | undefined,
): Set<number> =>
  new Set(
    getActiveInstallations(installations).map(
      (installation) => installation.appId,
    ),
  );

/**
 * Finds the active installation of the given app.
 * @param {AppInstallation[]} installations - All the installations.
 * @param {MarketplaceApp} app - The app to look up.
 * @returns {AppInstallation | undefined} The installation, if connected.
 */
export const findAppInstallation = (
  installations: AppInstallation[] | undefined,
  app: MarketplaceApp | undefined,
): AppInstallation | undefined =>
  getActiveInstallations(installations).find(
    (installation) =>
      (!!app?.id && installation.appId === app.id) ||
      (!!app?.slug && installation.app?.slug === app.slug),
  );
