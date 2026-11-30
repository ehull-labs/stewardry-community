import * as crypto from 'crypto';
import axios from 'axios';
import { SyncAppListService } from './SyncAppList.service';
import { AppSource, AppStatus } from '../Marketplace.types';

jest.mock('axios');
const get = axios.get as jest.MockedFunction<typeof axios.get>;

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
const PUBLIC_KEY = publicKey
  .export({ format: 'der', type: 'spki' })
  .toString('base64');

const SETTINGS = {
  MARKETPLACE_APP_LIST_URL: 'https://provider.example.com/app-list',
  MARKETPLACE_APP_LIST_PUBLIC_KEY: PUBLIC_KEY,
};
const config = (values: Record<string, string>) =>
  ({ get: (k: string) => values[k] }) as any;

const listing = (overrides: Record<string, unknown> = {}) => ({
  slug: 'pine',
  name: 'Pine',
  publisher_name: 'Stewardry',
  scopes_requested: ['accounts:read'],
  install_url: 'https://pine.example.com/key',
  status: 'published',
  on_sale: true,
  ...overrides,
});

const serve = (
  apps: unknown[],
  { issuedAt = '2026-11-14T09:00:00.000Z', signWith = privateKey } = {},
) => {
  const bytes = Buffer.from(
    JSON.stringify({ version: 1, issued_at: issuedAt, apps }),
  );
  get.mockResolvedValue({
    status: 200,
    data: bytes,
    headers: {
      'x-app-list-signature': crypto
        .sign(null, bytes, signWith)
        .toString('base64'),
    },
  } as any);
};

/** Just enough of the system models for a sync to run against memory. */
function fakeStore(
  apps: Record<string, any>[],
  installations: Record<string, any>[] = [],
  state: Record<string, any> | null = null,
) {
  let nextId = 100;
  const stateRows = state ? [state] : [];
  const stateTable = () => ({
    orderBy: () => ({ first: async () => stateRows[0] }),
    where: () => ({
      update: async (fields) => Object.assign(stateRows[0], fields),
    }),
    insert: async (fields) => stateRows.push({ id: 1, ...fields }),
  });
  const appQuery = () => ({
    select: async () => apps.map((app) => ({ ...app })),
    patch: (fields) => ({
      where: async (_: string, id: number) =>
        Object.assign(
          apps.find((app) => app.id === id),
          fields,
        ),
    }),
    insert: async (fields) => {
      const app = { id: nextId++, ...fields };
      apps.push(app);
      return app;
    },
    findOne: async ({ slug }) => apps.find((app) => app.slug === slug),
    whereIn: (_: string, ids: number[]) => ({
      select: async () => apps.filter((app) => ids.includes(app.id)),
      patch: async (fields) =>
        apps
          .filter((app) => ids.includes(app.id))
          .forEach((app) => Object.assign(app, fields)),
    }),
  });
  const marketplaceAppModel = {
    knex: () => stateTable,
    query: jest.fn(appQuery),
    transaction: async (callback) => callback(stateTable),
  } as any;
  const appInstallationModel = {
    query: () => ({
      where: ({ appId }) => ({
        whereNot: async () => installations.filter((i) => i.appId === appId),
      }),
      patch: (fields) => ({
        where: async (_: string, id: number) =>
          Object.assign(
            installations.find((i) => i.id === id),
            fields,
          ),
      }),
    }),
  } as any;
  return { marketplaceAppModel, appInstallationModel, stateRows };
}

const build = (store: ReturnType<typeof fakeStore>, settings = SETTINGS) => {
  const contain = { containActiveInstallations: jest.fn(async () => 2) };
  const generateApiKey = { narrowScopesByInstallation: jest.fn(async () => 1) };
  const service = new SyncAppListService(
    config(settings),
    contain as any,
    generateApiKey as any,
    store.marketplaceAppModel,
    store.appInstallationModel,
  );
  return { service, contain, generateApiKey };
};

describe('SyncAppListService', () => {
  beforeEach(() => get.mockReset());

  it('does nothing without both settings', async () => {
    const { service } = build(fakeStore([]), {
      MARKETPLACE_APP_LIST_URL: 'https://provider.example.com/app-list',
    } as any);
    expect(service.isConfigured()).toBe(false);
    expect((await service.sync()).applied).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  it('rejects a list signed by another key and changes nothing', async () => {
    const store = fakeStore([]);
    const { service } = build(store);
    serve([listing()], {
      signWith: crypto.generateKeyPairSync('ed25519').privateKey,
    });
    const result = await service.sync();
    expect(result.applied).toBe(false);
    expect(result.reason).toMatch(/signature/);
    expect(store.marketplaceAppModel.query).not.toHaveBeenCalled();
  });

  it('keeps the last copy when the provider is unreachable', async () => {
    const store = fakeStore([]);
    const { service } = build(store);
    get.mockRejectedValue(new Error('connect ECONNREFUSED'));
    const result = await service.sync();
    expect(result).toMatchObject({ applied: false });
    expect(store.marketplaceAppModel.query).not.toHaveBeenCalled();
  });

  it('refuses a list older than the last one applied', async () => {
    const store = fakeStore([], [], {
      id: 1,
      lastIssuedAt: '2026-11-14T10:00:00.000Z',
    });
    const { service } = build(store);
    serve([listing()], { issuedAt: '2026-11-14T09:00:00.000Z' });
    const result = await service.sync();
    expect(result.applied).toBe(false);
    expect(result.reason).toMatch(/before the one already applied/);
    expect(store.marketplaceAppModel.query).not.toHaveBeenCalled();
  });

  it('narrows what was offered, so a dropped scope is asked for afresh later', async () => {
    const installations = [
      {
        id: 50,
        appId: 1,
        tenantId: 4,
        scopesGranted: ['accounts:read'],
        scopesOffered: ['accounts:read', 'bills:read'],
      },
    ];
    const store = fakeStore(
      [
        {
          id: 1,
          slug: 'pine',
          source: AppSource.AppList,
          status: AppStatus.Published,
          scopesRequested: ['accounts:read', 'bills:read'],
        },
      ],
      installations,
    );
    const { service, generateApiKey } = build(store);
    serve([listing()]);

    await service.sync();

    expect(installations[0].scopesGranted).toEqual(['accounts:read']);
    expect(installations[0].scopesOffered).toEqual(['accounts:read']);
    expect(generateApiKey.narrowScopesByInstallation).not.toHaveBeenCalled();
  });

  it('takes over, narrows, suspends, unlists and remembers the list', async () => {
    const store = fakeStore(
      [
        {
          id: 1,
          slug: 'pine',
          source: AppSource.Local,
          status: AppStatus.Published,
          scopesRequested: ['accounts:read', 'manual_journals:write'],
          installUrl: 'https://pine.example.com/key',
          launchUrl: 'https://pine.example.com/',
          publishedAt: new Date('2026-10-01'),
        },
        {
          id: 2,
          slug: 'cedar',
          source: AppSource.AppList,
          status: AppStatus.Published,
          scopesRequested: ['accounts:read'],
          installUrl: null,
          publishedAt: new Date('2026-10-01'),
        },
        {
          id: 3,
          slug: 'old-app',
          source: AppSource.AppList,
          status: AppStatus.Published,
          scopesRequested: ['accounts:read'],
          installUrl: null,
          publishedAt: new Date('2026-10-01'),
        },
      ],
      [
        {
          id: 50,
          appId: 1,
          tenantId: 9,
          scopesGranted: ['accounts:read', 'manual_journals:write'],
        },
      ],
    );
    const { service, contain, generateApiKey } = build(store);
    serve([
      listing(),
      listing({
        slug: 'cedar',
        name: 'Cedar',
        status: 'suspended',
        install_url: null,
      }),
      listing({ slug: 'teak', name: 'Teak', on_sale: false }),
    ]);

    const result = await service.sync();

    expect(result).toMatchObject({
      applied: true,
      added: ['teak'],
      updated: ['pine', 'cedar'],
      suspended: ['cedar'],
      unlisted: ['old-app'],
      revokedInstallations: 2,
      narrowedInstallations: 1,
      installUrlChanged: [],
    });
    const [pine, cedar, oldApp, teak] = await store.marketplaceAppModel
      .query()
      .select();
    // Taken over by slug: same id, now read-only, local launch url kept.
    expect(pine).toMatchObject({
      id: 1,
      source: AppSource.AppList,
      scopesRequested: ['accounts:read'],
      launchUrl: 'https://pine.example.com/',
    });
    expect(cedar.status).toBe(AppStatus.Suspended);
    expect(oldApp.status).toBe(AppStatus.Unlisted);
    expect(teak).toMatchObject({ source: AppSource.AppList, onSale: false });

    expect(contain.containActiveInstallations).toHaveBeenCalledWith(2);
    expect(generateApiKey.narrowScopesByInstallation).toHaveBeenCalledWith(
      50,
      9,
      ['accounts:read'],
      expect.anything(),
    );
    expect(store.stateRows[0].lastIssuedAt.toISOString()).toBe(
      '2026-11-14T09:00:00.000Z',
    );
  });
});

describe('SyncAppListService.importManifest', () => {
  const manifest = (apps: unknown[], extra: Record<string, unknown> = {}) =>
    Buffer.from(JSON.stringify({ apps, ...extra }));

  it('registers an installable app on an instance with no catalogue', async () => {
    const store = fakeStore([]);
    const { service } = build(store, {} as any);

    const result = await service.importManifest(manifest([listing()]));

    expect(result).toMatchObject({ applied: true, added: ['pine'] });
    const [app] = await store.marketplaceAppModel.query().select();
    expect(app).toMatchObject({
      slug: 'pine',
      source: AppSource.Local,
      status: AppStatus.Published,
      installUrl: 'https://pine.example.com/key',
      scopesRequested: ['accounts:read'],
    });
    expect(app.publishedAt).toBeInstanceOf(Date);
  });

  it('leaves apps the manifest leaves out, and the app list state, alone', async () => {
    const store = fakeStore([
      {
        id: 1,
        slug: 'timesheets',
        source: AppSource.Local,
        status: 'published',
      },
    ]);
    const { service } = build(store, {} as any);

    const result = await service.importManifest(manifest([listing()]));

    expect(result.unlisted).toEqual([]);
    expect(store.stateRows).toEqual([]);
    const apps = await store.marketplaceAppModel.query().select();
    expect(apps.find((app) => app.slug === 'timesheets').status).toBe(
      'published',
    );
  });

  it('updates a local app it already has, narrowing grants that lost scopes', async () => {
    const store = fakeStore(
      [
        {
          id: 1,
          slug: 'pine',
          source: AppSource.Local,
          status: 'published',
          scopesRequested: ['accounts:read', 'invoices:read'],
          publishedAt: new Date('2026-01-01'),
        },
      ],
      [
        {
          id: 7,
          appId: 1,
          tenantId: 3,
          scopesGranted: ['accounts:read', 'invoices:read'],
        },
      ],
    );
    const { service, generateApiKey } = build(store, {} as any);

    const result = await service.importManifest(manifest([listing()]));

    expect(result).toMatchObject({
      updated: ['pine'],
      narrowedInstallations: 1,
    });
    expect(generateApiKey.narrowScopesByInstallation).toHaveBeenCalledWith(
      7,
      3,
      ['accounts:read'],
      expect.anything(),
    );
  });

  it('refuses a slug the app list manages, changing nothing', async () => {
    const store = fakeStore([
      {
        id: 1,
        slug: 'pine',
        source: AppSource.AppList,
        status: 'published',
      },
    ]);
    const { service } = build(store, {} as any);

    await expect(
      service.importManifest(manifest([listing({ name: 'Renamed' })])),
    ).rejects.toThrow('The app list manages pine');
    const [app] = await store.marketplaceAppModel.query().select();
    expect(app.name).toBeUndefined();
  });

  it('refuses a malformed manifest as a whole', async () => {
    const store = fakeStore([]);
    const { service } = build(store, {} as any);

    await expect(
      service.importManifest(manifest([listing(), { slug: 'Bad Slug' }])),
    ).rejects.toThrow('no valid slug');
    await expect(service.importManifest(Buffer.from('{'))).rejects.toThrow(
      'not valid JSON',
    );
    expect(await store.marketplaceAppModel.query().select()).toEqual([]);
  });
});
