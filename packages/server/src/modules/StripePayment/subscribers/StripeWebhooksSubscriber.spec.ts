import { BadRequestException } from '@nestjs/common';
import { StripeWebhooksSubscriber } from './StripeWebhooksSubscriber';

jest.mock('../models/PaymentIntegration.model', () => ({
  PaymentIntegration: class PaymentIntegration {},
}));
jest.mock('@/modules/System/models/TenantModel', () => ({
  TenantModel: class TenantModel {},
}));
jest.mock('@/modules/System/models/UserTenant.model', () => ({
  UserTenant: class UserTenant {},
}));

describe('Stripe checkout webhooks', () => {
  function setup({
    integration = {
      id: 9,
      service: 'Stripe',
      accountId: 'acct_merchant',
    } as any,
    memberships = [
      { userId: 11, role: 'owner', user: { id: 11, active: true } },
    ] as any[],
  } = {}) {
    const createPaymentReceived = jest.fn().mockResolvedValue(undefined);
    const set = jest.fn();
    const tenantQuery = {
      findOne: jest.fn().mockReturnThis(),
      throwIfNotFound: jest
        .fn()
        .mockResolvedValue({ id: 3, organizationId: 8 }),
    };
    const membershipQuery = {
      where: jest.fn().mockReturnThis(),
      withGraphFetched: jest.fn().mockReturnThis(),
      orderByRaw: jest.fn().mockResolvedValue(memberships),
    };
    const integrationQuery = {
      findOne: jest.fn().mockResolvedValue(integration),
    };
    const subscriber = new StripeWebhooksSubscriber(
      { createPaymentReceived } as any,
      { set } as any,
      { query: () => membershipQuery } as any,
      (() => ({ query: () => integrationQuery })) as any,
      { query: () => tenantQuery } as any,
    );

    return {
      subscriber,
      createPaymentReceived,
      set,
      tenantQuery,
      membershipQuery,
      integrationQuery,
    };
  }

  it('uses Stripe currency exponents instead of always dividing by 100', async () => {
    const { subscriber, createPaymentReceived } = setup();

    await subscriber.handleCheckoutSessionCompleted({
      event: {
        account: 'acct_merchant',
        data: {
          object: {
            payment_status: 'paid',
            amount_total: 750,
            currency: 'jpy',
            payment_intent: 'pi_jpy_1',
            metadata: {
              tenantId: '3',
              saleInvoiceId: '42',
              amountMinor: '750',
              currency: 'JPY',
            },
          },
        },
      },
    });

    expect(createPaymentReceived).toHaveBeenCalledWith(
      42,
      750,
      'JPY',
      'pi_jpy_1',
    );
  });

  it('continues to reconcile already-open legacy sessions safely', async () => {
    const { subscriber, createPaymentReceived } = setup();

    await subscriber.handleCheckoutSessionCompleted({
      event: {
        account: 'acct_merchant',
        data: {
          object: {
            payment_status: 'paid',
            id: 'cs_legacy_1',
            amount_total: 12500,
            currency: 'gbp',
            metadata: { tenantId: '3', saleInvoiceId: '42' },
          },
        },
      },
    });

    expect(createPaymentReceived).toHaveBeenCalledWith(
      42,
      125,
      'GBP',
      'cs_legacy_1',
    );
  });

  it('rejects a checkout whose signed amount and metadata disagree', async () => {
    const { subscriber, createPaymentReceived } = setup();

    await expect(
      subscriber.handleCheckoutSessionCompleted({
        event: {
          account: 'acct_merchant',
          data: {
            object: {
              payment_status: 'paid',
              amount_total: 12500,
              currency: 'gbp',
              payment_intent: 'pi_bad_1',
              metadata: {
                tenantId: '3',
                saleInvoiceId: '42',
                amountMinor: '12000',
                currency: 'GBP',
              },
            },
          },
        },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createPaymentReceived).not.toHaveBeenCalled();
  });

  const paidEvent = (overrides: Record<string, any> = {}) => ({
    event: {
      account: 'acct_merchant',
      data: {
        object: {
          payment_status: 'paid',
          amount_total: 12500,
          currency: 'gbp',
          payment_intent: 'pi_1',
          metadata: {
            tenantId: '3',
            saleInvoiceId: '42',
            amountMinor: '12500',
            currency: 'GBP',
          },
        },
      },
      ...overrides,
    },
  });

  it('refuses a checkout from a Stripe account not connected to the organisation', async () => {
    const { subscriber, createPaymentReceived, integrationQuery } = setup({
      integration: null,
    });

    await expect(
      subscriber.handleCheckoutSessionCompleted(
        paidEvent({ account: 'acct_someone_else' }) as any,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(integrationQuery.findOne).toHaveBeenCalledWith({
      service: 'Stripe',
      accountId: 'acct_someone_else',
    });
    expect(createPaymentReceived).not.toHaveBeenCalled();
  });

  it('refuses a checkout event with no connected account', async () => {
    const { subscriber, createPaymentReceived } = setup();

    await expect(
      subscriber.handleCheckoutSessionCompleted(
        paidEvent({ account: undefined }) as any,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(createPaymentReceived).not.toHaveBeenCalled();
  });

  it('books nothing for a session that is not paid yet', async () => {
    const { subscriber, createPaymentReceived } = setup();
    const event = paidEvent() as any;
    event.event.data.object.payment_status = 'unpaid';

    await subscriber.handleCheckoutSessionCompleted(event);

    expect(createPaymentReceived).not.toHaveBeenCalled();
  });

  it('records the payment as an active member of any workspace, owner first', async () => {
    const { subscriber, set, membershipQuery } = setup({
      memberships: [
        { userId: 20, role: 'owner', user: { id: 20, active: false } },
        { userId: 21, role: 'member', user: { id: 21, active: true } },
      ],
    });

    await subscriber.handleCheckoutSessionCompleted(paidEvent() as any);

    expect(membershipQuery.where).toHaveBeenCalledWith({
      tenantId: 3,
      active: true,
    });
    expect(set).toHaveBeenCalledWith('userId', 21);
  });

  it('fails, so Stripe retries, when no member can record the payment', async () => {
    const { subscriber, createPaymentReceived } = setup({ memberships: [] });

    await expect(
      subscriber.handleCheckoutSessionCompleted(paidEvent() as any),
    ).rejects.toThrow(BadRequestException);
    expect(createPaymentReceived).not.toHaveBeenCalled();
  });

  it('lets a failure reach the webhook through the event emitter, so Stripe retries', async () => {
    const { Test } = await import('@nestjs/testing');
    const { EventEmitter2, EventEmitterModule } = await import(
      '@nestjs/event-emitter'
    );
    const { events } = await import('@/common/events/events');
    const { subscriber } = setup({ integration: null });

    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [{ provide: StripeWebhooksSubscriber, useValue: subscriber }],
    }).compile();
    await moduleRef.init();

    await expect(
      moduleRef
        .get(EventEmitter2)
        .emitAsync(
          events.stripeWebhooks.onCheckoutSessionCompleted,
          paidEvent(),
        ),
    ).rejects.toThrow(BadRequestException);
    await moduleRef.close();
  });

  describe('account.updated', () => {
    const accountEvent = (metadata: Record<string, string> = {}) => ({
      event: {
        account: 'acct_merchant',
        data: {
          object: {
            id: 'acct_merchant',
            charges_enabled: true,
            payouts_enabled: true,
            metadata,
          },
        },
      },
    });

    it('refreshes the integration of the organisation named in the account metadata', async () => {
      const patch = jest.fn().mockResolvedValue(1);
      const where = jest.fn(() => ({ patch }));
      const tenantQuery = {
        findOne: jest.fn().mockReturnThis(),
        throwIfNotFound: jest
          .fn()
          .mockResolvedValue({ id: 3, organizationId: 'org_1' }),
      };
      const set = jest.fn();
      const subscriber = new StripeWebhooksSubscriber(
        {} as any,
        { set } as any,
        {} as any,
        (() => ({ query: () => ({ where }) })) as any,
        { query: () => tenantQuery } as any,
      );

      await subscriber.handleAccountUpdated(
        accountEvent({ organizationId: 'org_1' }) as any,
      );

      expect(tenantQuery.findOne).toHaveBeenCalledWith({
        organizationId: 'org_1',
      });
      expect(set).toHaveBeenCalledWith('organizationId', 'org_1');
      expect(where).toHaveBeenCalledWith({
        service: 'Stripe',
        accountId: 'acct_merchant',
      });
      expect(patch).toHaveBeenCalledWith({
        paymentEnabled: true,
        payoutEnabled: true,
        active: true,
      });
    });

    it('ignores an account with no organisation in its metadata', async () => {
      const findOne = jest.fn();
      const subscriber = new StripeWebhooksSubscriber(
        {} as any,
        { set: jest.fn() } as any,
        {} as any,
        (() => ({ query: () => ({}) })) as any,
        { query: () => ({ findOne }) } as any,
      );

      await subscriber.handleAccountUpdated(accountEvent() as any);

      expect(findOne).not.toHaveBeenCalled();
    });
  });
});
