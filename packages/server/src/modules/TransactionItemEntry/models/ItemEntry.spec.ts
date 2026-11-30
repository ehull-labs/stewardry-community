import { sumBy } from 'lodash';
import { ItemEntry } from './ItemEntry';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { InvoiceGL } from '@/modules/SaleInvoices/ledger/InvoiceGL';
import { DiscountType } from '@/common/types/Discount';

const line = (attrs: Partial<ItemEntry>) =>
  ItemEntry.fromJson({
    quantity: 1,
    rate: 100,
    taxRate: 20,
    isInclusiveTax: false,
    discount: 0,
    discountType: DiscountType.Percentage,
    ...attrs,
  } as any);

describe('ItemEntry line discount and VAT', () => {
  it('charges VAT on the line after a percentage discount', () => {
    const entry = line({ discount: 10 });

    expect(entry.netAmount).toBe(90);
    expect(entry.taxAmount).toBeCloseTo(18);
    expect(entry.totalExcludingTax).toBe(90);
    expect(entry.total).toBeCloseTo(108);
  });

  it('treats an amount discount as pounds, not a percentage', () => {
    const entry = line({ discount: 15, discountType: DiscountType.Amount });

    expect(entry.discountAmount).toBe(15);
    expect(entry.netAmount).toBe(85);
    expect(entry.taxAmount).toBeCloseTo(17);
    expect(ItemEntry.calcAmount(entry)).toBe(85);
  });

  it('reads a line with no discount type as a percentage, the column default', () => {
    expect(ItemEntry.calcAmount({ quantity: 2, rate: 50, discount: 10 })).toBe(
      90,
    );
  });

  it('takes inclusive VAT out of the discounted line', () => {
    const entry = line({
      rate: 120,
      discount: 10,
      isInclusiveTax: true as any,
    });

    expect(entry.netAmount).toBe(108);
    expect(entry.taxAmount).toBeCloseTo(18);
    expect(entry.totalExcludingTax).toBeCloseTo(90);
    expect(entry.total).toBe(108);
  });
});

describe('InvoiceGL with line discounts', () => {
  const invoiceFor = (isInclusiveTax: boolean, rate: number) => {
    const entries = [
      {
        quantity: 1,
        rate,
        discount: 10,
        discountType: DiscountType.Percentage,
      },
      { quantity: 2, rate, discount: 5, discountType: DiscountType.Amount },
    ].map((e, index) =>
      line({
        ...e,
        index,
        sellAccountId: 400,
        taxRateId: 1,
        isInclusiveTax,
      } as any),
    );
    // As the DTO transformer stores them.
    const invoice = SaleInvoice.fromJson({
      id: 1,
      invoiceDate: '2026-11-18',
      currencyCode: 'GBP',
      exchangeRate: 1,
      customerId: 7,
      isInclusiveTax,
      balance: sumBy(entries, (e) => ItemEntry.calcAmount(e)),
      taxAmountWithheld: sumBy(entries, (e) => e.taxAmount),
      discount: 0,
    } as any);
    invoice.entries = entries;
    return invoice;
  };

  it.each([
    ['exclusive', false, 100],
    ['inclusive', true, 120],
  ])('balances debits and credits with %s VAT', (_name, inclusive, rate) => {
    const invoice = invoiceFor(inclusive as boolean, rate as number);
    const gl = new InvoiceGL(invoice);
    gl.setARAccountId(1100);
    gl.setTaxPayableAccountId(2200);
    gl.setDiscountAccountId(4900);
    gl.setOtherChargesAccountId(4800);

    const entries = gl.getInvoiceGLEntries();
    const debit = sumBy(entries, (e) => e.debit || 0);
    const credit = sumBy(entries, (e) => e.credit || 0);

    expect(debit).toBeCloseTo(credit, 6);
  });

  it('bills the customer the discounted lines plus VAT on them', () => {
    // 100 - 10% = 90, and 2 x 100 - £5 = 195: net 285, VAT 57.
    const invoice = invoiceFor(false, 100);

    expect(invoice.subtotal).toBe(285);
    expect(invoice.taxAmountWithheld).toBeCloseTo(57);
    expect(invoice.total).toBeCloseTo(342);
  });
});
