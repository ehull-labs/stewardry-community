/**
 * Where to go after signing in, when sign-in was asked for by Stewardry
 * Desktop's browser sign-in. Only that page is ever returned to, so a
 * stored path cannot send anyone elsewhere.
 */
const KEY = 'stewardry.desktopSignIn.return';
export const DESKTOP_AUTHORIZE_PATH = '/desktop/authorize';

export const rememberDesktopReturn = (pathAndSearch: string): void => {
  try {
    window.sessionStorage.setItem(KEY, pathAndSearch);
  } catch {
    // Private windows can refuse storage; the person starts again.
  }
};

/** The page to go back to after signing in, if sign-in came from there. */
export const peekDesktopReturn = (): string | null => {
  try {
    const stored = window.sessionStorage.getItem(KEY);
    return stored && stored.startsWith(`${DESKTOP_AUTHORIZE_PATH}?`)
      ? stored
      : null;
  } catch {
    return null;
  }
};

/** Called once back on the page, so later sign-ins go to the dashboard. */
export const forgetDesktopReturn = (): void => {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
};

/** The desktop's own address: http, 127.0.0.1 or [::1], a high port. */
export const isLoopbackRedirect = (value: string | null): value is string => {
  if (!value) return false;
  try {
    const url = new URL(value);
    const port = Number(url.port);
    return (
      url.protocol === 'http:' &&
      (url.hostname === '127.0.0.1' || url.hostname === '[::1]') &&
      Number.isInteger(port) &&
      port >= 1024 &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
};

/** The loopback address with the result added, for the browser to go to. */
export const desktopRedirect = (
  redirectUri: string,
  params: Record<string, string>,
): string => {
  const url = new URL(redirectUri);
  Object.entries(params).forEach(([key, value]) =>
    url.searchParams.set(key, value),
  );
  return url.toString();
};
