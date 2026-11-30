import axios from 'axios';
import { createHmac } from 'crypto';
import { signWebhookPayload } from '@/modules/Webhooks/utils';
import {
  assertSafeInstallUrl,
  DeliverInstallationKeyService,
} from './DeliverInstallationKey.service';
import { RedeliverInstallationKeyService } from './RedeliverInstallationKey.service';

jest.mock('axios');
const post = axios.post as jest.MockedFunction<typeof axios.post>;

const SECRET = 'launch-secret';

const config = (values: Record<string, string>) =>
  ({ get: (k: string) => values[k] }) as any;

const installationWith = (
  installUrl: string | undefined,
  source: string = 'local',
) =>
  ({
    query: () => ({
      findById: () => ({
        withGraphFetched: async () => ({
          id: 3,
          app: {
            slug: 'acme-timesheets',
            name: 'Acme Timesheets',
            installUrl,
            source,
          },
          tenant: { organizationId: 'org-1' },
        }),
      }),
    }),
  }) as any;

describe('DeliverInstallationKeyService', () => {
  beforeEach(() => post.mockReset());

  it('signs exactly as webhook deliveries are signed', () => {
    expect(
      DeliverInstallationKeyService.sign(SECRET, 1700000000, '{"a":1}'),
    ).toBe(signWebhookPayload(SECRET, 1700000000, '{"a":1}'));
  });

  it('posts the key, signed, to the install url', async () => {
    post.mockResolvedValue({ status: 204 } as any);
    const service = new DeliverInstallationKeyService(
      config({
        MARKETPLACE_LAUNCH_SECRET: SECRET,
        MARKETPLACE_INSTALL_URL_ALLOWED_HOSTS: 'apps.internal.test',
      }),
      installationWith(
        'https://apps.internal.test/acme-timesheets/api/marketplace/installation-key',
      ),
    );
    const result = await service.deliverKey(3, { id: 12, key: 'bc_secret' }, [
      'manual_journals:write',
    ]);
    expect(result).toEqual({ delivered: true });

    const [url, rawBody, options] = post.mock.calls[0] as [string, string, any];
    expect(url).toBe(
      'https://apps.internal.test/acme-timesheets/api/marketplace/installation-key',
    );
    const body = JSON.parse(rawBody);
    expect(body).toMatchObject({
      event: 'installation.key',
      installation_id: 3,
      organization_id: 'org-1',
      app: 'acme-timesheets',
      api_key: 'bc_secret',
      api_key_id: 12,
      scopes: ['manual_journals:write'],
    });
    const ts = Number(options.headers['X-Bigcapital-Timestamp']);
    const expected = createHmac('sha256', SECRET)
      .update(`${ts}.${rawBody}`)
      .digest('hex');
    expect(options.headers['X-Bigcapital-Signature']).toBe(
      `sha256=${expected}`,
    );
    expect(options.headers['X-Bigcapital-Event']).toBe('installation.key');
    expect(options.maxRedirects).toBe(0);
  });

  it('reports a refusal instead of throwing', async () => {
    post.mockResolvedValue({ status: 500 } as any);
    const service = new DeliverInstallationKeyService(
      config({
        MARKETPLACE_LAUNCH_SECRET: SECRET,
        MARKETPLACE_INSTALL_URL_ALLOWED_HOSTS: 'apps.internal.test',
      }),
      installationWith('https://apps.internal.test/hook'),
    );
    expect(await service.deliverKey(3, { id: 12, key: 'bc_x' }, [])).toEqual({
      delivered: false,
      reason: 'The app answered HTTP 500.',
    });
  });

  it('never posts a key to a private address that is not allowed', async () => {
    const service = new DeliverInstallationKeyService(
      config({ MARKETPLACE_LAUNCH_SECRET: SECRET }),
      installationWith('http://127.0.0.1:3900/hook'),
    );
    const result = await service.deliverKey(3, { id: 12, key: 'bc_x' }, []);
    expect(result.delivered).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it('trusts the install url host of an app from the verified app list', async () => {
    post.mockResolvedValue({ status: 204 } as any);
    const service = new DeliverInstallationKeyService(
      config({ MARKETPLACE_LAUNCH_SECRET: SECRET }),
      installationWith('http://127.0.0.1:3900/hook', 'app_list'),
    );
    const result = await service.deliverKey(3, { id: 12, key: 'bc_x' }, []);
    expect(result).toEqual({ delivered: true });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('does nothing for an app without an install url, or without a secret', async () => {
    const none = new DeliverInstallationKeyService(
      config({ MARKETPLACE_LAUNCH_SECRET: SECRET }),
      installationWith(undefined),
    );
    expect((await none.deliverKey(3, { id: 1, key: 'k' }, [])).delivered).toBe(
      false,
    );
    const unsigned = new DeliverInstallationKeyService(
      config({}),
      installationWith('https://apps.internal.test/hook'),
    );
    expect(
      (await unsigned.deliverKey(3, { id: 1, key: 'k' }, [])).reason,
    ).toContain('MARKETPLACE_LAUNCH_SECRET');
    expect(post).not.toHaveBeenCalled();
  });

  it('tells the app when an installation is removed', async () => {
    post.mockResolvedValue({ status: 200 } as any);
    const service = new DeliverInstallationKeyService(
      config({
        MARKETPLACE_LAUNCH_SECRET: SECRET,
        MARKETPLACE_INSTALL_URL_ALLOWED_HOSTS: 'apps.internal.test',
      }),
      installationWith('https://apps.internal.test/hook'),
    );
    expect((await service.notifyRemoved(3)).delivered).toBe(true);
    const body = JSON.parse(post.mock.calls[0][1] as string);
    expect(body).toMatchObject({
      event: 'installation.removed',
      installation_id: 3,
      organization_id: 'org-1',
    });
    expect(body.api_key).toBeUndefined();
  });
});

describe('assertSafeInstallUrl', () => {
  const env = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = env;
  });

  it('allows a listed host on a private network', async () => {
    await expect(
      assertSafeInstallUrl('https://app.stewardry.test/x', [
        'app.stewardry.test',
      ]),
    ).resolves.toBeUndefined();
  });

  it('still wants https for a listed host in production', async () => {
    process.env.NODE_ENV = 'production';
    await expect(
      assertSafeInstallUrl('http://app.stewardry.test/x', [
        'app.stewardry.test',
      ]),
    ).rejects.toThrow('https');
  });

  it('refuses an unlisted private host', async () => {
    await expect(
      assertSafeInstallUrl('http://localhost:3900/x', []),
    ).rejects.toThrow();
  });

  it('explains a refusal in terms of an install url', async () => {
    await expect(
      assertSafeInstallUrl('https://10.9.9.9/x', []),
    ).rejects.toThrow(/^The install url host/);
  });
});

describe('RedeliverInstallationKeyService', () => {
  const make = (delivered: boolean) => {
    const calls: string[] = [];
    const generateApiKey = {
      generate: jest.fn(async () => ({ id: 50, key: 'bc_fresh' })),
      revoke: jest.fn(async (id: number) => {
        calls.push(`revoke:${id}`);
        return { id, revoked: true };
      }),
      revokeByInstallationExcept: jest.fn(
        async (_i: number, _t: number, keep: number) => {
          calls.push(`revokeExcept:${keep}`);
          return 1;
        },
      ),
    } as any;
    const deliver = {
      deliverKey: jest.fn(async () =>
        delivered
          ? { delivered: true }
          : { delivered: false, reason: 'The app answered HTTP 503.' },
      ),
    } as any;
    const installationModel = {
      query: () => ({
        findOne: () => ({
          withGraphFetched: async () => ({
            id: 3,
            status: 'active',
            scopesGranted: ['manual_journals:write'],
            app: {
              name: 'Acme Timesheets',
              installUrl: 'https://apps.internal.test/hook',
            },
          }),
        }),
      }),
    } as any;
    const tenancy = { getTenant: async () => ({ id: 7 }) } as any;
    return {
      service: new RedeliverInstallationKeyService(
        tenancy,
        generateApiKey,
        deliver,
        installationModel,
        {} as any,
      ),
      calls,
      generateApiKey,
    };
  };

  it('revokes the old key only once the app has the new one', async () => {
    const { service, calls, generateApiKey } = make(true);
    await expect(service.redeliver(3)).resolves.toEqual({
      delivered: true,
      apiKeyId: 50,
      revokedApiKeys: 1,
    });
    expect(generateApiKey.generate).toHaveBeenCalledWith(
      'App: Acme Timesheets',
      { scopes: ['manual_journals:write'], appInstallationId: 3 },
    );
    expect(calls).toEqual(['revokeExcept:50']);
  });

  it('on a failed delivery revokes only the new key, leaving the app working', async () => {
    const { service, calls } = make(false);
    await expect(service.redeliver(3)).rejects.toThrow("didn't accept");
    expect(calls).toEqual(['revoke:50']);
  });
});

describe('RedeliverInstallationKeyService.redeliverForApp', () => {
  const app = {
    id: 9,
    name: 'Acme Timesheets',
    installUrl: 'https://apps.internal.test/hook',
  };
  const installations = [
    { id: 3, tenantId: 70, installedByUserId: 700, scopesGranted: ['a:read'] },
    { id: 4, tenantId: 80, installedByUserId: 800, scopesGranted: ['a:read'] },
    { id: 5, tenantId: 90, installedByUserId: null, scopesGranted: [] },
  ];

  const make = (refuse: number[]) => {
    const calls: string[] = [];
    let nextKey = 60;
    const generateApiKey = {
      generateFor: jest.fn(async (tenantId: number, userId: number) => {
        const id = nextKey++;
        calls.push(`mint:${id}@${tenantId}/${userId}`);
        return { id, key: `bc_${id}` };
      }),
      revokeForTenant: jest.fn(async (id: number, tenantId: number) => {
        calls.push(`revoke:${id}@${tenantId}`);
        return 1;
      }),
      revokeByInstallationExcept: jest.fn(
        async (inst: number, tenantId: number, keep: number) => {
          calls.push(`revokeExcept:${inst}@${tenantId}:keep${keep}`);
          return 1;
        },
      ),
    } as any;
    const deliver = {
      deliverKey: jest.fn(async (installationId: number) =>
        refuse.includes(installationId)
          ? { delivered: false, reason: 'The app answered HTTP 503.' }
          : { delivered: true },
      ),
    } as any;
    const installationModel = {
      query: () => ({
        where: () => ({ orderBy: async () => installations }),
      }),
    } as any;
    const appModel = { query: () => ({ findById: async () => app }) } as any;
    const service = new RedeliverInstallationKeyService(
      {} as any,
      generateApiKey,
      deliver,
      installationModel,
      appModel,
    );
    return { service, calls };
  };

  it("mints each key in the installation's own organisation, as its installer", async () => {
    const { service, calls } = make([4]);
    const report = await service.redeliverForApp(9);
    expect(report).toMatchObject({ delivered: 1, failed: 2 });
    expect(report.installations).toEqual([
      { installationId: 3, delivered: true, apiKeyId: 60, revokedApiKeys: 1 },
      {
        installationId: 4,
        delivered: false,
        reason: 'The app answered HTTP 503.',
      },
      expect.objectContaining({ installationId: 5, delivered: false }),
    ]);
    expect(calls).toEqual([
      'mint:60@70/700',
      'revokeExcept:3@70:keep60',
      // Refused: only the new key goes, in its own organisation.
      'mint:61@80/800',
      'revoke:61@80',
    ]);
  });
});
