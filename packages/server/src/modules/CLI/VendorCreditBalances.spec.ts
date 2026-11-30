import { DiscountType } from '@/common/types/Discount';
import { assessBalances } from './VendorCreditBalances';

const credit = (overrides = {}) => ({
  id: 1,
  vendorCreditNumber: 'VC-1',
  amount: 100,
  isInclusiveTax: false,
  taxAmountWithheld: 0,
  refundedAmount: 0,
  invoicedAmount: 0,
  ...overrides,
});

const bill = (overrides = {}) => ({
  id: 7,
  billNumber: 'B-7',
  amount: 100,
  paymentAmount: 0,
  creditedAmount: 0,
  discount: 0,
  discountType: DiscountType.Amount,
  adjustment: 0,
  isInclusiveTax: false,
  taxAmountWithheld: 0,
  ...overrides,
});

const noMovements = {
  refundedByCredit: new Map<number, number>(),
  appliedByCredit: new Map<number, number>(),
  creditedByBill: new Map<number, number>(),
};

describe('assessBalances', () => {
  it('leaves out documents whose counters are right and within their total', () => {
    const { vendorCredits, bills } = assessBalances({
      ...noMovements,
      vendorCredits: [credit({ refundedAmount: 30 })],
      bills: [bill({ paymentAmount: 100 })],
      refundedByCredit: new Map([[1, 30]]),
    });

    expect(vendorCredits).toEqual([]);
    expect(bills).toEqual([]);
  });

  it('shows a credit spent past its value, repeatedly applied', () => {
    // 100 credit: 30 refunded, then 50 and 40 applied. 120 spent, 20 too many.
    const { vendorCredits } = assessBalances({
      ...noMovements,
      vendorCredits: [credit()],
      bills: [],
      refundedByCredit: new Map([[1, 30]]),
      appliedByCredit: new Map([[1, 90]]),
    });

    expect(vendorCredits).toEqual([
      {
        id: 1,
        number: 'VC-1',
        creditable: 100,
        refunded: { old: 0, new: 30 },
        applied: { old: 0, new: 90 },
        overUsed: 20,
      },
    ]);
  });

  it('shows a bill paid in full and credited as well', () => {
    const { bills } = assessBalances({
      ...noMovements,
      vendorCredits: [],
      bills: [bill({ paymentAmount: 100 })],
      creditedByBill: new Map([[7, 40]]),
    });

    expect(bills).toEqual([
      {
        id: 7,
        number: 'B-7',
        total: 100,
        paid: 100,
        credited: { old: 0, new: 40 },
        overUsed: 40,
      },
    ]);
  });

  it('measures a bill against its total, VAT and discount included', () => {
    // 100 less 10 discount, plus 18 VAT: 108. Paid 108, so nothing is over.
    const { bills } = assessBalances({
      ...noMovements,
      vendorCredits: [],
      bills: [
        bill({ discount: 10, taxAmountWithheld: 18, paymentAmount: 108 }),
      ],
    });

    expect(bills).toEqual([]);
  });

  it('keeps showing over-use once the counters have caught up', () => {
    const { vendorCredits, bills } = assessBalances({
      vendorCredits: [credit({ invoicedAmount: 130 })],
      bills: [bill({ paymentAmount: 100, creditedAmount: 40 })],
      refundedByCredit: new Map(),
      appliedByCredit: new Map([[1, 130]]),
      creditedByBill: new Map([[7, 40]]),
    });

    expect(vendorCredits[0]).toMatchObject({
      applied: { old: 130, new: 130 },
      overUsed: 30,
    });
    expect(bills[0]).toMatchObject({
      credited: { old: 40, new: 40 },
      overUsed: 40,
    });
  });

  it('ignores differences smaller than the columns hold', () => {
    const { bills } = assessBalances({
      ...noMovements,
      vendorCredits: [],
      bills: [bill({ amount: 0.3, paymentAmount: 0.1 })],
      creditedByBill: new Map([[7, 0.2]]),
    });

    expect(bills).toEqual([
      {
        id: 7,
        number: 'B-7',
        total: 0.3,
        paid: 0.1,
        credited: { old: 0, new: 0.2 },
        overUsed: 0,
      },
    ]);
  });
});
