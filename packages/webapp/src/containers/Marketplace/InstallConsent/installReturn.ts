/**
 * Where to go once signed in, when the person arrived from a marketplace's
 * Install button: back to the approval page for that app.
 *
 * Kept in localStorage rather than sessionStorage because a new account's
 * email confirmation can open in another tab, and the path has to survive
 * sign-up and the organisation build too. Only an install approval path is
 * ever returned to, and only for a day, so a stored value can't send anyone
 * elsewhere or linger.
 */
const KEY = 'stewardry.marketplace.install.return';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const INSTALL_PATH = /^\/marketplace\/install\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const isInstallConsentPath = (
  path: string | null | undefined,
): boolean => !!path && INSTALL_PATH.test(path);

export const rememberInstallReturn = (
  path: string,
  now: number = Date.now(),
): void => {
  if (!isInstallConsentPath(path)) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ path, at: now }));
  } catch {
    // Storage refused: the person clicks Install again once signed in.
  }
};

/** The approval page to go back to, if sign-in came from one. */
export const peekInstallReturn = (now: number = Date.now()): string | null => {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const { path, at } = JSON.parse(raw);
    if (!isInstallConsentPath(path) || typeof at !== 'number') return null;
    if (now - at > MAX_AGE_MS || now < at) return null;
    return path;
  } catch {
    return null;
  }
};

/** Called once the approval page has been reached. */
export const forgetInstallReturn = (): void => {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
};
