import { HttpStatus } from '@nestjs/common';
import { ServiceError } from '@/modules/Items/ServiceError';
import { Entitlements, PlanFeature } from './PlanEntitlements.service';
import { PLAN_USAGE_COUNTERS } from './PlanUsage.service';
import { PlanLimitsService } from './PlanLimits.service';

const RECORD: Entitlements = {
  source: 'record',
  planCode: 'any',
  features: [],
  limits: {},
  uncountedRoles: [],
};

const build = ({
  enforced = true,
  entitlements = RECORD,
  counts = {},
  pending = 0,
  countedRoles = [1],
  memberRoleId = 1,
  baseCurrency = 'GBP',
  contactCurrencies = {},
}: {
  enforced?: boolean;
  entitlements?: Entitlements;
  counts?: Record<string, number>;
  pending?: number;
  countedRoles?: number[];
  memberRoleId?: number;
  baseCurrency?: string;
  contactCurrencies?: Record<number, string>;
} = {}) => {
  const usage = {
    count: jest.fn(async (name: string) => counts[name] ?? 0),
    countPendingMembers: jest.fn(async () => pending),
    roleCounts: jest.fn(async (roleId: number) =>
      countedRoles.includes(roleId),
    ),
    memberRoleId: jest.fn(async () => memberRoleId),
    contactCurrency: jest.fn(
      async (contactId: number) => contactCurrencies[contactId] ?? null,
    ),
  };
  const service = new PlanLimitsService(
    {
      enforced: () => enforced,
      entitlements: async () => entitlements,
      limit: async (_: number, name: string) =>
        entitlements.limits[name] ?? null,
    } as any,
    usage as any,
    {
      getTenant: async () => ({ id: 7 }),
      getTenantMetadata: async () => ({ baseCurrency }),
    } as any,
  );
  return { service, usage };
};

const refusal = async (attempt: Promise<unknown>) => {
  const error = await attempt.then(
    () => null,
    (e) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
  return { type: error.errorType, payload: error.payload };
};

/** A knex transaction double recording the lock it is asked for. */
const fakeTrx = (failure?: { code: string }) => {
  const calls: string[] = [];
  const trx: any = (table: string) => ({
    insert: ({ name }: { name: string }) => ({
      onConflict: () => ({
        ignore: async () => {
          if (failure) throw failure;
          calls.push(`insert-ignore:${table}:${name}`);
        },
      }),
    }),
    where: ({ name }: { name: string }) => ({
      forUpdate: () => ({
        first: async () => {
          calls.push(`for-update:${table}:${name}`);
          return { name };
        },
      }),
    }),
  });
  trx.calls = calls;
  return trx;
};

const withLimits = (limits: Record<string, number>): Entitlements => ({
  ...RECORD,
  limits,
});

describe('PlanLimitsService', () => {
  describe('assertCanCreate', () => {
    const name = PLAN_USAGE_COUNTERS.InvoicesPerMonth;

    it('allows the last one under the limit', async () => {
      const { service } = build({
        entitlements: withLimits({ [name]: 20 }),
        counts: { [name]: 19 },
      });
      await expect(service.assertCanCreate(name)).resolves.toBeUndefined();
    });

    it('refuses once the limit is reached, naming it', async () => {
      const { service } = build({
        entitlements: withLimits({ [name]: 20 }),
        counts: { [name]: 20 },
      });
      expect(await refusal(service.assertCanCreate(name))).toEqual({
        type: 'PLAN_LIMIT_REACHED',
        payload: { limit: name, max: 20, used: 20 },
      });
    });

    it('treats a limit of zero as nothing allowed', async () => {
      const { service } = build({ entitlements: withLimits({ [name]: 0 }) });
      expect(await refusal(service.assertCanCreate(name))).toEqual({
        type: 'PLAN_LIMIT_REACHED',
        payload: { limit: name, max: 0, used: 0 },
      });
    });

    it('treats a limit left out of the plan as unlimited', async () => {
      const { service, usage } = build({ counts: { [name]: 9999 } });
      await expect(service.assertCanCreate(name)).resolves.toBeUndefined();
      expect(usage.count).not.toHaveBeenCalled();
    });

    it('counts inside the caller transaction, so a batch sees its own rows', async () => {
      const trx = fakeTrx();
      const { service, usage } = build({
        entitlements: withLimits({ [name]: 20 }),
      });
      await service.assertCanCreate(name, trx as any);
      expect(usage.count).toHaveBeenCalledWith(name, expect.any(Date), trx);
    });

    it('locks the counter first, so two creates at once cannot both pass', async () => {
      const trx = fakeTrx();
      const { service, usage } = build({
        entitlements: withLimits({ [name]: 20 }),
      });
      usage.count.mockImplementation(async () => {
        trx.calls.push('count');
        return 0;
      });
      await service.assertCanCreate(name, trx as any);
      expect(trx.calls).toEqual([
        `insert-ignore:plan_limit_locks:${name}`,
        `for-update:plan_limit_locks:${name}`,
        'count',
      ]);
    });

    it('still counts on a database without the lock table', async () => {
      const trx = fakeTrx({ code: 'ER_NO_SUCH_TABLE' });
      const { service } = build({
        entitlements: withLimits({ [name]: 1 }),
        counts: { [name]: 1 },
      });
      expect(
        (await refusal(service.assertCanCreate(name, trx as any))).type,
      ).toBe('PLAN_LIMIT_REACHED');
    });

    it('never refuses with enforcement off', async () => {
      const { service, usage } = build({
        enforced: false,
        entitlements: withLimits({ [name]: 0 }),
      });
      await expect(service.assertCanCreate(name)).resolves.toBeUndefined();
      expect(usage.count).not.toHaveBeenCalled();
    });
  });

  describe('assertFeature', () => {
    it('refuses a feature the record leaves out, naming it', async () => {
      const { service } = build();
      expect(
        await refusal(service.assertFeature(PlanFeature.Branches)),
      ).toEqual({
        type: 'FEATURE_NOT_IN_PLAN',
        payload: { feature: 'branches' },
      });
    });

    it('allows a feature the record includes', async () => {
      const { service } = build({
        entitlements: { ...RECORD, features: ['branches'] },
      });
      await expect(
        service.assertFeature(PlanFeature.Branches),
      ).resolves.toBeUndefined();
    });

    it('never refuses with enforcement off', async () => {
      const { service } = build({ enforced: false });
      await expect(
        service.assertFeature(PlanFeature.Inventory),
      ).resolves.toBeUndefined();
    });

    it.each(['subscription', 'none'] as const)(
      'fences an organisation with no record too (source: %s)',
      async (source) => {
        const { service } = build({
          entitlements: { ...RECORD, source, features: ['desktop'] },
        });
        expect(
          (await refusal(service.assertFeature(PlanFeature.Warehouses))).type,
        ).toBe('FEATURE_NOT_IN_PLAN');
      },
    );

    it('answers hasFeature without throwing', async () => {
      const { service } = build({
        entitlements: { ...RECORD, features: ['bank_feeds'] },
      });
      await expect(service.hasFeature(PlanFeature.BankFeeds)).resolves.toBe(
        true,
      );
      await expect(service.hasFeature(PlanFeature.Branches)).resolves.toBe(
        false,
      );
      const off = build({ enforced: false });
      await expect(off.service.hasFeature(PlanFeature.Branches)).resolves.toBe(
        true,
      );
    });
  });

  describe('assertContactCurrencyAllowed', () => {
    it('refuses a document for a contact in another currency', async () => {
      const { service } = build({ contactCurrencies: { 5: 'USD', 6: 'GBP' } });
      expect(await refusal(service.assertContactCurrencyAllowed(5))).toEqual({
        type: 'FEATURE_NOT_IN_PLAN',
        payload: { feature: 'multi_currency' },
      });
      await expect(
        service.assertContactCurrencyAllowed(6),
      ).resolves.toBeUndefined();
      await expect(
        service.assertContactCurrencyAllowed(undefined),
      ).resolves.toBeUndefined();
    });
  });

  describe('assertNewDocumentTags', () => {
    it('refuses a branch without branches', async () => {
      const { service } = build();
      expect(
        await refusal(service.assertNewDocumentTags({ branchId: 1 })),
      ).toEqual({
        type: 'FEATURE_NOT_IN_PLAN',
        payload: { feature: 'branches' },
      });
    });

    it('refuses a warehouse on the document or an entry without warehouses', async () => {
      const { service } = build({
        entitlements: { ...RECORD, features: ['branches'] },
      });
      for (const dto of [
        { warehouseId: 2 },
        { entries: [{ warehouseId: null }, { warehouseId: 3 }] },
      ]) {
        expect(await refusal(service.assertNewDocumentTags(dto))).toEqual({
          type: 'FEATURE_NOT_IN_PLAN',
          payload: { feature: 'warehouses' },
        });
      }
    });

    it('allows an untagged document, and tags the plan includes', async () => {
      await expect(
        build().service.assertNewDocumentTags({
          branchId: null,
          entries: [{ warehouseId: null }],
        }),
      ).resolves.toBeUndefined();
      await expect(
        build({
          entitlements: { ...RECORD, features: ['branches', 'warehouses'] },
        }).service.assertNewDocumentTags({ branchId: 1, warehouseId: 2 }),
      ).resolves.toBeUndefined();
    });
  });

  describe('assertRoleEditable', () => {
    it('refuses editing a role whose members are not counted', async () => {
      const { service } = build({ countedRoles: [1] });
      expect((await refusal(service.assertRoleEditable(2))).type).toBe(
        'ROLE_NOT_EDITABLE_ON_PLAN',
      );
      await expect(service.assertRoleEditable(1)).resolves.toBeUndefined();
    });

    it('never refuses with enforcement off', async () => {
      const { service } = build({ enforced: false, countedRoles: [] });
      await expect(service.assertRoleEditable(2)).resolves.toBeUndefined();
    });
  });

  describe('assertCurrencyAllowed', () => {
    it('allows the base currency and no currency at all', async () => {
      const { service } = build();
      await expect(
        service.assertCurrencyAllowed('GBP'),
      ).resolves.toBeUndefined();
      await expect(
        service.assertCurrencyAllowed(undefined),
      ).resolves.toBeUndefined();
    });

    it('refuses another currency when multi-currency is left out', async () => {
      const { service } = build();
      expect(await refusal(service.assertCurrencyAllowed('USD'))).toEqual({
        type: 'FEATURE_NOT_IN_PLAN',
        payload: { feature: 'multi_currency' },
      });
    });

    it('allows another currency when multi-currency is included', async () => {
      const { service } = build({
        entitlements: { ...RECORD, features: ['multi_currency'] },
      });
      await expect(
        service.assertCurrencyAllowed('USD'),
      ).resolves.toBeUndefined();
    });
  });

  describe('members', () => {
    const members = PLAN_USAGE_COUNTERS.Members;

    it('counts pending invites towards the limit', async () => {
      const { service } = build({
        entitlements: withLimits({ [members]: 3 }),
        counts: { [members]: 2 },
        pending: 1,
      });
      expect(await refusal(service.assertCanAddMember(1))).toEqual({
        type: 'PLAN_LIMIT_REACHED',
        payload: { limit: members, max: 3, used: 3 },
      });
    });

    it('lets in a member whose role does not count, whatever the limit', async () => {
      const { service } = build({
        entitlements: withLimits({ [members]: 1 }),
        counts: { [members]: 5 },
        countedRoles: [],
      });
      await expect(service.assertCanAddMember(2)).resolves.toBeUndefined();
    });

    it('checks a role change only from an uncounted role to a counted one', async () => {
      const { service } = build({
        entitlements: withLimits({ [members]: 1 }),
        counts: { [members]: 1 },
        countedRoles: [1, 3],
      });
      await expect(service.assertCanChangeRole(1, 3)).resolves.toBeUndefined();
      await expect(service.assertCanChangeRole(2, 2)).resolves.toBeUndefined();
      expect((await refusal(service.assertCanChangeRole(2, 3))).type).toBe(
        'PLAN_LIMIT_REACHED',
      );
    });

    it('refuses accepting an invite only when joined members fill the limit', async () => {
      const full = build({
        entitlements: withLimits({ [members]: 1 }),
        counts: { [members]: 1 },
        pending: 4,
      });
      expect((await refusal(full.service.assertCanAcceptInvite(9))).type).toBe(
        'PLAN_LIMIT_REACHED',
      );
      const room = build({
        entitlements: withLimits({ [members]: 2 }),
        counts: { [members]: 1 },
        pending: 4,
      });
      await expect(
        room.service.assertCanAcceptInvite(9),
      ).resolves.toBeUndefined();
    });

    it('never refuses with enforcement off', async () => {
      const { service } = build({
        enforced: false,
        entitlements: withLimits({ [members]: 0 }),
      });
      await expect(service.assertCanAddMember(1)).resolves.toBeUndefined();
      await expect(service.assertCanAcceptInvite(9)).resolves.toBeUndefined();
      await expect(service.assertCanChangeRole(2, 1)).resolves.toBeUndefined();
    });
  });
});
