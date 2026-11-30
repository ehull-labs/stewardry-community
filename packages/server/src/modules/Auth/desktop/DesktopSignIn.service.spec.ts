import { createHash, randomBytes } from 'crypto';
import { ForbiddenException } from '@nestjs/common';
import { ApiScope } from '@/common/types/Scopes';
import { AuthSecurityService } from '../security/AuthSecurity.service';
import {
  DESKTOP_CLIENT,
  DesktopSignInService,
  isLoopbackRedirect,
} from './DesktopSignIn.service';

/** Enough of an Objection model to keep rows in memory. */
function memoryModel() {
  const rows: any[] = [];
  const query = () => {
    const filters: Array<(row: any) => boolean> = [];
    let single = false;
    const q: any = {
      insert(value: any) {
        rows.push({ ...value });
        return Promise.resolve(value);
      },
      findById(id: any) {
        single = true;
        filters.push((row) => row.id === id);
        return q;
      },
      whereNull(column: string) {
        filters.push((row) => row[column] == null);
        return q;
      },
      patch(values: any) {
        const matched = rows.filter((row) => filters.every((f) => f(row)));
        matched.forEach((row) => Object.assign(row, values));
        return Promise.resolve(matched.length);
      },
      then(resolve: any, reject: any) {
        const matched = rows.filter((row) => filters.every((f) => f(row)));
        return Promise.resolve(single ? matched[0] : matched).then(
          resolve,
          reject,
        );
      },
    };
    return q;
  };
  return { rows, query };
}

const REDIRECT = 'http://127.0.0.1:53682/callback';
const pkce = () => {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
};

describe('isLoopbackRedirect', () => {
  it.each([
    ['http://127.0.0.1:53682/callback', true],
    ['http://[::1]:5000/cb', true],
    ['https://127.0.0.1:53682/callback', false],
    ['http://localhost:53682/callback', false],
    ['http://evil.example:53682/callback', false],
    ['http://127.0.0.1/callback', false],
    ['http://127.0.0.1:80/callback', false],
    ['http://127.0.0.1:53682/callback?next=x', false],
    ['http://me@127.0.0.1:53682/callback', false],
    ['not a url', false],
  ])('%s → %s', (uri, ok) => {
    expect(isLoopbackRedirect(uri)).toBe(ok);
  });
});

describe('DesktopSignInService', () => {
  let challenges: ReturnType<typeof memoryModel>;
  let apiKeys: { generateFor: jest.Mock; revokeClientKeys: jest.Mock };
  let plans: { assertClientAllowed: jest.Mock };
  let service: DesktopSignInService;

  beforeEach(() => {
    challenges = memoryModel();
    const key = randomBytes(32).toString('base64');
    const security = new AuthSecurityService(
      { get: () => key } as any,
      memoryModel() as any,
      memoryModel() as any,
      memoryModel() as any,
      challenges as any,
      memoryModel() as any,
      memoryModel() as any,
    );
    apiKeys = {
      generateFor: jest.fn(async () => ({ key: 'bc_device', id: 42 })),
      revokeClientKeys: jest.fn(async () => 1),
    };
    plans = { assertClientAllowed: jest.fn(async () => undefined) };
    service = new DesktopSignInService(
      {
        getTenant: async () => ({ id: 3, organizationId: 'org-abc' }),
        getSystemUser: async () => ({ id: 7 }),
      } as any,
      security,
      apiKeys as any,
      plans as any,
    );
  });

  afterEach(() => jest.useRealTimers());

  const allow = (challenge: string, scopes = [ApiScope.InvoicesRead]) =>
    service.authorize({
      redirectUri: REDIRECT,
      codeChallenge: challenge,
      codeChallengeMethod: 'S256',
      scopes,
      deviceName: "Sam's MacBook",
    });

  it('mints the device key for whoever allowed it, and retires the old one', async () => {
    const { verifier, challenge } = pkce();
    const { code } = await allow(challenge, [
      ApiScope.InvoicesRead,
      ApiScope.InvoicesWrite,
    ]);

    const result = await service.redeem({
      code,
      codeVerifier: verifier,
      redirectUri: REDIRECT,
      replacesKeyIds: [12, 42],
    });

    expect(result).toEqual({
      key: 'bc_device',
      id: 42,
      organizationId: 'org-abc',
      scopes: [ApiScope.InvoicesRead, ApiScope.InvoicesWrite],
    });
    const [tenantId, userId, name, options] = apiKeys.generateFor.mock.calls[0];
    expect([tenantId, userId, name]).toEqual([3, 7, "Sam's MacBook"]);
    expect(options).toMatchObject({
      scopes: [ApiScope.InvoicesRead, ApiScope.InvoicesWrite],
      client: DESKTOP_CLIENT,
    });
    const days = (options.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(Math.round(days)).toBe(90);
    // Never the key it has just made.
    expect(apiKeys.revokeClientKeys).toHaveBeenCalledWith(
      3,
      7,
      DESKTOP_CLIENT,
      [12],
    );
  });

  it('keeps the code itself out of storage', async () => {
    const { code } = await allow(pkce().challenge);
    expect(JSON.stringify(challenges.rows)).not.toContain(code);
  });

  it('spends the code on a wrong verifier, so it cannot be guessed at', async () => {
    const { verifier, challenge } = pkce();
    const { code } = await allow(challenge);

    await expect(
      service.redeem({
        code,
        codeVerifier: pkce().verifier,
        redirectUri: REDIRECT,
      }),
    ).rejects.toThrow('This sign-in has expired or was already used.');
    await expect(
      service.redeem({ code, codeVerifier: verifier, redirectUri: REDIRECT }),
    ).rejects.toThrow('This sign-in has expired or was already used.');
    expect(apiKeys.generateFor).not.toHaveBeenCalled();
  });

  it('refuses a code sent anywhere but where it was issued for', async () => {
    const { verifier, challenge } = pkce();
    const { code } = await allow(challenge);
    await expect(
      service.redeem({
        code,
        codeVerifier: verifier,
        redirectUri: 'http://127.0.0.1:9999/callback',
      }),
    ).rejects.toThrow('This sign-in has expired or was already used.');
  });

  it('refuses a code after its five minutes', async () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 9, 15, 12, 0, 0) });
    const { verifier, challenge } = pkce();
    const { code } = await allow(challenge);
    jest.setSystemTime(Date.UTC(2026, 9, 15, 12, 5, 1));
    await expect(
      service.redeem({ code, codeVerifier: verifier, redirectUri: REDIRECT }),
    ).rejects.toThrow('This sign-in has expired or was already used.');
  });

  it('refuses at the browser step when the plan has no desktop', async () => {
    plans.assertClientAllowed.mockRejectedValueOnce(
      new ForbiddenException('DESKTOP_NOT_IN_PLAN'),
    );
    await expect(allow(pkce().challenge)).rejects.toThrow(
      'DESKTOP_NOT_IN_PLAN',
    );
    expect(challenges.rows).toHaveLength(0);
  });

  it('refuses a redirect off this computer, and scopes it does not know', async () => {
    const { challenge } = pkce();
    await expect(
      service.authorize({
        redirectUri: 'https://evil.example/callback',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        scopes: [ApiScope.InvoicesRead],
        deviceName: 'Mac',
      }),
    ).rejects.toThrow('was not made by the desktop app');
    await expect(
      allow(challenge, ['timesheets:everything' as any]),
    ).rejects.toThrow("doesn't know the permissions timesheets:everything");
  });
});
