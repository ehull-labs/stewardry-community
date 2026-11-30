import {
  InventoryComputeCostService,
  earlierDate,
} from './InventoryComputeCost.service';

/**
 * A shared Redis and a shared queue, as every organisation on the server
 * sees them, and a service per organisation.
 */
const setup = () => {
  const redis = new Map<string, string>();
  const jobs = new Map<
    string,
    { id: string; data: Record<string, any>; state: string; removed: boolean }
  >();

  const redisClient = {
    get: jest.fn(async (key: string) => redis.get(key) ?? null),
    set: jest.fn(async (key: string, value: string) => {
      redis.set(key, value);
      return 'OK';
    }),
  };
  const queue = {
    add: jest.fn(async (_name: string, data: any, opts: { jobId: string }) => {
      const job = {
        id: opts.jobId,
        data,
        state: 'delayed',
        removed: false,
        getState: async () => job.state,
        remove: async () => {
          job.removed = true;
          jobs.delete(job.id);
        },
      };
      jobs.set(job.id, job);
      return job;
    }),
    getJob: jest.fn(async (id: string) => jobs.get(id)),
  };

  const serviceFor = (organizationId: string) =>
    new InventoryComputeCostService(
      {} as any,
      {} as any,
      {
        get: (key: string) => (key === 'organizationId' ? organizationId : 1),
      } as any,
      { getOrThrow: () => redisClient } as any,
      queue as any,
      (() => ({})) as any,
      (() => ({})) as any,
    );

  const waiting = () => [...jobs.values()].map((job) => job.data);
  return { serviceFor, waiting, redis };
};

describe('InventoryComputeCostService.scheduleComputeItemCost', () => {
  it('keeps both recomputes when two organisations change their item 1 together', async () => {
    const { serviceFor, waiting } = setup();

    await serviceFor('org-a').scheduleComputeItemCost(1, '2026-03-01');
    await serviceFor('org-b').scheduleComputeItemCost(1, '2026-04-01');

    expect(waiting()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ organizationId: 'org-a', itemId: 1 }),
        expect.objectContaining({ organizationId: 'org-b', itemId: 1 }),
      ]),
    );
    expect(waiting()).toHaveLength(2);
  });

  it('keys the debounce by organisation and item', async () => {
    const { serviceFor, redis } = setup();

    await serviceFor('org-a').scheduleComputeItemCost(1, '2026-03-01');

    expect([...redis.keys()]).toEqual([
      'inventory-cost-compute-debounce:org-a:1',
    ]);
  });

  it('replaces a waiting recompute for the same item, from the earlier date', async () => {
    const { serviceFor, waiting } = setup();
    const service = serviceFor('org-a');

    await service.scheduleComputeItemCost(1, '2026-01-15');
    await service.scheduleComputeItemCost(1, '2026-03-01');

    expect(waiting()).toEqual([
      expect.objectContaining({ itemId: 1, startingDate: '2026-01-15' }),
    ]);
  });

  it('starts from the new date when it is the earlier one', async () => {
    const { serviceFor, waiting } = setup();
    const service = serviceFor('org-a');

    await service.scheduleComputeItemCost(1, '2026-03-01');
    await service.scheduleComputeItemCost(1, '2026-01-15');

    expect(waiting()).toEqual([
      expect.objectContaining({ startingDate: '2026-01-15' }),
    ]);
  });
});

describe('earlierDate', () => {
  it('picks the earlier date and ignores a missing or invalid one', () => {
    const jan = new Date('2026-01-15T00:00:00Z');
    expect(earlierDate('2026-03-01', jan)).toBe(jan);
    expect(earlierDate(jan, '2026-03-01')).toBe(jan);
    expect(earlierDate(undefined, '2026-03-01')).toBe('2026-03-01');
    expect(earlierDate('not a date', '2026-03-01')).toBe('2026-03-01');
  });
});
