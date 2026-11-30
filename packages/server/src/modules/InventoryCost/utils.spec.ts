import { DiscountType } from '@/common/types/Discount';
import { ItemEntry } from '../TransactionItemEntry/models/ItemEntry';
import { transformItemEntriesToInventory } from './utils';

const document = (entries: Array<Partial<ItemEntry>>, exchangeRate = 1) => ({
  transactionId: 1,
  transactionType: 'Bill',
  transactionNumber: 'B-1',
  exchangeRate,
  warehouseId: null,
  date: '2026-11-19',
  direction: 'IN' as const,
  entries,
  createdAt: '2026-11-19',
});

const rateOf = (entry: Partial<ItemEntry>, exchangeRate?: number) =>
  transformItemEntriesToInventory(document([entry], exchangeRate))[0].rate;

describe('transformItemEntriesToInventory', () => {
  it('costs a plain line at its rate', () => {
    expect(rateOf({ itemId: 1, quantity: 4, rate: 10 })).toBe(10);
  });

  it('costs a line net of its percentage discount', () => {
    const entry = {
      itemId: 1,
      quantity: 4,
      rate: 10,
      discountType: DiscountType.Percentage,
      discount: 10,
    };
    expect(rateOf(entry)).toBeCloseTo(9);
  });

  it('costs a line net of its fixed discount', () => {
    const entry = {
      itemId: 1,
      quantity: 4,
      rate: 10,
      discountType: DiscountType.Amount,
      discount: 8,
    };
    expect(rateOf(entry)).toBeCloseTo(8);
  });

  it('costs a VAT-inclusive line without its VAT', () => {
    const entry = {
      itemId: 1,
      quantity: 2,
      rate: 12,
      taxRate: 20,
      isInclusiveTax: 1,
    };
    // £24 including 20% VAT is £20 net, £10 a unit.
    expect(rateOf(entry)).toBeCloseTo(10);
  });

  it('costs a VAT-exclusive line at its net rate', () => {
    const entry = { itemId: 1, quantity: 2, rate: 10, taxRate: 20 };
    expect(rateOf(entry)).toBeCloseTo(10);
  });

  it('agrees with the net amount the GL posts', () => {
    const entry = ItemEntry.fromJson({
      itemId: 1,
      quantity: 3,
      rate: 12,
      taxRate: 20,
      isInclusiveTax: 1,
      discountType: DiscountType.Percentage,
      discount: 5,
    });
    const [transaction] = transformItemEntriesToInventory(document([entry], 2));

    expect(transaction.rate * transaction.quantity).toBeCloseTo(
      entry.totalExcludingTax * 2,
    );
  });

  it('converts a foreign currency line to the base currency', () => {
    expect(rateOf({ itemId: 1, quantity: 1, rate: 10 }, 1.25)).toBeCloseTo(
      12.5,
    );
  });

  it('costs a zero quantity line at nothing', () => {
    expect(rateOf({ itemId: 1, quantity: 0, rate: 10 })).toBe(0);
  });
});
