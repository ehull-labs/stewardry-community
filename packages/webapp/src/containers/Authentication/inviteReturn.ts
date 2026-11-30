/**
 * Where to go after signing in, when sign-in was asked for by an invite to an
 * existing account. Only an invite page is ever returned to, so a stored path
 * cannot send anyone elsewhere.
 */
const KEY = 'stewardry.invite.return';
const INVITE_ACCEPT_PATH = /^\/auth\/invite\/[^/?#]+\/accept$/;

export const isInviteAcceptPath = (path: string | null | undefined): boolean =>
  !!path && INVITE_ACCEPT_PATH.test(path);

export const rememberInviteReturn = (path: string): void => {
  try {
    window.sessionStorage.setItem(KEY, path);
  } catch {
    // Private windows can refuse storage; the person opens the link again.
  }
};

/** The invite to go back to after signing in, if sign-in came from one. */
export const peekInviteReturn = (): string | null => {
  try {
    const stored = window.sessionStorage.getItem(KEY);
    return isInviteAcceptPath(stored) ? stored : null;
  } catch {
    return null;
  }
};

/** Called once the invite is dealt with, so later sign-ins go to the dashboard. */
export const forgetInviteReturn = (): void => {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
};
