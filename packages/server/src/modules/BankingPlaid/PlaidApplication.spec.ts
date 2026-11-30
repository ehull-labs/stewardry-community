import { PlaidApplication } from './PlaidApplication';
import { PlaidUpdateTransactions } from './command/PlaidUpdateTransactions';

const planLimits = (has: boolean) => ({
  hasFeature: jest.fn(async () => has),
  assertFeature: jest.fn(async () => {
    if (!has) throw new Error('FEATURE_NOT_IN_PLAN');
  }),
});

describe('Plaid syncing and the bank feeds feature', () => {
  const webhooksWith = (has: boolean) => {
    const plaidWebhooks = { webhooks: jest.fn(async () => undefined) };
    const app = new PlaidApplication(
      {} as any,
      {} as any,
      plaidWebhooks as any,
      {} as any,
      planLimits(has) as any,
      {} as any,
      {} as any,
      {} as any,
    );
    return { app, plaidWebhooks };
  };

  it('handles a webhook while the plan has bank feeds', async () => {
    const { app, plaidWebhooks } = webhooksWith(true);
    await app.webhooks('item-1', 'TRANSACTIONS', 'SYNC_UPDATES_AVAILABLE');
    expect(plaidWebhooks.webhooks).toHaveBeenCalled();
  });

  it('acknowledges and ignores a webhook once it does not', async () => {
    const { app, plaidWebhooks } = webhooksWith(false);
    await expect(
      app.webhooks('item-1', 'TRANSACTIONS', 'SYNC_UPDATES_AVAILABLE'),
    ).resolves.toBeUndefined();
    expect(plaidWebhooks.webhooks).not.toHaveBeenCalled();
  });

  it('refuses to sync transactions without bank feeds', async () => {
    const uow = { withTransaction: jest.fn() };
    const service = new PlaidUpdateTransactions(
      {} as any,
      uow as any,
      {} as any,
      {} as any,
      planLimits(false) as any,
    );
    await expect(service.updateTransactions('item-1')).rejects.toThrow(
      'FEATURE_NOT_IN_PLAN',
    );
    expect(uow.withTransaction).not.toHaveBeenCalled();
  });
});
