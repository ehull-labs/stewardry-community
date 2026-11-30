import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AuthApiKeyPrefix } from '../Auth.constants';
import { hashApiKey } from '../Auth.utils';
import { AuthApiKeyAuthorizeService } from './AuthApiKeyAuthorization.service';
import { PlanEntitlementsService } from '@/modules/PlanEntitlements/PlanEntitlements.service';
import { Plan } from '@/modules/Subscription/models/Plan';
import { CLS_APP_ENTITLEMENT_EXEMPT } from '../api-key/AppEntitlementExempt.decorator';

const KEY = `${AuthApiKeyPrefix}${'a'.repeat(96)}`;

/** The models and plan check `authorize` reads, as doubles. */
const make = (
  client: string | null,
  planFeatures: string[] | null,
  membership: { active: boolean } | undefined = { active: true },
  appInstallationId: number | null = null,
  installations: {
    assertAllowed: jest.Mock;
    assertActive?: jest.Mock;
  } = { assertAllowed: jest.fn(async () => undefined) },
  cls: Record<string, unknown> = {},
) => {
  const record = {
    id: 1,
    keyHash: hashApiKey(KEY),
    revoked: false,
    expiresAt: null,
    tenantId: 7,
    userId: 2,
    scopes: ['invoices:read'],
    client,
    appInstallationId,
  };
  const apiKeyModel = {
    query: () => ({
      where: () => ({ whereNotNull: async () => [record] }),
      findById: () => ({
        where: () => ({ patch: () => Promise.resolve(1) }),
      }),
    }),
  } as any;
  const tenantModel = {
    query: () => ({
      findById: async () => ({ id: 7, organizationId: 'org-7' }),
    }),
  } as any;
  const userModel = {
    query: () => ({ findById: async () => ({ id: 2 }) }),
  } as any;
  const userTenantModel = {
    query: () => ({ findOne: async () => membership }),
  } as any;
  const subscriptions = {
    query: () => ({
      findOne: () => ({
        withGraphFetched: async () => ({
          active: () => true,
          plan: Object.assign(new Plan(), { features: planFeatures }),
        }),
      }),
    }),
  } as any;
  const planEntitlements = new PlanEntitlementsService(
    { get: () => true } as any,
    subscriptions,
    { query: () => ({ findOne: async () => null }) } as any,
  );
  return new AuthApiKeyAuthorizeService(
    { set: jest.fn(), get: (key: string) => cls[key] } as any,
    apiKeyModel,
    tenantModel,
    userModel,
    userTenantModel,
    planEntitlements,
    installations as any,
  );
};

describe('AuthApiKeyAuthorizeService and the desktop plan check', () => {
  it("refuses a desktop key once the organisation's plan lacks the desktop", async () => {
    const refused = make('desktop', null).authorize(KEY);
    await expect(refused).rejects.toBeInstanceOf(ForbiddenException);
    await expect(refused).rejects.toMatchObject({
      response: { error: 'DESKTOP_NOT_IN_PLAN' },
    });
  });

  it('accepts a desktop key on a plan with the desktop', async () => {
    await expect(make('desktop', ['desktop']).authorize(KEY)).resolves.toEqual({
      id: 2,
    });
  });

  it('leaves a plain key to the api check rather than the desktop one', async () => {
    await expect(make(null, ['api']).authorize(KEY)).resolves.toEqual({
      id: 2,
    });
  });
});

describe('AuthApiKeyAuthorizeService and memberships', () => {
  it('accepts a key of an active member', async () => {
    await expect(make(null, ['api']).authorize(KEY)).resolves.toMatchObject({
      id: 2,
    });
  });

  it('refuses a key once its owner is deactivated in that organisation', async () => {
    await expect(
      make(null, ['api'], { active: false }).authorize(KEY),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refuses a key once its owner has left that organisation', async () => {
    await expect(
      make(null, ['api'], null).authorize(KEY),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('AuthApiKeyAuthorizeService and app installation keys', () => {
  it("checks the organisation may still use the installation's app", async () => {
    const installations = { assertAllowed: jest.fn(async () => undefined) };
    await expect(
      make(null, null, { active: true }, 11, installations).authorize(KEY),
    ).resolves.toEqual({ id: 2 });
    expect(installations.assertAllowed).toHaveBeenCalledWith('org-7', 7, 11);
  });

  it('refuses the key once the organisation may not use the app', async () => {
    const installations = {
      assertAllowed: jest.fn(async () => {
        throw new ForbiddenException('APP_NOT_ENTITLED');
      }),
    };
    await expect(
      make(null, null, { active: true }, 11, installations).authorize(KEY),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('asks nothing about a key that belongs to no installation', async () => {
    const installations = { assertAllowed: jest.fn(async () => undefined) };
    await make(null, ['api'], { active: true }, null, installations).authorize(
      KEY,
    );
    expect(installations.assertAllowed).not.toHaveBeenCalled();
  });
});

describe('AuthApiKeyAuthorizeService on a route an unpaid app may call', () => {
  const exempt = { [CLS_APP_ENTITLEMENT_EXEMPT]: true };

  it("lets the app in although the organisation's plan does not cover it", async () => {
    const installations = {
      assertAllowed: jest.fn(async () => {
        throw new ForbiddenException('APP_NOT_ENTITLED');
      }),
      assertActive: jest.fn(async () => undefined),
    };
    await expect(
      make(null, null, { active: true }, 11, installations, exempt).authorize(
        KEY,
      ),
    ).resolves.toEqual({ id: 2 });
    expect(installations.assertAllowed).not.toHaveBeenCalled();
    expect(installations.assertActive).toHaveBeenCalledWith(7, 11);
  });

  it('still refuses the key of an installation that is no longer active', async () => {
    const installations = {
      assertAllowed: jest.fn(async () => undefined),
      assertActive: jest.fn(async () => {
        throw new UnauthorizedException('no longer active');
      }),
    };
    await expect(
      make(null, null, { active: true }, 11, installations, exempt).authorize(
        KEY,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('checks the plan as usual everywhere else', async () => {
    const installations = {
      assertAllowed: jest.fn(async () => {
        throw new ForbiddenException('APP_NOT_ENTITLED');
      }),
      assertActive: jest.fn(async () => undefined),
    };
    await expect(
      make(null, null, { active: true }, 11, installations).authorize(KEY),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('AuthApiKeyAuthorizeService and the api plan feature', () => {
  it("refuses a plain key once the organisation's plan lacks api", async () => {
    const refused = make(null, ['desktop']).authorize(KEY);
    await expect(refused).rejects.toMatchObject({
      errorType: 'FEATURE_NOT_IN_PLAN',
      payload: { feature: 'api' },
    });
  });

  it('accepts the same plain key again once the plan has api', async () => {
    await expect(make(null, ['api']).authorize(KEY)).resolves.toEqual({
      id: 2,
    });
  });

  it('never refuses an app key or a desktop key for lacking api', async () => {
    await expect(
      make(null, null, { active: true }, 11).authorize(KEY),
    ).resolves.toEqual({ id: 2 });
    await expect(make('desktop', ['desktop']).authorize(KEY)).resolves.toEqual({
      id: 2,
    });
  });
});
