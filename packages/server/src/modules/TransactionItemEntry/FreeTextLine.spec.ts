/*
 * Free-text lines (#117): a line on an invoice, quote, receipt or credit note
 * with no item. Its DTO lets it through on sales documents only, and posting
 * credits (or, on a credit note, debits) the line's own income account.
 */
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ItemEntry } from './models/ItemEntry';
import { SaleItemEntryDto } from './dto/SaleItemEntry.dto';
import { lineDescription, lineName, isFreeTextLine } from './FreeTextLine';
import { BillEntryDto } from '@/modules/Bills/dtos/Bill.dto';
import { VendorCreditEntryDto } from '@/modules/VendorCredit/dtos/VendorCredit.dto';
import { CreditNoteEntryDto } from '@/modules/CreditNotes/dtos/CreditNote.dto';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { InvoiceGL } from '@/modules/SaleInvoices/ledger/InvoiceGL';
import { SaleReceipt } from '@/modules/SaleReceipts/models/SaleReceipt';
import { SaleReceiptGL } from '@/modules/SaleReceipts/ledger/SaleReceiptGL';
import { CreditNote } from '@/modules/CreditNotes/models/CreditNote';
import { CreditNoteGL } from '@/modules/CreditNotes/commands/CreditNoteGL';

const freeTextLine = { description: 'Call-out charge', quantity: 1, rate: 80 };

const errorsOf = async (Dto: any, plain: object) =>
  (await validate(plainToInstance(Dto, plain))).map((e) => e.property);

describe('free-text line validation', () => {
  it.each([
    ['an invoice, quote or receipt line', SaleItemEntryDto],
    ['a credit note line', CreditNoteEntryDto],
  ])('lets %s name no item', async (_label, Dto) => {
    expect(await errorsOf(Dto, freeTextLine)).toEqual([]);
    expect(await errorsOf(Dto, { ...freeTextLine, itemId: null })).toEqual([]);
  });

  it('still checks an item id that is given on a sales line', async () => {
    expect(
      await errorsOf(SaleItemEntryDto, { ...freeTextLine, itemId: 'abc' }),
    ).toEqual(['itemId']);
  });

  it.each([
    ['a bill line', BillEntryDto],
    ['a vendor credit line', VendorCreditEntryDto],
  ])('refuses %s with no item', async (_label, Dto) => {
    expect(await errorsOf(Dto, freeTextLine)).toEqual(['itemId']);
    expect(await errorsOf(Dto, { ...freeTextLine, itemId: 1 })).toEqual([]);
  });
});

describe('a line name', () => {
  it("is the item's name, with the line's description under it", () => {
    const line = {
      itemId: 7,
      item: { name: 'Boiler service' },
      description: 'Annual',
    };

    expect(isFreeTextLine(line)).toBe(false);
    expect(lineName(line)).toBe('Boiler service');
    expect(lineDescription(line)).toBe('Annual');
  });

  it("is a free-text line's description, printed once", () => {
    const line = { itemId: null, item: null, description: 'Call-out charge' };

    expect(isFreeTextLine(line)).toBe(true);
    expect(lineName(line)).toBe('Call-out charge');
    expect(lineDescription(line)).toBe('');
  });
});

describe('posting a free-text line', () => {
  const SALES = 400;
  const CHOSEN = 410;

  const entries = (isInclusiveTax = false) => [
    ItemEntry.fromJson({
      index: 1,
      itemId: 1,
      item: { type: 'service', sellAccountId: SALES },
      sellAccountId: SALES,
      quantity: 1,
      rate: 100,
      taxRate: 0,
      isInclusiveTax,
    } as any),
    ItemEntry.fromJson({
      index: 2,
      itemId: null,
      description: 'Call-out charge',
      sellAccountId: CHOSEN,
      quantity: 2,
      rate: 40,
      taxRate: 0,
      isInclusiveTax,
    } as any),
  ];

  const documentOf = (Model: any) => {
    const doc = Model.fromJson({
      id: 1,
      currencyCode: 'GBP',
      exchangeRate: 1,
      amount: 180,
      balance: 180,
      adjustment: 0,
      discount: 0,
      taxAmountWithheld: 0,
    });
    doc.entries = entries();
    doc.locatedLandedCosts = [];
    return doc;
  };

  const lineLeg = (legs: any[], accountId: number) =>
    legs.find((leg) => leg.accountId === accountId && leg.itemId == null);

  it("credits the invoice line's chosen income account", () => {
    const gl = new InvoiceGL(documentOf(SaleInvoice));
    gl.setARAccountId(1);
    gl.setTaxPayableAccountId(2);
    gl.setDiscountAccountId(3);
    gl.setOtherChargesAccountId(4);
    const legs = gl.getInvoiceGLEntries();

    expect(lineLeg(legs, CHOSEN)).toMatchObject({ credit: 80 });
    expect(legs.find((l) => l.accountId === SALES)).toMatchObject({
      credit: 100,
    });
  });

  it("credits the receipt line's chosen income account", () => {
    const gl = new SaleReceiptGL(documentOf(SaleReceipt));
    gl.setDiscountAccountId(3);
    gl.setOtherChargesAccountId(4);
    gl.setTaxPayableAccountId(2);
    const legs = gl.getIncomeGLEntries();

    expect(lineLeg(legs, CHOSEN)).toMatchObject({ credit: 80 });
  });

  it("debits the credit note line's chosen income account", () => {
    const gl: any = new CreditNoteGL(documentOf(CreditNote));
    gl.setARAccountId?.(1);
    gl.setDiscountAccountId?.(3);
    gl.setAdjustmentAccountId?.(4);
    gl.setTaxPayableAccountId?.(2);
    const legs = gl.getCreditNoteGLEntries();

    expect(lineLeg(legs, CHOSEN)).toMatchObject({ debit: 80 });
  });
});
