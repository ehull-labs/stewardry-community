/**
 * Payment terms: how long a customer has to pay an invoice, in days after the
 * invoice date (0 is on receipt). See GLOSSARY.md, "Payment terms".
 *
 * Form fields hold them as a string: the number of days, `CUSTOM` on an
 * invoice whose due date was set by hand, and `NO_TERMS` ('') on a customer
 * or organisation without default terms.
 */

/** The terms offered in the app: on receipt, 7, 14 and 30 days. */
export const PAYMENT_TERMS_PRESETS = [0, 7, 14, 30];

/** The longest terms the server accepts. */
export const MAX_PAYMENT_TERMS_DAYS = 365;

export const CUSTOM_PAYMENT_TERMS = 'custom';
export const NO_PAYMENT_TERMS = '';

/** Terms as a number of days, or null for none (or Custom). */
export function toPaymentTermsDays(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const days = Number(value);
  return Number.isInteger(days) && days >= 0 && days <= MAX_PAYMENT_TERMS_DAYS
    ? days
    : null;
}

/**
 * The terms a new invoice starts with: the customer's own, then the
 * organisation's, then none.
 */
export function resolveDefaultPaymentTerms(
  customerDays: unknown,
  organisationDays: unknown,
): number | null {
  return (
    toPaymentTermsDays(customerDays) ?? toPaymentTermsDays(organisationDays)
  );
}

/** An invoice form's terms field value for the given days. */
export function invoiceTermsFieldValue(days: number | null): string {
  return days === null ? CUSTOM_PAYMENT_TERMS : String(days);
}

/** The YYYY-MM-DD date `days` after `date`, with no time zone in the way. */
export function addDaysToDate(date: string, days: number): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The due date the terms field gives, or null for Custom. */
export function dueDateFromTerms(
  invoiceDate: string | null | undefined,
  terms: string,
): string | null {
  const days = toPaymentTermsDays(terms);
  if (!invoiceDate || days === null || terms === CUSTOM_PAYMENT_TERMS) {
    return null;
  }
  return addDaysToDate(invoiceDate, days);
}

export interface InvoiceTermsState {
  invoiceDate: string;
  dueDate: string;
  paymentTerms: string;
}

/**
 * Keeps an invoice form's due date and terms in step after a change: a new
 * invoice date or new terms move the due date, and a due date changed by hand
 * makes the terms Custom. Returns the fields to change, if any.
 */
export function syncInvoiceTerms(
  previous: InvoiceTermsState,
  next: InvoiceTermsState,
): Partial<InvoiceTermsState> {
  const termsOrDateChanged =
    previous.invoiceDate !== next.invoiceDate ||
    previous.paymentTerms !== next.paymentTerms;

  const fromTerms = dueDateFromTerms(next.invoiceDate, next.paymentTerms);

  if (termsOrDateChanged) {
    return fromTerms && fromTerms !== next.dueDate
      ? { dueDate: fromTerms }
      : {};
  }
  if (
    previous.dueDate !== next.dueDate &&
    fromTerms &&
    fromTerms !== next.dueDate
  ) {
    return { paymentTerms: CUSTOM_PAYMENT_TERMS };
  }
  return {};
}

/** The days options for a terms select, keeping a non-preset current value. */
export function paymentTermsDaysOptions(current?: unknown): number[] {
  const days = toPaymentTermsDays(current);
  return days === null || PAYMENT_TERMS_PRESETS.includes(days)
    ? PAYMENT_TERMS_PRESETS
    : [...PAYMENT_TERMS_PRESETS, days].sort((a, b) => a - b);
}
