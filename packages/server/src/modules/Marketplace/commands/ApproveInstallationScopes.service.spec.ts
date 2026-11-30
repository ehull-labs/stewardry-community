import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ApproveInstallationScopesService } from './ApproveInstallationScopes.service';

/** Just enough of the two models, recording what each query asked for. */
const build = (
  installation: Record<string, any> | undefined,
  app: Record<string, any> | undefined,
) => {
  const calls: {
    findOne?: unknown;
    installLocked?: boolean;
    appLocked?: boolean;
    appId?: unknown;
  } = {};
  const patched: Record<string, unknown>[] = [];
  const keyScopes: unknown[][] = [];

  const installationModel = {
    query: jest.fn(() => ({
      findOne: (where: unknown) => {
        calls.findOne = where;
        return {
          forUpdate: async () => {
            calls.installLocked = true;
            return installation;
          },
        };
      },
      findById: () => ({
        withGraphFetched: async () => ({ ...installation, ...patched.at(-1) }),
      }),
      patch: (fields: Record<string, unknown>) => ({
        where: async () => patched.push(fields),
      }),
    })),
    transaction: async (fn: (trx: unknown) => unknown) => fn({}),
  } as any;
  const appModel = {
    query: jest.fn(() => ({
      findById: (id: unknown) => {
        calls.appId = id;
        return {
          forUpdate: async () => {
            calls.appLocked = true;
            return app;
          },
        };
      },
    })),
  } as any;
  const generateApiKey = {
    setScopesByInstallation: jest.fn(async (...args: unknown[]) => {
      keyScopes.push(args);
      return 1;
    }),
  } as any;
  const service = new ApproveInstallationScopesService(
    {
      getTenant: async () => ({ id: 3 }),
      getSystemUser: async () => ({ id: 42 }),
    } as any,
    { transform: async (value: unknown) => value } as any,
    generateApiKey,
    installationModel,
    appModel,
  );
  return { service, calls, patched, keyScopes };
};

const active = (fields: Record<string, unknown> = {}) => ({
  id: 7,
  appId: 9,
  tenantId: 3,
  status: 'active',
  ...fields,
});

describe('ApproveInstallationScopesService', () => {
  it('grants what the listing added, under lock, in this organisation only', async () => {
    const { service, calls, patched, keyScopes } = build(
      active({
        scopesGranted: ['invoices:read'],
        scopesOffered: ['invoices:read'],
      }),
      {
        id: 9,
        status: 'published',
        scopesRequested: ['invoices:read', 'bills:read', 'made:up'],
      },
    );

    const result = await service.approve(7);

    expect(calls).toEqual({
      findOne: { id: 7, tenantId: 3 },
      installLocked: true,
      appId: 9,
      appLocked: true,
    });
    expect(patched).toEqual([
      {
        scopesGranted: ['invoices:read', 'bills:read'],
        scopesOffered: ['invoices:read', 'bills:read', 'made:up'],
      },
    ]);
    expect(keyScopes).toEqual([
      [7, 3, ['invoices:read', 'bills:read'], expect.anything()],
    ]);
    expect(result.scopesGranted).toEqual(['invoices:read', 'bills:read']);
  });

  it('leaves a scope declined at install declined', async () => {
    const { service, patched } = build(
      active({
        scopesGranted: ['invoices:read'],
        scopesOffered: ['invoices:read', 'bills:read'],
      }),
      {
        id: 9,
        status: 'published',
        scopesRequested: ['invoices:read', 'bills:read', 'items:read'],
      },
    );

    await service.approve(7);

    expect(patched[0].scopesGranted).toEqual(['invoices:read', 'items:read']);
  });

  it('changes nothing when nothing new was asked for', async () => {
    const { service, patched, keyScopes } = build(
      active({
        scopesGranted: ['invoices:read'],
        scopesOffered: ['invoices:read', 'bills:read'],
      }),
      {
        id: 9,
        status: 'published',
        scopesRequested: ['invoices:read', 'bills:read'],
      },
    );

    await service.approve(7);

    expect(patched).toEqual([]);
    expect(keyScopes).toEqual([]);
  });

  it('refuses an app that is no longer published', async () => {
    const { service, patched } = build(
      active({ scopesGranted: [], scopesOffered: [] }),
      { id: 9, status: 'unlisted', scopesRequested: ['bills:read'] },
    );

    await expect(service.approve(7)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(patched).toEqual([]);
  });

  it('refuses an installation that is not here or not active', async () => {
    await expect(
      build(undefined, undefined).service.approve(7),
    ).rejects.toBeInstanceOf(NotFoundException);

    const { service, patched } = build(active({ status: 'uninstalled' }), {
      id: 9,
      status: 'published',
      scopesRequested: ['bills:read'],
    });
    await expect(service.approve(7)).rejects.toBeInstanceOf(NotFoundException);
    expect(patched).toEqual([]);
  });
});
