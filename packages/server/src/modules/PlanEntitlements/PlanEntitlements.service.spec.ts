import { ForbiddenException } from '@nestjs/common';
import { Plan } from '@/modules/Subscription/models/Plan';
import {
  PlanEntitlementsService,
  PlanFeature,
} from './PlanEntitlements.service';

const plan = (slug: string, features: string[] | null) =>
  Object.assign(new Plan(), { slug, features });

/** A subscription as `findOne(...).withGraphFetched('plan')` returns it. */
const subscription = (p: Plan, active = true) => ({
  active: () => active,
  plan: p,
});

const DEFAULT_LIMITS = { members: 1, invoices_per_month: 0 };

const make = (
  enforced: boolean,
  found: unknown,
  record?: unknown,
  bus?: unknown,
) => {
  const findOne = jest.fn(() => ({
    withGraphFetched: async () => found,
  }));
  const model = { query: () => ({ findOne }) } as any;
  const findRecord = jest.fn(async () => record);
  const recordModel = { query: () => ({ findOne: findRecord }) } as any;
  const config = {
    get: (key: string) =>
      ({
        'planEntitlements.enforced': enforced,
        'planEntitlements.defaultLimits': DEFAULT_LIMITS,
      })[key],
  } as any;
  return {
    service: new PlanEntitlementsService(
      config,
      model,
      recordModel,
      bus as any,
    ),
    findOne,
    findRecord,
  };
};

/** A plan record as the billing service stores it. */
const record = (
  features: string[],
  limits: Record<string, number> = {},
  uncountedRoles: Array<number | string> = [],
) => ({ tenantId: 7, planCode: 'any', features, limits, uncountedRoles });

describe('PlanEntitlementsService', () => {
  it('gives everyone everything while enforcement is off', async () => {
    const { service, findOne } = make(false, undefined);
    await expect(service.tenantHas(1, PlanFeature.Desktop)).resolves.toBe(true);
    await expect(
      service.assertClientAllowed(1, 'desktop'),
    ).resolves.toBeUndefined();
    expect(findOne).not.toHaveBeenCalled();
  });

  it('includes the desktop on a plan that lists it', async () => {
    const { service, findOne } = make(
      true,
      subscription(plan('plus', ['desktop'])),
    );
    await expect(service.tenantHas(7, PlanFeature.Desktop)).resolves.toBe(true);
    expect(findOne).toHaveBeenCalledWith({ tenantId: 7, slug: 'main' });
  });

  it('refuses the desktop on Free, on no plan, and on an ended plan', async () => {
    for (const found of [
      subscription(plan('free', null)),
      undefined,
      subscription(plan('plus', ['desktop']), false),
    ]) {
      const { service } = make(true, found);
      await expect(service.tenantHas(7, PlanFeature.Desktop)).resolves.toBe(
        false,
      );
      const refused = service.assertClientAllowed(7, 'desktop');
      await expect(refused).rejects.toBeInstanceOf(ForbiddenException);
      await expect(refused).rejects.toMatchObject({
        response: { error: 'DESKTOP_NOT_IN_PLAN' },
      });
    }
  });

  it('never refuses a key that belongs to no client', async () => {
    const { service, findOne } = make(true, undefined);
    await expect(service.assertClientAllowed(7, null)).resolves.toBeUndefined();
    await expect(
      service.assertClientAllowed(7, undefined),
    ).resolves.toBeUndefined();
    expect(findOne).not.toHaveBeenCalled();
  });

  it('remembers a plan for a minute, until told to forget it', async () => {
    const { service, findOne } = make(
      true,
      subscription(plan('plus', ['desktop'])),
    );
    await service.tenantHas(7, PlanFeature.Desktop);
    await service.tenantHas(7, PlanFeature.Desktop);
    expect(findOne).toHaveBeenCalledTimes(1);
    service.forget(7);
    await service.tenantHas(7, PlanFeature.Desktop);
    expect(findOne).toHaveBeenCalledTimes(2);
  });

  describe('with a plan record from the billing service', () => {
    it('reads features from the record rather than the subscription', async () => {
      const { service } = make(
        true,
        subscription(plan('plus', ['desktop'])),
        record([]),
      );
      await expect(service.tenantHas(7, PlanFeature.Desktop)).resolves.toBe(
        false,
      );
    });

    it('includes a feature the record lists, with no subscription at all', async () => {
      const { service, findOne } = make(true, undefined, record(['desktop']));
      await expect(service.tenantHas(7, PlanFeature.Desktop)).resolves.toBe(
        true,
      );
      expect(findOne).not.toHaveBeenCalled();
    });

    it('falls back to the subscription when there is no record', async () => {
      const { service, findRecord } = make(
        true,
        subscription(plan('plus', ['desktop'])),
        undefined,
      );
      await expect(service.tenantHas(7, PlanFeature.Desktop)).resolves.toBe(
        true,
      );
      expect(findRecord).toHaveBeenCalledWith({ tenantId: 7 });
    });

    it('answers a named limit, and null for one the record leaves out', async () => {
      const { service } = make(
        true,
        undefined,
        record([], { invoices_per_month: 20 }),
      );
      await expect(service.limit(7, 'invoices_per_month')).resolves.toBe(20);
      await expect(service.limit(7, 'bank_accounts')).resolves.toBeNull();
    });

    it('holds an organisation with no record to the default limits', async () => {
      const { service } = make(true, subscription(plan('plus', ['desktop'])));
      await expect(service.limit(7, 'invoices_per_month')).resolves.toBe(0);
      await expect(service.limit(7, 'members')).resolves.toBe(1);
      await expect(service.limit(7, 'bank_accounts')).resolves.toBeNull();
    });

    it('gives an organisation with no record and no plan no features', async () => {
      const { service } = make(true, undefined);
      await expect(service.entitlements(7)).resolves.toMatchObject({
        source: 'none',
        features: [],
        limits: DEFAULT_LIMITS,
      });
    });

    it('tells the other processes to forget, and forgets when they say so', async () => {
      const handlers: Record<string, (message: string) => void> = {};
      const bus = {
        on: (topic: string, handler: (message: string) => void) => {
          handlers[topic] = handler;
        },
        publish: jest.fn(),
      };
      const { service, findRecord } = make(true, undefined, record([]), bus);
      await service.tenantHas(7, PlanFeature.Desktop);

      service.forget(7);
      expect(bus.publish).toHaveBeenCalledWith('plan-entitlements', '7');

      await service.tenantHas(7, PlanFeature.Desktop);
      handlers['plan-entitlements']('7');
      await service.tenantHas(7, PlanFeature.Desktop);
      expect(findRecord).toHaveBeenCalledTimes(3);
    });

    it('forgets a cached record when told to', async () => {
      const { service, findRecord } = make(true, undefined, record([]));
      await service.tenantHas(7, PlanFeature.Desktop);
      await service.limit(7, 'members');
      expect(findRecord).toHaveBeenCalledTimes(1);
      service.forget(7);
      await service.tenantHas(7, PlanFeature.Desktop);
      expect(findRecord).toHaveBeenCalledTimes(2);
    });
  });
});

describe('PlanEntitlementsService.assertApiAllowed', () => {
  it('refuses a plain key on a plan without api', async () => {
    const { service } = make(true, subscription(plan('free', ['desktop'])));
    const refused = service.assertApiAllowed(7, {
      client: null,
      appInstallationId: null,
    });
    await expect(refused).rejects.toMatchObject({
      errorType: 'FEATURE_NOT_IN_PLAN',
      payload: { feature: 'api' },
      httpStatus: 403,
    });
  });

  it('allows a plain key on a plan with api', async () => {
    const { service } = make(true, subscription(plan('plus', ['api'])));
    await expect(service.assertApiAllowed(7, {})).resolves.toBeUndefined();
  });

  it('never refuses an app key or a desktop key, and never looks', async () => {
    const { service, findOne } = make(true, undefined);
    await expect(
      service.assertApiAllowed(7, { appInstallationId: 11 }),
    ).resolves.toBeUndefined();
    await expect(
      service.assertApiAllowed(7, { client: 'desktop' }),
    ).resolves.toBeUndefined();
    expect(findOne).not.toHaveBeenCalled();
  });

  it('refuses nothing while enforcement is off', async () => {
    const { service, findOne } = make(false, undefined);
    await expect(service.assertApiAllowed(7, {})).resolves.toBeUndefined();
    expect(findOne).not.toHaveBeenCalled();
  });

  it('allows a plain key again once the organisation regains api', async () => {
    const { service, findRecord } = make(true, undefined, record([]));
    await expect(service.assertApiAllowed(7, {})).rejects.toMatchObject({
      errorType: 'FEATURE_NOT_IN_PLAN',
    });
    findRecord.mockResolvedValue(record(['api']) as any);
    service.forget(7);
    await expect(service.assertApiAllowed(7, {})).resolves.toBeUndefined();
  });
});
