import { ERRORS } from '../constants';
import { PaymentReceivedValidators } from './PaymentReceivedValidators.service';

const makeQuery = (rows: any[]) => {
  const query: any = Promise.resolve(rows);
  query.whereIn = jest.fn().mockReturnValue(query);
  query.forUpdate = jest.fn().mockReturnValue(query);
  return query;
};

const makeValidator = (invoices: any[]) => {
  const query = makeQuery(invoices);
  const saleInvoiceModel = jest.fn(() => ({
    query: jest.fn(() => query),
  }));

  return new PaymentReceivedValidators(
    {} as any,
    {} as any,
    saleInvoiceModel as any,
    {} as any,
  );
};

describe('PaymentReceivedValidators.validateInvoicesPaymentsAmount', () => {
  it('restores only the edited payment allocation for its own invoice', async () => {
    const validator = makeValidator([
      { id: 1, dueAmount: 0 },
      { id: 2, dueAmount: 0 },
    ]);

    await expect(
      validator.validateInvoicesPaymentsAmount(
        [{ invoiceId: 2, paymentAmount: 1 }],
        [{ invoiceId: 1, paymentAmount: 10 }] as any,
      ),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_PAYMENT_AMOUNT,
    });
  });

  it('rejects duplicated allocations that exceed an invoice together', async () => {
    const validator = makeValidator([{ id: 1, dueAmount: 100 }]);

    await expect(
      validator.validateInvoicesPaymentsAmount([
        { invoiceId: 1, paymentAmount: 60 },
        { invoiceId: 1, paymentAmount: 60 },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_PAYMENT_AMOUNT,
    });
  });

  it('rejects invalid ledger allocations before aggregation', async () => {
    const validator = makeValidator([{ id: 1, dueAmount: 0.001 }]);

    await expect(
      validator.validateInvoicesPaymentsAmount([
        { invoiceId: 1, paymentAmount: 100 },
        { invoiceId: 1, paymentAmount: -100 },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_PAYMENT_AMOUNT,
    });

    await expect(
      validator.validateInvoicesPaymentsAmount([
        { invoiceId: 1, paymentAmount: Number.NaN },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_PAYMENT_AMOUNT,
    });

    await expect(
      validator.validateInvoicesPaymentsAmount([
        { invoiceId: 1, paymentAmount: 0.0006 },
        { invoiceId: 1, paymentAmount: 0.0006 },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_PAYMENT_AMOUNT,
    });
  });

  it('compares values at the three decimal places held by the ledger', async () => {
    const validator = makeValidator([{ id: 1, dueAmount: 0.3 }]);

    await expect(
      validator.validateInvoicesPaymentsAmount([
        { invoiceId: 1, paymentAmount: 0.1 },
        { invoiceId: 1, paymentAmount: 0.2 },
      ]),
    ).resolves.toBeUndefined();

    await expect(
      validator.validateInvoicesPaymentsAmount([
        { invoiceId: 1, paymentAmount: 10.001 },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_PAYMENT_AMOUNT,
    });
  });

  it('accepts a UI-derived floating-point residue at persisted precision', async () => {
    const validator = makeValidator([{ id: 1, dueAmount: 0.4 }]);
    const remainingAmount = 1 - 0.1 - 0.2 - 0.3;

    await expect(
      validator.validateInvoicesPaymentsAmount([
        { invoiceId: 1, paymentAmount: remainingAmount },
      ]),
    ).resolves.toBeUndefined();
  });
});
