import * as moment from 'moment';

/**
 * Payment terms: how long a customer has to pay an invoice, as a number of
 * days after the invoice date (0 is on receipt). `null` means the invoice has
 * no terms of its own: none were set, or its due date was changed by hand
 * (Custom).
 */
export type PaymentTermsDays = number | null;

/** The terms offered in the app: on receipt, 7, 14 and 30 days. */
export const PAYMENT_TERMS_PRESETS = [0, 7, 14, 30];

/** The longest terms accepted, the same limit a recurring profile has. */
export const MAX_PAYMENT_TERMS_DAYS = 365;

/** The settings key holding the organisation's default terms. */
export const PAYMENT_TERMS_SETTING = {
  group: 'sales_invoices',
  key: 'payment_terms_days',
};

/**
 * A stored or submitted value as terms: a whole number of days from 0 to
 * the maximum, otherwise none. A setting saved blank reads back as NaN.
 */
export const toPaymentTermsDays = (value: unknown): PaymentTermsDays => {
  if (value === null || value === undefined || value === '') return null;
  const days = Number(value);
  return Number.isInteger(days) && days >= 0 && days <= MAX_PAYMENT_TERMS_DAYS
    ? days
    : null;
};

/**
 * The terms a new invoice starts with: the customer's own, then the
 * organisation's, then none.
 */
export const resolveDefaultPaymentTerms = (
  customerDays: unknown,
  organisationDays: unknown,
): PaymentTermsDays => {
  return (
    toPaymentTermsDays(customerDays) ?? toPaymentTermsDays(organisationDays)
  );
};

/** The calendar date (YYYY-MM-DD) a date falls on, as invoices store it. */
export const toCalendarDate = (date: Date | string): string => {
  return moment(date).format('YYYY-MM-DD');
};

/** The due date the terms give an invoice dated `invoiceDate`. */
export const dueDateFromPaymentTerms = (
  invoiceDate: Date | string,
  days: number,
): string => {
  return moment(toCalendarDate(invoiceDate), 'YYYY-MM-DD')
    .add(days, 'days')
    .format('YYYY-MM-DD');
};

export interface InvoiceTermsInput {
  invoiceDate: Date | string;
  /** The due date sent with the invoice, if one was. */
  dueDate?: Date | string | null;
  /** The terms the invoice is made with. */
  paymentTermsDays: PaymentTermsDays;
}

export interface InvoiceTerms {
  /** Null when there are neither terms nor a due date to go on. */
  dueDate: string | null;
  paymentTermsDays: PaymentTermsDays;
}

/**
 * Settles an invoice's due date and the terms it stores. Without a due date
 * the terms set it. A due date the terms would not give was changed by hand,
 * so the invoice keeps that date and its terms become Custom.
 */
export const reconcileInvoiceTerms = ({
  invoiceDate,
  dueDate,
  paymentTermsDays,
}: InvoiceTermsInput): InvoiceTerms => {
  const given = dueDate ? toCalendarDate(dueDate) : null;

  if (paymentTermsDays === null) {
    return { dueDate: given, paymentTermsDays: null };
  }
  const fromTerms = dueDateFromPaymentTerms(invoiceDate, paymentTermsDays);

  if (!given || given === fromTerms) {
    return { dueDate: fromTerms, paymentTermsDays };
  }
  return { dueDate: given, paymentTermsDays: null };
};

/** What the invoice prints next to its due date. Empty for Custom. */
export const describePaymentTerms = (days: unknown): string => {
  const terms = toPaymentTermsDays(days);

  if (terms === null) return '';
  if (terms === 0) return 'Due on receipt';
  return `Due within ${terms} day${terms === 1 ? '' : 's'}`;
};
