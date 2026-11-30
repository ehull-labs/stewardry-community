import type {
  AppInstallation,
  MarketplaceApp,
} from '@/hooks/query/marketplace';

/**
 * What the Apps page offers for one app:
 * - `open`: the organization has it, and it has an interface to open;
 * - `none`: the organization has it, but there is nothing to open;
 * - `install`: the organization does not have it, and it is on sale;
 * - `unavailable`: the organization does not have it, and it is off sale.
 *
 * Whether the organization's plan covers a paid app is billing's answer, given
 * when the app is opened; a refusal there shows the plan message.
 */
export type AppDirectoryAction = 'open' | 'none' | 'install' | 'unavailable';

export interface AppDirectoryEntry {
  app: MarketplaceApp;
  /** The organization's active installation, when it has the app. */
  installation?: AppInstallation;
  action: AppDirectoryAction;
}

/**
 * Every app the organization can see on its Apps page: the published
 * directory, plus any app it still has installed that the directory no longer
 * lists (so it can still be opened or removed). Apps it has come first, then
 * the rest, each group by name.
 * @param {MarketplaceApp[] | undefined} apps - The published directory.
 * @param {AppInstallation[] | undefined} installations - All installations.
 * @param {(app) => boolean} canOpen - Whether an app has an interface to open.
 * @returns {AppDirectoryEntry[]}
 */
export function buildAppDirectory(
  apps: MarketplaceApp[] | undefined,
  installations: AppInstallation[] | undefined,
  canOpen: (app: MarketplaceApp | undefined) => boolean,
): AppDirectoryEntry[] {
  const active = (installations ?? []).filter((i) => i.isActive);
  const installationByApp = new Map(active.map((i) => [i.appId, i]));

  const listed = new Map((apps ?? []).map((a) => [a.id, a]));
  active.forEach((i) => {
    if (!listed.has(i.appId) && i.app) listed.set(i.appId, i.app);
  });

  const entries = [...listed.values()].map((app): AppDirectoryEntry => {
    const installation = installationByApp.get(app.id);
    if (installation) {
      // The installed copy carries the launch address; the listing may not.
      const installedApp = installation.app ?? app;
      return {
        app,
        installation,
        action: canOpen(installedApp) ? 'open' : 'none',
      };
    }
    return {
      app,
      action: app.onSale === false ? 'unavailable' : 'install',
    };
  });

  return entries.sort(
    (a, b) =>
      Number(!a.installation) - Number(!b.installation) ||
      a.app.name.localeCompare(b.app.name),
  );
}

/**
 * Narrows the directory to apps whose name or publisher contains the search.
 * @param {AppDirectoryEntry[]} entries - The directory.
 * @param {string} search - What was typed.
 * @returns {AppDirectoryEntry[]}
 */
export function filterAppDirectory(
  entries: AppDirectoryEntry[],
  search: string,
): AppDirectoryEntry[] {
  const term = search.trim().toLowerCase();
  if (!term) return entries;
  return entries.filter((e) =>
    `${e.app.name} ${e.app.publisherName ?? ''}`.toLowerCase().includes(term),
  );
}
