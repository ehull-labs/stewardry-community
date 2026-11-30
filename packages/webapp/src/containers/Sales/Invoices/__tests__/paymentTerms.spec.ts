import { describe, expect, it } from 'vitest';
import {
  addDaysToDate,
  CUSTOM_PAYMENT_TERMS,
  dueDateFromTerms,
  invoiceTermsFieldValue,
  paymentTermsDaysOptions,
  resolveDefaultPaymentTerms,
  syncInvoiceTerms,
} from '../paymentTerms';

describe('resolveDefaultPaymentTerms', () => {
  it("takes the customer's terms over the organisation's", () => {
    expect(resolveDefaultPaymentTerms(7, 30)).toBe(7);
    expect(resolveDefaultPaymentTerms(0, 30)).toBe(0);
  });

  it("falls back to the organisation's, then none", () => {
    expect(resolveDefaultPaymentTerms(null, '14')).toBe(14);
    expect(resolveDefaultPaymentTerms(undefined, '')).toBeNull();
  });
});

describe('invoiceTermsFieldValue', () => {
  it('is the days, or Custom for none', () => {
    expect(invoiceTermsFieldValue(0)).toBe('0');
    expect(invoiceTermsFieldValue(null)).toBe(CUSTOM_PAYMENT_TERMS);
  });
});

describe('addDaysToDate', () => {
  it('adds days across month and year ends', () => {
    expect(addDaysToDate('2026-11-22', 14)).toBe('2026-12-06');
    expect(addDaysToDate('2026-12-25', 30)).toBe('2027-01-24');
    expect(addDaysToDate('2028-02-22', 7)).toBe('2028-02-29');
  });
});

describe('dueDateFromTerms', () => {
  it('is the invoice date plus the days', () => {
    expect(dueDateFromTerms('2026-11-22', '0')).toBe('2026-11-22');
    expect(dueDateFromTerms('2026-11-22', '30')).toBe('2026-12-22');
  });

  it('is nothing for Custom or without an invoice date', () => {
    expect(dueDateFromTerms('2026-11-22', CUSTOM_PAYMENT_TERMS)).toBeNull();
    expect(dueDateFromTerms('', '7')).toBeNull();
  });
});

describe('syncInvoiceTerms', () => {
  const state = {
    invoiceDate: '2026-11-22',
    dueDate: '2026-11-29',
    paymentTerms: '7',
  };

  it('moves the due date when the invoice date changes', () => {
    expect(
      syncInvoiceTerms(state, { ...state, invoiceDate: '2026-12-01' }),
    ).toEqual({ dueDate: '2026-12-08' });
  });

  it('moves the due date when the terms change', () => {
    expect(syncInvoiceTerms(state, { ...state, paymentTerms: '30' })).toEqual({
      dueDate: '2026-12-22',
    });
  });

  it('makes the terms Custom when the due date is changed by hand', () => {
    expect(
      syncInvoiceTerms(state, { ...state, dueDate: '2026-12-03' }),
    ).toEqual({ paymentTerms: CUSTOM_PAYMENT_TERMS });
  });

  it('keeps a hand-picked due date once the terms are Custom', () => {
    const custom = { ...state, paymentTerms: CUSTOM_PAYMENT_TERMS };
    expect(
      syncInvoiceTerms(custom, { ...custom, invoiceDate: '2026-12-01' }),
    ).toEqual({});
    expect(
      syncInvoiceTerms(custom, { ...custom, dueDate: '2026-12-31' }),
    ).toEqual({});
  });

  it('changes nothing when the due date already matches', () => {
    expect(syncInvoiceTerms(state, state)).toEqual({});
  });
});

describe('paymentTermsDaysOptions', () => {
  it('offers the presets', () => {
    expect(paymentTermsDaysOptions()).toEqual([0, 7, 14, 30]);
    expect(paymentTermsDaysOptions('14')).toEqual([0, 7, 14, 30]);
  });

  it("keeps a recurring profile's own days among them", () => {
    expect(paymentTermsDaysOptions(10)).toEqual([0, 7, 10, 14, 30]);
  });
});
