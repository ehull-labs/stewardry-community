// @ts-nocheck
import {
  isReauthenticationCurrent,
  REAUTHENTICATION_TTL_MS,
  reauthenticationExpiresAt,
  remainingLabel,
} from '../reauthentication';

describe('security reauthentication expiry', () => {
  const now = Date.UTC(2026, 9, 6, 12, 0, 0);

  it('uses the expiry returned by the API while it is still in the future', () => {
    const expiresAt = new Date(now + 90_000).toISOString();

    expect(reauthenticationExpiresAt(expiresAt, now)).toBe(now + 90_000);
  });

  it('falls back to the five-minute server contract for malformed expiry data', () => {
    expect(reauthenticationExpiresAt('not-a-date', now)).toBe(
      now + REAUTHENTICATION_TTL_MS,
    );
  });

  it('rejects a token at its exact expiry rather than sending it to an action', () => {
    const reauthentication = { token: 'test-token', expiresAt: now + 1 };

    expect(isReauthenticationCurrent(reauthentication, now)).toBe(true);
    expect(isReauthenticationCurrent(reauthentication, now + 1)).toBe(false);
  });
});

describe('time left on a confirmation', () => {
  const now = Date.UTC(2026, 9, 6, 12, 0, 0);

  it('reads as minutes and seconds', () => {
    expect(remainingLabel(now + 4 * 60_000 + 32_000, now)).toBe('4:32');
    expect(remainingLabel(now + 9_000, now)).toBe('0:09');
  });

  it('rounds part seconds up so it never shows 0:00 while still valid', () => {
    expect(remainingLabel(now + 400, now)).toBe('0:01');
    expect(remainingLabel(now, now)).toBe('0:00');
  });
});
