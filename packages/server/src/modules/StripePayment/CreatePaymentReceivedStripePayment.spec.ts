import { ConflictException } from '@nestjs/common';
import { CreatePaymentReceiveStripePayment } from './CreatePaymentReceivedStripePayment';

jest.mock('../SaleInvoices/models/SaleInvoice', () => ({
  SaleInvoice: class SaleInvoice {},
}));
jest.mock('../PaymentReceived/models/PaymentReceived', () => ({
  PaymentReceived: class PaymentReceived {},
}));

describe('Stripe payment receipts', () => {
  const invoice = {
    id: 42,
    customerId: 9,
    branchId: 4,
    currencyCode: 'GBP',
    dueAmount: 75,
    isDelivered: true,
  };

  function setup(
    invoiceOverrides: Record<string, unknown> = {},
    existingPayment?: Record<string, unknown>,
  ) {
    const createPaymentReceived = jest.fn().mockResolvedValue({ id: 81 });
    const findOrCreateStripeClearing = jest.fn().mockResolvedValue({ id: 13 });
    const invoiceQuery = {
      findById: jest.fn().mockReturnThis(),
      forUpdate: jest.fn().mockReturnThis(),
      throwIfNotFound: jest
        .fn()
        .mockResolvedValue({ ...invoice, ...invoiceOverrides }),
    };
    const paymentQuery = {
      findOne: jest.fn().mockResolvedValue(existingPayment),
    };
    const service = new CreatePaymentReceiveStripePayment(
      { createPaymentReceived } as any,
      { withTransaction: (callback) => callback({}) } as any,
      { findOrCreateStripeClearing } as any,
      (() => ({ query: () => invoiceQuery })) as any,
      (() => ({ query: () => paymentQuery })) as any,
    );

    return {
      service,
      createPaymentReceived,
      findOrCreateStripeClearing,
      invoiceQuery,
      paymentQuery,
    };
  }

  it('records the Stripe total but never allocates more than the live balance', async () => {
    const { service, createPaymentReceived } = setup();

    await service.createPaymentReceived(42, 125, 'GBP', 'pi_checkout_1');

    expect(createPaymentReceived).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 125,
        referenceNo: 'pi_checkout_1',
        stripePintentId: 'pi_checkout_1',
        entries: [{ invoiceId: 42, paymentAmount: 75 }],
      }),
      expect.anything(),
    );
  });

  it('keeps a settled invoice untouched while preserving a late Stripe payment as credit', async () => {
    const { service, createPaymentReceived } = setup({ dueAmount: 0 });

    await service.createPaymentReceived(42, 125, 'GBP', 'pi_checkout_2');

    expect(createPaymentReceived).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 125,
        entries: [{ invoiceId: 42, paymentAmount: 0 }],
      }),
      expect.anything(),
    );
  });

  it('deduplicates repeated deliveries after locking the invoice', async () => {
    const existingPayment = { id: 55, stripePintentId: 'pi_checkout_3' };
    const { service, createPaymentReceived, findOrCreateStripeClearing } =
      setup({}, existingPayment);

    await expect(
      service.createPaymentReceived(42, 75, 'GBP', 'pi_checkout_3'),
    ).resolves.toBe(existingPayment);
    expect(createPaymentReceived).not.toHaveBeenCalled();
    expect(findOrCreateStripeClearing).not.toHaveBeenCalled();
  });

  it('does not apply a Stripe payment in a different currency', async () => {
    const { service, createPaymentReceived } = setup();

    await expect(
      service.createPaymentReceived(42, 75, 'USD', 'pi_checkout_4'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(createPaymentReceived).not.toHaveBeenCalled();
  });

  it('books a foreign-currency payment at the invoice exchange rate', async () => {
    const { service, createPaymentReceived } = setup({
      currencyCode: 'EUR',
      exchangeRate: 0.86,
    });

    await service.createPaymentReceived(42, 75, 'EUR', 'pi_eur_1');

    expect(createPaymentReceived).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 75, exchangeRate: 0.86 }),
      expect.anything(),
    );
  });
});
