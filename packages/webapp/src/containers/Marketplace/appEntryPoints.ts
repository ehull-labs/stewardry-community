/**
 * Where an installed app takes you.
 *
 * Installing an app used to lead to a Manage button that returned to the list
 * of installed apps: a loop rather than a destination. Anything an app can
 * actually do lives in the app, so the platform needs to know where that is.
 *
 * It reads that from the app's own record. There is deliberately no registry
 * of known apps here and no branch on a slug: a platform that has to be edited
 * before a new app can be opened is not a marketplace. Apps are separate
 * products, frequently under different licences, and they host their own
 * screens — the platform's part is to know the address and to send the user
 * there, having said where they are going.
 */

/** An app's own interface, where it has published one. */
export interface AppEntryPoint {
  /** Absolute URL of the app's interface. */
  url: string;
  /** True when it leaves the platform, so the UI can say so. */
  external: boolean;
}

interface AppWithLaunchUrl {
  launchUrl?: string | null;
}

/**
 * Only http(s) is followed.
 *
 * The value is publisher-supplied and ends up in an href, so a `javascript:`
 * or `data:` URL would be script execution handed to a third party by the
 * platform. Anything that is not a well-formed http(s) URL is treated as no
 * entry point at all.
 *
 * @param {AppWithLaunchUrl | null | undefined} app - The app record.
 * @returns {AppEntryPoint | null} Its interface, or null where it has none.
 */
export const entryPointFor = (
  app: AppWithLaunchUrl | null | undefined,
): AppEntryPoint | null => {
  const raw = app?.launchUrl?.trim();
  if (!raw) return null;

  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return {
      url: url.toString(),
      external: url.origin !== window.location.origin,
    };
  } catch {
    return null;
  }
};
