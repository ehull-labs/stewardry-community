import {
  describePaymentTerms,
  dueDateFromPaymentTerms,
  reconcileInvoiceTerms,
  resolveDefaultPaymentTerms,
  toPaymentTermsDays,
} from './PaymentTerms';

describe('toPaymentTermsDays', () => {
  it('reads whole days from 0 to 365', () => {
    expect(toPaymentTermsDays(0)).toBe(0);
    expect(toPaymentTermsDays('14')).toBe(14);
    expect(toPaymentTermsDays(365)).toBe(365);
  });

  it('reads a blank, a fraction, a negative or an over-long value as none', () => {
    expect(toPaymentTermsDays(null)).toBeNull();
    expect(toPaymentTermsDays(undefined)).toBeNull();
    expect(toPaymentTermsDays('')).toBeNull();
    expect(toPaymentTermsDays(NaN)).toBeNull();
    expect(toPaymentTermsDays(7.5)).toBeNull();
    expect(toPaymentTermsDays(-1)).toBeNull();
    expect(toPaymentTermsDays(366)).toBeNull();
  });
});

describe('resolveDefaultPaymentTerms', () => {
  it("takes the customer's terms over the organisation's", () => {
    expect(resolveDefaultPaymentTerms(7, 30)).toBe(7);
  });

  it("keeps a customer's on receipt over the organisation's", () => {
    expect(resolveDefaultPaymentTerms(0, 30)).toBe(0);
  });

  it("falls back to the organisation's when the customer has none", () => {
    expect(resolveDefaultPaymentTerms(null, 14)).toBe(14);
    expect(resolveDefaultPaymentTerms(undefined, '30')).toBe(30);
  });

  it('is none when neither has terms', () => {
    expect(resolveDefaultPaymentTerms(null, NaN)).toBeNull();
    expect(resolveDefaultPaymentTerms(undefined, '')).toBeNull();
  });
});

describe('dueDateFromPaymentTerms', () => {
  it('is the invoice date for on receipt', () => {
    expect(dueDateFromPaymentTerms('2026-11-22', 0)).toBe('2026-11-22');
  });

  it('adds the days, across a month and a year end', () => {
    expect(dueDateFromPaymentTerms('2026-11-22', 14)).toBe('2026-12-06');
    expect(dueDateFromPaymentTerms('2026-12-25', 30)).toBe('2027-01-24');
  });

  it('counts 29 February in a leap year', () => {
    expect(dueDateFromPaymentTerms('2028-02-22', 7)).toBe('2028-02-29');
  });

  it('works from an invoice date that carries a time', () => {
    expect(dueDateFromPaymentTerms('2026-03-27 00:00:00', 7)).toBe(
      '2026-04-03',
    );
  });
});

describe('reconcileInvoiceTerms', () => {
  it('sets the due date from the terms when none is given', () => {
    expect(
      reconcileInvoiceTerms({
        invoiceDate: '2026-11-22',
        paymentTermsDays: 30,
      }),
    ).toEqual({ dueDate: '2026-12-22', paymentTermsDays: 30 });
  });

  it('keeps the terms when the due date is the one they give', () => {
    expect(
      reconcileInvoiceTerms({
        invoiceDate: '2026-11-22',
        dueDate: '2026-11-29',
        paymentTermsDays: 7,
      }),
    ).toEqual({ dueDate: '2026-11-29', paymentTermsDays: 7 });
  });

  it('makes the terms Custom when the due date was changed by hand', () => {
    expect(
      reconcileInvoiceTerms({
        invoiceDate: '2026-11-22',
        dueDate: '2026-12-01',
        paymentTermsDays: 7,
      }),
    ).toEqual({ dueDate: '2026-12-01', paymentTermsDays: null });
  });

  it('keeps a given due date when there are no terms', () => {
    expect(
      reconcileInvoiceTerms({
        invoiceDate: '2026-11-22',
        dueDate: '2026-12-01',
        paymentTermsDays: null,
      }),
    ).toEqual({ dueDate: '2026-12-01', paymentTermsDays: null });
  });

  it('has no due date with neither terms nor a due date', () => {
    expect(
      reconcileInvoiceTerms({
        invoiceDate: '2026-11-22',
        paymentTermsDays: null,
      }),
    ).toEqual({ dueDate: null, paymentTermsDays: null });
  });
});

describe('describePaymentTerms', () => {
  it('prints on receipt and a number of days', () => {
    expect(describePaymentTerms(0)).toBe('Due on receipt');
    expect(describePaymentTerms(1)).toBe('Due within 1 day');
    expect(describePaymentTerms(14)).toBe('Due within 14 days');
  });

  it('prints nothing for Custom', () => {
    expect(describePaymentTerms(null)).toBe('');
  });
});
