import { sumBy } from 'lodash';
import { ItemEntry } from './models/ItemEntry';
import { DiscountType } from '@/common/types/Discount';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { InvoiceGL } from '@/modules/SaleInvoices/ledger/InvoiceGL';
import { SaleReceipt } from '@/modules/SaleReceipts/models/SaleReceipt';
import { SaleReceiptGL } from '@/modules/SaleReceipts/ledger/SaleReceiptGL';
import { CreditNote } from '@/modules/CreditNotes/models/CreditNote';
import { CreditNoteGL } from '@/modules/CreditNotes/commands/CreditNoteGL';
import { Bill } from '@/modules/Bills/models/Bill';
import { BillGL } from '@/modules/Bills/commands/BillsGL';
import { VendorCredit } from '@/modules/VendorCredit/models/VendorCredit';
import { VendorCreditGL } from '@/modules/VendorCredit/commands/VendorCreditGL';
import {
  getDocumentDiscountRatio,
  getEntryTaxAfterDocumentDiscount,
} from './document-discount';

const entriesFor = (isInclusiveTax: boolean) =>
  [
    { quantity: 1, rate: isInclusiveTax ? 120 : 100, discount: 10 },
    { quantity: 3, rate: isInclusiveTax ? 60 : 50, discount: 0, taxRate: 5 },
  ].map((e, index) =>
    ItemEntry.fromJson({
      taxRate: 20,
      taxRateId: 1,
      discountType: DiscountType.Percentage,
      isInclusiveTax,
      sellAccountId: 400,
      costAccountId: 500,
      itemId: 1,
      index,
      item: { type: 'service', costAccountId: 500, inventoryAccountId: 130 },
      ...e,
    } as any),
  );

/** Builds a document the way the DTO transformers store it. */
const documentOf = (
  Model: any,
  isInclusiveTax: boolean,
  discount: { discount: number; discountType: DiscountType },
) => {
  const entries = entriesFor(isInclusiveTax);
  const subtotal = sumBy(entries, (e) => e.netAmount);
  const ratio = getDocumentDiscountRatio(discount, subtotal);
  const doc = Model.fromJson({
    id: 1,
    currencyCode: 'GBP',
    exchangeRate: 1,
    isInclusiveTax,
    amount: subtotal,
    balance: subtotal,
    adjustment: 0,
    taxAmountWithheld: sumBy(entries, (e) =>
      getEntryTaxAfterDocumentDiscount(e, ratio),
    ),
    ...discount,
  });
  doc.entries = entries;
  doc.locatedLandedCosts = [];
  return doc;
};

const glEntriesOf: Record<string, (doc: any) => any[]> = {
  invoice: (doc) => {
    const gl = new InvoiceGL(doc);
    gl.setARAccountId(1);
    gl.setTaxPayableAccountId(2);
    gl.setDiscountAccountId(3);
    gl.setOtherChargesAccountId(4);
    return gl.getInvoiceGLEntries();
  },
  receipt: (doc) => {
    const gl = new SaleReceiptGL(doc);
    gl.setDiscountAccountId(3);
    gl.setOtherChargesAccountId(4);
    gl.setTaxPayableAccountId(2);
    return gl.getIncomeGLEntries();
  },
  'credit note': (doc) => {
    const gl: any = new CreditNoteGL(doc);
    gl.setARAccountId?.(1);
    gl.setDiscountAccountId?.(3);
    gl.setAdjustmentAccountId?.(4);
    gl.setTaxPayableAccountId?.(2);
    return gl.getCreditNoteGLEntries();
  },
  bill: (doc) => {
    const gl: any = new BillGL(doc);
    gl.setPayableAccountId(1);
    gl.setTaxPayableAccountId(2);
    gl.setPurchaseDiscountAccountId(3);
    gl.setOtherExpensesAccountId(4);
    return gl.getBillGLEntries();
  },
  'vendor credit': (doc) => {
    const gl: any = new VendorCreditGL(doc);
    gl.setAPAccountId?.(1);
    gl.setPurchaseDiscountAccountId?.(3);
    gl.setOtherExpensesAccountId?.(4);
    gl.setTaxPayableAccountId?.(2);
    return gl.getVendorCreditGLEntries();
  },
};

const models: Array<[string, any]> = [
  ['invoice', SaleInvoice],
  ['receipt', SaleReceipt],
  ['credit note', CreditNote],
  ['bill', Bill],
  ['vendor credit', VendorCredit],
];

describe.each(models)('%s with a document discount', (name, Model) => {
  describe.each([
    ['exclusive', false],
    ['inclusive', true],
  ])('%s VAT', (_mode, inclusive) => {
    it.each([
      ['10%', { discount: 10, discountType: DiscountType.Percentage }],
      ['£25', { discount: 25, discountType: DiscountType.Amount }],
    ])('balances with a %s document discount', (_label, discount) => {
      const doc = documentOf(Model, inclusive as boolean, discount);
      const entries = glEntriesOf[name](doc);

      const debit = sumBy(entries, (e) => e.debit || 0);
      const credit = sumBy(entries, (e) => e.credit || 0);
      expect(debit).toBeCloseTo(credit, 6);
    });
  });
});

describe('document discount and VAT', () => {
  it('lowers every line’s VAT by the discount’s share', () => {
    // Lines: 90 at 20% and 150 at 5%, so 240 net and 18 + 7.5 = 25.5 VAT.
    // 10% off the document leaves 216 net and 22.95 VAT.
    const doc = documentOf(SaleInvoice, false, {
      discount: 10,
      discountType: DiscountType.Percentage,
    });

    expect(doc.subtotal).toBe(240);
    expect(doc.discountAmount).toBe(24);
    expect(doc.taxAmountWithheld).toBeCloseTo(22.95);
    expect(doc.total).toBeCloseTo(216 + 22.95);
  });
});
