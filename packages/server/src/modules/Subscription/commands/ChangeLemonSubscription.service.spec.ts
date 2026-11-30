import { updateSubscription } from '@lemonsqueezy/lemonsqueezy.js';
import { ChangeLemonSubscription } from './ChangeLemonSubscription.service';

jest.mock('@lemonsqueezy/lemonsqueezy.js', () => ({
  updateSubscription: jest.fn(async () => ({ error: null })),
}));
jest.mock('../utils', () => ({ configureLemonSqueezy: jest.fn() }));

const make = (found: unknown) => {
  const findOne = jest.fn(async () => found);
  const service = new ChangeLemonSubscription(
    { emitAsync: jest.fn() } as any,
    { getTenant: async () => ({ id: 7 }) } as any,
    { query: () => ({ findOne }) } as any,
  );
  return { service, findOne };
};

describe('ChangeLemonSubscription', () => {
  it("looks up the current organisation's own subscription", async () => {
    const { service, findOne } = make({ lemonSubscriptionId: 'ls-1' });

    await service.changeSubscriptionPlan(99);

    expect(findOne).toHaveBeenCalledWith({ tenantId: 7, slug: 'main' });
    expect(updateSubscription).toHaveBeenCalledWith('ls-1', {
      variantId: 99,
      invoiceImmediately: true,
    });
  });

  it('refuses when the organisation has no such subscription', async () => {
    const { service } = make(undefined);

    await expect(service.changeSubscriptionPlan(99)).rejects.toMatchObject({
      errorType: 'SUBSCRIPTION_ID_NOT_ASSOCIATED_TO_TENANT',
    });
  });
});
