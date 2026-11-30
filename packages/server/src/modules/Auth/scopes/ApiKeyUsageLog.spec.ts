import { ApiKeyUsageLogService } from './ApiKeyUsageLog.service';

/**
 * Builds a Redis double recording the pipeline it was handed.
 * @param {object} options - `lrange` result, and whether `exec` rejects.
 * @returns {any} The redis double plus the recorded calls.
 */
function redisDouble({
  lrangeResult = [] as string[],
  failing = false,
}: { lrangeResult?: string[]; failing?: boolean } = {}) {
  const calls: { pushed: string[]; trimmed: number[][]; expired: number[] } = {
    pushed: [],
    trimmed: [],
    expired: [],
  };
  const multi: any = {
    lpush: (_key: string, value: string) => {
      calls.pushed.push(value);
      return multi;
    },
    ltrim: (_key: string, start: number, stop: number) => {
      calls.trimmed.push([start, stop]);
      return multi;
    },
    expire: (_key: string, ttl: number) => {
      calls.expired.push(ttl);
      return multi;
    },
    exec: () =>
      failing ? Promise.reject(new Error('redis down')) : Promise.resolve([]),
  };
  const redis = {
    multi: () => multi,
    lrange: () =>
      failing
        ? Promise.reject(new Error('redis down'))
        : Promise.resolve(lrangeResult),
  };
  return { redis, calls };
}

/**
 * Builds the service against a redis double.
 * @param {any} redis - The redis double.
 * @returns {ApiKeyUsageLogService}
 */
function serviceFor(redis: any): ApiKeyUsageLogService {
  return new ApiKeyUsageLogService({ getOrThrow: () => redis } as any);
}

const ENTRY = {
  at: '2026-09-22T10:00:00.000Z',
  method: 'GET',
  route: '/api/sale-invoices',
  status: 200,
  scope: 'invoices:read',
};

describe('ApiKeyUsageLogService', () => {
  it('caps the log so one chatty key cannot grow without bound', async () => {
    const { redis, calls } = redisDouble();
    serviceFor(redis).record(7, ENTRY);

    expect(calls.pushed).toEqual([JSON.stringify(ENTRY)]);
    expect(calls.trimmed).toEqual([[0, 49]]);
    expect(calls.expired).toEqual([30 * 24 * 60 * 60]);
  });

  it('never throws out of record, so a redis outage cannot fail a request', async () => {
    const { redis } = redisDouble({ failing: true });

    expect(() => serviceFor(redis).record(7, ENTRY)).not.toThrow();
    // Let the rejected promise settle so the catch runs rather than surfacing
    // as an unhandled rejection.
    await new Promise((resolve) => setImmediate(resolve));
  });

  it('reads the log back newest first', async () => {
    const { redis } = redisDouble({ lrangeResult: [JSON.stringify(ENTRY)] });

    await expect(serviceFor(redis).recent(7)).resolves.toEqual([ENTRY]);
  });

  it('skips entries it cannot parse rather than failing the whole read', async () => {
    const { redis } = redisDouble({
      lrangeResult: ['not json at all', JSON.stringify(ENTRY)],
    });

    await expect(serviceFor(redis).recent(7)).resolves.toEqual([ENTRY]);
  });

  it('returns an empty log rather than throwing when redis is unreachable', async () => {
    const { redis } = redisDouble({ failing: true });

    await expect(serviceFor(redis).recent(7)).resolves.toEqual([]);
  });
});
