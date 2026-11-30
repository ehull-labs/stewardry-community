import { NotFoundException } from '@nestjs/common';
import { ApiScope } from '@/common/types/Scopes';
import { GenerateApiKey } from './GenerateApiKey.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Builds an Objection-shaped model double recording what it was asked to do.
 * @param {any} existing - The row `findOne` resolves with.
 * @returns {any} The model double plus the recorded calls.
 */
function modelDouble(existing: any) {
  const calls: { inserted: any[]; patched: any[] } = {
    inserted: [],
    patched: [],
  };

  const model: any = () => model;
  model.query = () => ({
    insert: (row: any) => {
      calls.inserted.push(row);
      return Promise.resolve({ id: 99, ...row });
    },
    modify: () => ({
      findOne: () => Promise.resolve(existing),
    }),
    findById: () => ({
      patch: (patch: any) => {
        calls.patched.push(patch);
        return Promise.resolve(1);
      },
    }),
  });
  model.calls = calls;
  return model;
}

const tenancyContext = {
  getTenant: () => Promise.resolve({ id: 1 }),
  getSystemUser: () => Promise.resolve({ id: 2 }),
} as any;

describe('GenerateApiKey.rotate', () => {
  it('carries the name and scopes of the key it replaces', async () => {
    const model = modelDouble({
      id: 5,
      name: 'App: Acme Timesheets',
      scopes: [ApiScope.ReportsRead, ApiScope.AccountsRead],
      appInstallationId: 3,
      expiresAt: null,
    });
    const service = new GenerateApiKey(tenancyContext, model);

    const result = await service.rotate(5, 7);

    expect(result.key).toMatch(/^bc_/);
    expect(model.calls.inserted[0]).toMatchObject({
      name: 'App: Acme Timesheets',
      scopes: [ApiScope.ReportsRead, ApiScope.AccountsRead],
      appInstallationId: 3,
    });
  });

  it('never stores the plaintext key of the successor', async () => {
    const model = modelDouble({ id: 5, scopes: null, expiresAt: null });
    const service = new GenerateApiKey(tenancyContext, model);

    const result = await service.rotate(5, 7);

    expect(model.calls.inserted[0].key).toBeNull();
    expect(model.calls.inserted[0].keyHash).toBeTruthy();
    expect(model.calls.inserted[0].keyHash).not.toContain(result.key);
  });

  it('puts the outgoing key on the grace countdown rather than killing it', async () => {
    const model = modelDouble({ id: 5, scopes: null, expiresAt: null });
    const service = new GenerateApiKey(tenancyContext, model);

    const before = Date.now();
    const result = await service.rotate(5, 7);

    // The countdown is the key's own expiry, which the authorization service
    // already enforces — no second mechanism to keep correct.
    expect(model.calls.patched).toHaveLength(1);
    const patchedTo = model.calls.patched[0].expiresAt.getTime();
    expect(patchedTo).toBeGreaterThanOrEqual(before + 7 * DAY_MS - 1000);
    expect(result.previousKeyExpiresAt.getTime()).toBe(patchedTo);
  });

  it('retires the outgoing key immediately when no grace is asked for', async () => {
    const model = modelDouble({ id: 5, scopes: null, expiresAt: null });
    const service = new GenerateApiKey(tenancyContext, model);

    const before = Date.now();
    await service.rotate(5, 0);

    expect(model.calls.patched[0].expiresAt.getTime()).toBeLessThanOrEqual(
      before + 1000,
    );
  });

  it('does not extend a key that already expires sooner than the window', async () => {
    const soon = new Date(Date.now() + 2 * DAY_MS);
    const model = modelDouble({ id: 5, scopes: null, expiresAt: soon });
    const service = new GenerateApiKey(tenancyContext, model);

    const result = await service.rotate(5, 7);

    // Rotating must not become a way to quietly lengthen a credential's life.
    expect(model.calls.patched).toHaveLength(0);
    expect(result.previousKeyExpiresAt.getTime()).toBe(soon.getTime());
  });

  it('refuses to rotate a key of another tenant, or one already revoked', async () => {
    const service = new GenerateApiKey(tenancyContext, modelDouble(undefined));

    await expect(service.rotate(5, 7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('GenerateApiKey and the desktop plan check', () => {
  it('asks whether the plan includes the client before minting its key', async () => {
    const model = modelDouble(null);
    const refuse = new Error('DESKTOP_NOT_IN_PLAN');
    const planEntitlements = {
      assertClientAllowed: jest.fn(async () => {
        throw refuse;
      }),
    } as any;
    const service = new GenerateApiKey(tenancyContext, model, planEntitlements);

    await expect(
      service.generate('Desktop app · mac', {
        scopes: [ApiScope.InvoicesRead],
        client: 'desktop',
      }),
    ).rejects.toBe(refuse);
    expect(planEntitlements.assertClientAllowed).toHaveBeenCalledWith(
      1,
      'desktop',
    );
    expect(model.calls.inserted).toHaveLength(0);
  });

  it('marks the key with its client, and a rotation keeps the mark', async () => {
    const planEntitlements = {
      assertClientAllowed: jest.fn(),
      assertApiAllowed: jest.fn(),
    } as any;
    const fresh = modelDouble(null);
    await new GenerateApiKey(tenancyContext, fresh, planEntitlements).generate(
      'Desktop app · mac',
      { scopes: [ApiScope.InvoicesRead], client: 'desktop' },
    );
    expect(fresh.calls.inserted[0].client).toBe('desktop');

    const rotated = modelDouble({
      id: 5,
      name: 'Desktop app · mac',
      scopes: [ApiScope.InvoicesRead],
      client: 'desktop',
      expiresAt: null,
    });
    await new GenerateApiKey(tenancyContext, rotated, planEntitlements).rotate(
      5,
      7,
    );
    expect(rotated.calls.inserted[0].client).toBe('desktop');
  });

  it('never asks about keys people make themselves', async () => {
    const planEntitlements = {
      assertClientAllowed: jest.fn(),
      assertApiAllowed: jest.fn(),
    } as any;
    const model = modelDouble(null);
    await new GenerateApiKey(tenancyContext, model, planEntitlements).generate(
      'My script',
      { scopes: [ApiScope.InvoicesRead] },
    );
    expect(planEntitlements.assertClientAllowed).not.toHaveBeenCalled();
    expect(model.calls.inserted[0].client).toBeNull();
  });
});

describe('GenerateApiKey and the api plan feature', () => {
  it('refuses a plain key before minting it when the plan lacks api', async () => {
    const refuse = new Error('FEATURE_NOT_IN_PLAN');
    const planEntitlements = {
      assertClientAllowed: jest.fn(),
      assertApiAllowed: jest.fn(async () => {
        throw refuse;
      }),
    } as any;
    const model = modelDouble(null);
    await expect(
      new GenerateApiKey(tenancyContext, model, planEntitlements).generate(
        'My script',
        { scopes: [ApiScope.InvoicesRead] },
      ),
    ).rejects.toBe(refuse);
    expect(planEntitlements.assertApiAllowed).toHaveBeenCalledWith(1, {
      scopes: [ApiScope.InvoicesRead],
    });
    expect(model.calls.inserted).toHaveLength(0);
  });

  it('asks the same check when rotating a plain key', async () => {
    const planEntitlements = {
      assertClientAllowed: jest.fn(),
      assertApiAllowed: jest.fn(),
    } as any;
    const rotated = modelDouble({
      id: 5,
      name: 'My script',
      scopes: [ApiScope.InvoicesRead],
      client: null,
      appInstallationId: null,
      expiresAt: null,
    });
    await new GenerateApiKey(tenancyContext, rotated, planEntitlements).rotate(
      5,
      7,
    );
    expect(planEntitlements.assertApiAllowed).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ client: null, appInstallationId: null }),
    );
  });
});
