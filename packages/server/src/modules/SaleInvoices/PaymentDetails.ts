import {
  PrintedPaymentDetails,
  isPaymentDetailsFilled,
  resolvePaymentDetails,
} from '@bigcapital/pdf-templates';

/**
 * Payment details (GLOSSARY.md): the business's bank account details printed
 * on its invoices so customers can pay by bank transfer. There is one set per
 * organisation, kept in invoice settings; a blank reference quotes the
 * invoice number.
 */
export interface OrganisationPaymentDetails {
  accountName: string;
  /** Six digits, without hyphens. */
  sortCode: string;
  /** Eight digits. */
  accountNumber: string;
  /** Blank quotes the invoice number. */
  reference: string;
}

/** The settings keys holding the payment details, in `sales_invoices`. */
export const PAYMENT_DETAILS_SETTINGS = {
  group: 'sales_invoices',
  keys: {
    accountName: 'payment_account_name',
    sortCode: 'payment_sort_code',
    accountNumber: 'payment_account_number',
    reference: 'payment_reference',
  },
} as const;

const text = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value).trim();

/** A sort code as stored: its digits, with spaces and hyphens dropped. */
export const normaliseSortCode = (value: unknown): string =>
  text(value).replace(/[\s-]/g, '');

/** An account number as stored: its digits, with spaces dropped. */
export const normaliseAccountNumber = (value: unknown): string =>
  text(value).replace(/\s/g, '');

/** A UK sort code is six digits; blank clears it. */
export const isValidSortCode = (value: string): boolean =>
  value === '' || /^\d{6}$/.test(value);

/** A UK account number is eight digits; blank clears it. */
export const isValidAccountNumber = (value: string): boolean =>
  value === '' || /^\d{8}$/.test(value);

/**
 * The organisation's payment details from its settings, or null until the
 * account name, sort code and account number are all filled in.
 * @param {(key: string) => unknown} getSetting - Reads a `sales_invoices` setting.
 * @returns {OrganisationPaymentDetails | null}
 */
export const paymentDetailsFromSettings = (
  getSetting: (key: string) => unknown,
): OrganisationPaymentDetails | null => {
  const { keys } = PAYMENT_DETAILS_SETTINGS;
  const details: OrganisationPaymentDetails = {
    accountName: text(getSetting(keys.accountName)),
    sortCode: normaliseSortCode(getSetting(keys.sortCode)),
    accountNumber: normaliseAccountNumber(getSetting(keys.accountNumber)),
    reference: text(getSetting(keys.reference)),
  };
  return isPaymentDetailsFilled(details) ? details : null;
};

/**
 * The payment details an invoice prints: null when they are not filled in or
 * the template hides them. The reference defaults to the invoice number.
 * @param {OrganisationPaymentDetails | null | undefined} details
 * @param {string} invoiceNo
 * @param {boolean} [shown=true] - The template's show payment details toggle.
 * @returns {PrintedPaymentDetails | null}
 */
export const invoicePaymentDetails = (
  details: OrganisationPaymentDetails | null | undefined,
  invoiceNo: string,
  shown: boolean = true,
): PrintedPaymentDetails | null =>
  shown === false ? null : resolvePaymentDetails(details, invoiceNo);
