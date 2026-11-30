export const REAUTHENTICATION_TTL_MS = 5 * 60 * 1000;

export type Reauthentication = {
  token: string;
  expiresAt: number;
};

export function reauthenticationExpiresAt(value: unknown, now = Date.now()) {
  const parsed = typeof value === 'string' ? Date.parse(value) : NaN;

  return Number.isFinite(parsed) && parsed > now
    ? parsed
    : now + REAUTHENTICATION_TTL_MS;
}

export function isReauthenticationCurrent(
  reauthentication: Reauthentication | undefined,
  now = Date.now(),
) {
  return !!reauthentication && reauthentication.expiresAt > now;
}

/** "4:32" — what is left of a confirmation, never 0:00 while it still holds. */
export function remainingLabel(expiresAt: number, now = Date.now()) {
  const seconds = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
