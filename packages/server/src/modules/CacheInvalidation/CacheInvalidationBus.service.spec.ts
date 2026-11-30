import {
  CACHE_INVALIDATION_CHANNEL,
  CacheInvalidationBus,
} from './CacheInvalidationBus.service';

/** Two processes sharing one fake Redis channel. */
const fakeRedis = () => {
  const listeners: Array<(channel: string, raw: string) => void> = [];
  const make = () => {
    const client: any = {
      publish: jest.fn(async (channel: string, raw: string) => {
        listeners.forEach((listener) => listener(channel, raw));
        return 1;
      }),
      duplicate: () => {
        const sub: any = {
          on: (event: string, fn: any) => {
            if (event === 'message') listeners.push(fn);
            return sub;
          },
          subscribe: jest.fn(async () => 1),
          quit: jest.fn(async () => 'OK'),
        };
        return sub;
      },
    };
    return { getOrThrow: () => client };
  };
  return make;
};

describe('CacheInvalidationBus', () => {
  it('tells the other processes, but not itself', async () => {
    const redis = fakeRedis();
    const one = new CacheInvalidationBus(redis() as any);
    const two = new CacheInvalidationBus(redis() as any);
    one.onModuleInit();
    two.onModuleInit();
    const heardByOne = jest.fn();
    const heardByTwo = jest.fn();
    one.on('plan', heardByOne);
    two.on('plan', heardByTwo);

    one.publish('plan', '7');
    await Promise.resolve();

    expect(heardByTwo).toHaveBeenCalledWith('7');
    expect(heardByOne).not.toHaveBeenCalled();
  });

  it('ignores other topics and garbage', async () => {
    const redis = fakeRedis();
    const one = new CacheInvalidationBus(redis() as any);
    const two = new CacheInvalidationBus(redis() as any);
    one.onModuleInit();
    two.onModuleInit();
    const heard = jest.fn();
    two.on('plan', heard);

    one.publish('other', '7');
    await (redis().getOrThrow() as any).publish(
      CACHE_INVALIDATION_CHANNEL,
      'not json',
    );

    expect(heard).not.toHaveBeenCalled();
  });

  it('does nothing without Redis', () => {
    const bus = new CacheInvalidationBus();
    bus.onModuleInit();
    expect(() => bus.publish('plan', '7')).not.toThrow();
  });
});
