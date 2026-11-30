import { ConfigService } from '@nestjs/config';
import { CreateInvoiceCheckoutSession } from './CreateInvoiceCheckoutSession';

jest.mock('../SaleInvoices/models/SaleInvoice', () => ({
  SaleInvoice: class SaleInvoice {},
}));
jest.mock('./PaymentLinkResolver.service', () => ({
  PaymentLinkResolver: class PaymentLinkResolver {},
}));
jest.mock('../StripePayment/StripePaymentService', () => ({
  StripePaymentService: class StripePaymentService {},
}));

describe('invoice checkout', () => {
  const paymentLink = { id: 7, tenantId: 3, resourceId: 42 };
  const invoice = {
    id: 42,
    invoiceNo: 'TEST-42',
    currencyCode: 'GBP',
    total: 125,
    dueAmount: 125,
    isDelivered: true,
    paymentMethods: [
      {
        enable: true,
        paymentIntegration: {
          service: 'Stripe',
          accountId: 'acct_test_merchant',
          paymentEnabled: true,
          id: 9,
        },
      },
    ],
  };

  function setup(baseUrl?: string, overrides: Record<string, any> = {}) {
    const create = jest.fn().mockResolvedValue({
      id: 'cs_test_invoice',
      url: 'https://checkout.stripe.com/test-session',
    });
    const expire = jest.fn().mockResolvedValue({});
    const linkQuery = {
      findOne: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      throwIfNotFound: jest.fn().mockResolvedValue(paymentLink),
    };
    const invoiceQuery = {
      findById: jest.fn().mockReturnThis(),
      withGraphFetched: jest.fn().mockReturnThis(),
      throwIfNotFound: jest
        .fn()
        .mockResolvedValue({ ...invoice, ...overrides }),
    };
    const config = new ConfigService({
      app: { baseUrl },
      stripePayment: { publishableKey: 'pk_test_fixture' },
    });
    const service = new CreateInvoiceCheckoutSession(
      { stripe: { checkout: { sessions: { create, expire } } } } as any,
      config,
      (() => ({ query: () => invoiceQuery })) as any,
      {
        resolveInvoiceLink: (id: string) =>
          linkQuery
            .findOne('linkId', id)
            .where('resourceType', 'SaleInvoice')
            .throwIfNotFound(),
      } as any,
    );
    return { service, create, expire, linkQuery, invoiceQuery };
  }

  it.each([
    [
      'https://billing.example.test',
      'https://billing.example.test/payment/public-link',
    ],
    [
      'https://billing.example.test/',
      'https://billing.example.test/payment/public-link',
    ],
    [
      'https://billing.example.test/accounts/',
      'https://billing.example.test/accounts/payment/public-link',
    ],
    ['http://localhost:4000', 'http://localhost:4000/payment/public-link'],
  ])(
    'returns success and cancellation to the invoice under %s',
    async (baseUrl, expected) => {
      const { service, create, linkQuery } = setup(baseUrl);

      await expect(
        service.createInvoiceCheckoutSession('public-link'),
      ).resolves.toEqual({
        sessionId: 'cs_test_invoice',
        publishableKey: 'pk_test_fixture',
        redirectTo: 'https://checkout.stripe.com/test-session',
      });
      expect(linkQuery.findOne).toHaveBeenCalledWith('linkId', 'public-link');
      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          success_url: expected,
          cancel_url: expected,
          mode: 'payment',
          payment_method_types: ['card'],
          line_items: [
            {
              price_data: {
                currency: 'GBP',
                product_data: { name: 'TEST-42' },
                unit_amount: 12500,
              },
              quantity: 1,
            },
          ],
          metadata: {
            saleInvoiceId: '42',
            resource: 'SaleInvoice',
            tenantId: '3',
            paymentLinkId: '7',
            amountMinor: '12500',
            currency: 'GBP',
          },
          payment_intent_data: {
            metadata: {
              saleInvoiceId: '42',
              resource: 'SaleInvoice',
              tenantId: '3',
              paymentLinkId: '7',
              amountMinor: '12500',
              currency: 'GBP',
            },
          },
        }),
        { stripeAccount: 'acct_test_merchant' },
      );
    },
  );

  it('keeps a public link identifier within a single path segment', async () => {
    const { service, create } = setup(
      'https://billing.example.test/?old=query#old',
    );
    await service.createInvoiceCheckoutSession(
      'public/link?next=https://other.test#fragment',
    );
    const request = create.mock.calls[0][0];
    expect(request.success_url).toBe(
      'https://billing.example.test/payment/public%2Flink%3Fnext%3Dhttps%3A%2F%2Fother.test%23fragment',
    );
    expect(request.cancel_url).toBe(request.success_url);
  });

  it.each([
    undefined,
    '',
    'not-a-url',
    'javascript:alert(1)',
    'https://user:password@example.test',
  ])('does not call Stripe with invalid app base URL %s', async (baseUrl) => {
    const { service, create } = setup(baseUrl);
    await expect(
      service.createInvoiceCheckoutSession('public-link'),
    ).rejects.toThrow();
    expect(create).not.toHaveBeenCalled();
  });

  it('does not start checkout for an unknown invoice link', async () => {
    const { service, create, linkQuery } = setup(
      'https://billing.example.test',
    );
    linkQuery.throwIfNotFound.mockRejectedValue(new Error('Not found'));
    await expect(
      service.createInvoiceCheckoutSession('missing-link'),
    ).rejects.toThrow('Not found');
    expect(create).not.toHaveBeenCalled();
  });

  it('propagates a Stripe failure without reporting checkout success', async () => {
    const { service, create } = setup('https://billing.example.test');
    create.mockRejectedValue(new Error('Stripe unavailable'));
    await expect(
      service.createInvoiceCheckoutSession('public-link'),
    ).rejects.toThrow('Stripe unavailable');
  });
  it.each([
    ['GBP', 75, 7500],
    ['GBP', 19.99, 1999],
    ['JPY', 750, 750],
    ['MGA', 750, 750],
    ['ISK', 750, 75000],
    ['KWD', 1.23, 1230],
  ])(
    'charges the outstanding %s balance of %s in minor units',
    async (currencyCode, dueAmount, expected) => {
      const { service, create } = setup('https://billing.example.test', {
        currencyCode,
        dueAmount,
      });
      await service.createInvoiceCheckoutSession('public-link');
      expect(create.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(
        expected,
      );
      expect(create.mock.calls[0][0].expires_at).toBeGreaterThan(
        Date.now() / 1000 + 1700,
      );
    },
  );

  it.each([
    { dueAmount: 0 }, // Includes fully credited and written-off invoices.
    { dueAmount: -1 },
    { dueAmount: NaN },
    { dueAmount: Infinity },
    { dueAmount: 0.001 },
    { dueAmount: 1.005 },
    { currencyCode: 'JPY', dueAmount: 1.5 },
    { isDelivered: false },
    { paymentMethods: [] },
    { currencyCode: 'ISK', dueAmount: 1.5 },
    { currencyCode: 'KWD', dueAmount: 1.234 },
    { currencyCode: '' },
  ])(
    'rejects a non-payable invoice before calling Stripe: %j',
    async (overrides) => {
      const { service, create } = setup(
        'https://billing.example.test',
        overrides,
      );
      await expect(
        service.createInvoiceCheckoutSession('public-link'),
      ).rejects.toThrow();
      expect(create).not.toHaveBeenCalled();
    },
  );

  it.each([
    { dueAmount: 50 },
    { dueAmount: 0 },
    { isDelivered: false },
    { paymentMethods: [] },
  ])(
    'expires its new checkout if the invoice changes during creation: %j',
    async (changes) => {
      const { service, expire, invoiceQuery } = setup(
        'https://billing.example.test',
      );
      invoiceQuery.throwIfNotFound
        .mockResolvedValueOnce(invoice)
        .mockResolvedValue({ ...invoice, ...changes });
      await expect(
        service.createInvoiceCheckoutSession('public-link'),
      ).rejects.toThrow();
      expect(expire).toHaveBeenCalledWith('cs_test_invoice', {
        stripeAccount: 'acct_test_merchant',
      });
    },
  );

  it('does not return a checkout if the final balance lookup fails', async () => {
    const { service, expire, invoiceQuery } = setup(
      'https://billing.example.test',
    );
    invoiceQuery.throwIfNotFound
      .mockResolvedValueOnce(invoice)
      .mockRejectedValueOnce(new Error('Database unavailable'));
    await expect(
      service.createInvoiceCheckoutSession('public-link'),
    ).rejects.toThrow('Database unavailable');
    expect(expire).toHaveBeenCalledTimes(1);
  });

  it('loads each payment method with its Stripe integration', async () => {
    const { service, invoiceQuery } = setup('https://billing.example.test');

    await service.createInvoiceCheckoutSession('public-link');

    expect(invoiceQuery.withGraphFetched).toHaveBeenCalledWith(
      'paymentMethods.paymentIntegration',
    );
  });

  it.each([
    ['switched off for the invoice', { enable: false }],
    ['on an integration that cannot take payments', { paymentEnabled: false }],
  ])('offers no online payment when Stripe is %s', async (_label, change) => {
    const [method] = invoice.paymentMethods;
    const { service, create } = setup('https://billing.example.test', {
      paymentMethods: [
        {
          ...method,
          ...('enable' in change ? change : {}),
          paymentIntegration: {
            ...method.paymentIntegration,
            ...('paymentEnabled' in change ? change : {}),
          },
        },
      ],
    });

    await expect(
      service.createInvoiceCheckoutSession('public-link'),
    ).rejects.toThrow('Online payment is not available for this invoice.');
    expect(create).not.toHaveBeenCalled();
  });
});
