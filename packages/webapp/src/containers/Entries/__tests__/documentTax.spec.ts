import { describe, expect, it } from 'vitest';
import {
  getDocumentTaxType,
  applyDocumentDiscountToTaxRates,
  getDocumentDiscountRatio,
  getDocumentTotal,
  getTaxAfterDocumentDiscount,
  getEntriesTaxAmount,
  getEntryTaxRequest,
} from '../documentTax';
import { TaxType } from '@/interfaces/TaxRates';

describe('getDocumentTaxType', () => {
  it('keeps the tax type a document was saved with', () => {
    expect(getDocumentTaxType({ isInclusiveTax: true })).toBe(
      TaxType.Inclusive,
    );
    expect(getDocumentTaxType({ isInclusiveTax: false })).toBe(
      TaxType.Exclusive,
    );
  });

  it('treats a document saved before it carried tax as exclusive', () => {
    expect(getDocumentTaxType({})).toBe(TaxType.Exclusive);
  });
});

describe('getEntriesTaxAmount', () => {
  it('sums the tax of the lines, skipping lines without any', () => {
    expect(
      getEntriesTaxAmount([
        { taxAmount: 20 },
        { taxAmount: '' },
        { taxAmount: null },
        {},
      ]),
    ).toBe(20);
  });
});

describe('getDocumentTotal', () => {
  const amounts = {
    subtotal: 100,
    discountAmount: 10,
    adjustmentAmount: 5,
    taxAmount: 20,
  };

  it('adds exclusive tax, lowered by the document discount’s share', () => {
    // 10 off 100 takes 10% off the 20 tax: 100 - 10 + 5 + 18.
    expect(getDocumentTotal({ ...amounts, taxType: TaxType.Exclusive })).toBe(
      113,
    );
  });

  it('leaves inclusive tax in the subtotal', () => {
    expect(getDocumentTotal({ ...amounts, taxType: TaxType.Inclusive })).toBe(
      95,
    );
  });
});

describe('getEntryTaxRequest', () => {
  it('sends the tax rate of a taxed line', () => {
    expect(getEntryTaxRequest({ taxRateId: 3 })).toEqual({ taxRateId: 3 });
  });

  it('leaves the tax rate out of a line without one', () => {
    expect(getEntryTaxRequest({ taxRateId: '' })).toEqual({});
    expect(getEntryTaxRequest({ taxRateId: null })).toEqual({});
  });
});

describe('document discount and tax', () => {
  it('takes the discount’s share off the tax', () => {
    expect(getTaxAfterDocumentDiscount(25.5, 240, 24)).toBeCloseTo(22.95);
  });

  it('leaves the tax alone without a discount or a subtotal', () => {
    expect(getTaxAfterDocumentDiscount(20, 100, 0)).toBe(20);
    expect(getTaxAfterDocumentDiscount(20, 0, 10)).toBe(20);
  });

  it('never takes more than all the tax', () => {
    expect(getDocumentDiscountRatio(100, 150)).toBe(1);
  });

  it('lowers each tax rate line and reformats it', () => {
    const [line] = applyDocumentDiscountToTaxRates(
      [{ taxAmount: 20, taxAmountFormatted: '£20.00' }],
      100,
      10,
      'GBP',
    );
    expect(line.taxAmount).toBe(18);
    expect(line.taxAmountFormatted).not.toBe('£20.00');
  });
});
