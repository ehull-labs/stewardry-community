import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { Bill } from '@/modules/Bills/models/Bill';

const zeros = {
  discount: 0,
  adjustment: 0,
  taxAmountWithheld: 0,
  writtenoffAmount: 0,
  creditedAmount: 0,
  appliedCreditsAmount: 0,
};

describe('due amount in base currency for aging', () => {
  it.each([
    ['invoice', SaleInvoice, { balance: 1000, paymentAmount: 200 }],
    ['bill', Bill, { amount: 1000, paymentAmount: 200 }],
  ])(
    'converts a foreign-currency %s at its exchange rate',
    (_name, Model: any, attrs) => {
      const doc = Model.fromJson({ ...zeros, exchangeRate: 0.85, ...attrs });

      expect(doc.dueAmount).toBe(800);
      expect(doc.dueAmountLocal).toBeCloseTo(680);
      expect(doc.dueAmountLocal).not.toBeCloseTo(doc.dueAmount);
    },
  );

  it('leaves a document without an exchange rate in base currency', () => {
    const doc: any = SaleInvoice.fromJson({
      ...zeros,
      balance: 500,
      paymentAmount: 0,
    } as any);
    expect(doc.dueAmountLocal).toBeCloseTo(doc.dueAmount);
  });
});
