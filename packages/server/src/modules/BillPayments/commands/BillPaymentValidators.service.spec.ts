import { ERRORS } from '../constants';
import { BillPaymentValidators } from './BillPaymentValidators.service';

const makeQuery = (rows: any[]) => {
  const query: any = Promise.resolve(rows);
  query.whereIn = jest.fn().mockReturnValue(query);
  query.forUpdate = jest.fn().mockReturnValue(query);
  return query;
};

const makeValidator = (bills: any[]) => {
  const query = makeQuery(bills);
  const billModel = jest.fn(() => ({
    query: jest.fn(() => query),
  }));

  return new BillPaymentValidators(
    billModel as any,
    {} as any,
    {} as any,
    {} as any,
  );
};

describe('BillPaymentValidators.validateBillsDueAmount', () => {
  it('rejects duplicated allocations that exceed a bill together', async () => {
    const validator = makeValidator([{ id: 1, dueAmount: 100 }]);

    await expect(
      validator.validateBillsDueAmount([
        { billId: 1, paymentAmount: 60 },
        { billId: 1, paymentAmount: 60 },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_BILL_PAYMENT_AMOUNT,
    });
  });

  it('rejects invalid ledger allocations before aggregation', async () => {
    const validator = makeValidator([{ id: 1, dueAmount: 0.001 }]);

    await expect(
      validator.validateBillsDueAmount([
        { billId: 1, paymentAmount: 100 },
        { billId: 1, paymentAmount: -100 },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_BILL_PAYMENT_AMOUNT,
    });

    await expect(
      validator.validateBillsDueAmount([
        { billId: 1, paymentAmount: Number.NaN },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_BILL_PAYMENT_AMOUNT,
    });

    await expect(
      validator.validateBillsDueAmount([
        { billId: 1, paymentAmount: 0.0006 },
        { billId: 1, paymentAmount: 0.0006 },
      ]),
    ).rejects.toMatchObject({
      errorType: ERRORS.INVALID_BILL_PAYMENT_AMOUNT,
    });
  });

  it('accepts a floating-point exact total at persisted precision', async () => {
    const validator = makeValidator([{ id: 1, dueAmount: 0.3 }]);

    await expect(
      validator.validateBillsDueAmount([
        { billId: 1, paymentAmount: 0.1 },
        { billId: 1, paymentAmount: 0.2 },
      ]),
    ).resolves.toBeUndefined();
  });

  it('accepts a UI-derived floating-point residue at persisted precision', async () => {
    const validator = makeValidator([{ id: 1, dueAmount: 0.4 }]);
    const remainingAmount = 1 - 0.1 - 0.2 - 0.3;

    await expect(
      validator.validateBillsDueAmount([
        { billId: 1, paymentAmount: remainingAmount },
      ]),
    ).resolves.toBeUndefined();
  });
});
