import { SaleInvoiceTaxEntryTransformer } from './SaleInvoiceTaxEntry.transformer';
import { ItemEntry } from '@/modules/TransactionItemEntry/models/ItemEntry';

describe('SaleInvoiceTaxEntryTransformer tax rate amount', () => {
  const entries = [
    { quantity: 1, rate: 100, discount: 10, taxRate: 20, taxRateId: 1 },
    { quantity: 3, rate: 50, discount: 0, taxRate: 5, taxRateId: 2 },
  ].map((e) => ItemEntry.fromJson({ isInclusiveTax: false, ...e } as any));

  const amountFor = (taxRateId: number, options: Record<string, any>) => {
    const transformer: any = new SaleInvoiceTaxEntryTransformer();
    transformer.setOptions(options);
    return transformer.taxRateAmount({ taxRateId, taxRate: { rate: 0 } });
  };

  it('sums only the lines charged at that rate, after their discounts', () => {
    expect(amountFor(1, { entries, documentDiscountRatio: 0 })).toBeCloseTo(18);
    expect(amountFor(2, { entries, documentDiscountRatio: 0 })).toBeCloseTo(
      7.5,
    );
  });

  it('takes the invoice discount’s share off each rate', () => {
    expect(amountFor(1, { entries, documentDiscountRatio: 0.1 })).toBeCloseTo(
      16.2,
    );
  });
});
