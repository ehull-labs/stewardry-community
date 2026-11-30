import { ConfigService } from '@nestjs/config';
import { ConnectStripeAccountService } from './ConnectStripeAccount.service';
import { RefreshStripeAccountService } from './RefreshStripeAccount.service';
import { events } from '@/common/events/events';

jest.mock('./models/PaymentIntegration.model', () => ({
  PaymentIntegration: class PaymentIntegration {},
}));
jest.mock('./StripePaymentService', () => ({
  StripePaymentService: class StripePaymentService {},
}));

const config = new ConfigService({
  app: { baseUrl: 'https://app.stewardry.co.uk/' },
});

const integrationModel = (existing: any) => {
  const insertAndFetch = jest.fn(async (row) => ({ id: 5, ...row }));
  const patch = jest.fn().mockResolvedValue(1);
  const findOneQuery = {
    orderBy: jest.fn().mockReturnThis(),
    findOne: jest.fn().mockReturnThis(),
    throwIfNotFound: jest.fn(async () => {
      if (!existing) throw new Error('not found');
      return existing;
    }),
    then: (resolve, reject) => Promise.resolve(existing).then(resolve, reject),
  };
  const model = () => ({
    query: () => ({
      ...findOneQuery,
      insertAndFetch,
      findById: () => ({ patch }),
    }),
  });
  return { model, insertAndFetch, patch };
};

describe('ConnectStripeAccountService', () => {
  const stripe = () => ({
    createAccount: jest.fn().mockResolvedValue({
      id: 'acct_new',
      charges_enabled: false,
      payouts_enabled: false,
    }),
    createAccountLink: jest
      .fn()
      .mockResolvedValue({ url: 'https://connect.stripe.com/setup/x' }),
  });

  it('creates a Standard account for the organisation once and links to onboarding', async () => {
    const stripeService = stripe();
    const { model, insertAndFetch } = integrationModel(undefined);
    const emitAsync = jest.fn();
    const service = new ConnectStripeAccountService(
      stripeService as any,
      config,
      { get: () => 'org_1' } as any,
      { emitAsync } as any,
      model as any,
    );

    const result = await service.connect();

    expect(stripeService.createAccount).toHaveBeenCalledWith('org_1');
    expect(insertAndFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        service: 'Stripe',
        accountId: 'acct_new',
        paymentEnabled: false,
        payoutEnabled: false,
      }),
    );
    expect(emitAsync).toHaveBeenCalledWith(
      events.stripeIntegration.onConnected,
      {
        paymentIntegrationId: 5,
      },
    );
    expect(stripeService.createAccountLink).toHaveBeenCalledWith(
      'acct_new',
      'https://app.stewardry.co.uk/preferences/payment-methods/stripe/return',
      'https://app.stewardry.co.uk/preferences/payment-methods/stripe/refresh',
    );
    expect(result).toEqual({ url: 'https://connect.stripe.com/setup/x' });
  });

  it('reuses the existing account when onboarding is resumed', async () => {
    const stripeService = stripe();
    const { model, insertAndFetch } = integrationModel({
      id: 5,
      accountId: 'acct_existing',
    });
    const service = new ConnectStripeAccountService(
      stripeService as any,
      config,
      { get: () => 'org_1' } as any,
      { emitAsync: jest.fn() } as any,
      model as any,
    );

    await service.connect();

    expect(stripeService.createAccount).not.toHaveBeenCalled();
    expect(insertAndFetch).not.toHaveBeenCalled();
    expect(stripeService.createAccountLink.mock.calls[0][0]).toBe(
      'acct_existing',
    );
  });
});

describe('RefreshStripeAccountService', () => {
  it('stores whether the connected account can take payments and pay out', async () => {
    const { model, patch } = integrationModel({ id: 5, accountId: 'acct_1' });
    const retrieveAccount = jest
      .fn()
      .mockResolvedValue({ charges_enabled: true, payouts_enabled: false });
    const service = new RefreshStripeAccountService(
      { retrieveAccount } as any,
      model as any,
    );

    const result = await service.refresh();

    expect(retrieveAccount).toHaveBeenCalledWith('acct_1');
    expect(patch).toHaveBeenCalledWith({
      paymentEnabled: true,
      payoutEnabled: false,
      active: true,
    });
    expect(result).toEqual({ paymentEnabled: true, payoutEnabled: false });
  });
});
