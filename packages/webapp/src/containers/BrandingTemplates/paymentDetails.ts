/**
 * Payment details are the business's bank account details printed on its
 * invoices so customers can pay by bank transfer (GLOSSARY.md).
 *
 * The Customize previews are copies of the shared/pdf-templates papers, so this
 * mirrors shared/pdf-templates/src/lib/payment-details/paymentDetails.ts, which
 * the server prints the PDFs with. Change both together.
 */
export interface PaymentDetails {
  accountName?: string | null;
  /** Six digits, stored without hyphens. */
  sortCode?: string | null;
  /** Eight digits. */
  accountNumber?: string | null;
  /** Blank quotes the invoice number. */
  reference?: string | null;
}

/** Payment details as a document prints them. */
export interface PrintedPaymentDetails {
  accountName: string;
  /** As printed: 00-00-00. */
  sortCode: string;
  accountNumber: string;
  reference: string;
}

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/**
 * A sort code as printed, 00-00-00. A value that is not six digits is printed
 * as it was given.
 * @param {string | null | undefined} sortCode
 * @returns {string}
 */
export const formatSortCode = (sortCode: string | null | undefined): string => {
  const given = text(sortCode);
  const digits = given.replace(/[\s-]/g, '');
  return /^\d{6}$/.test(digits)
    ? `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4, 6)}`
    : given;
};

/**
 * Whether the payment details are filled in: account name, sort code and
 * account number. The reference is optional.
 * @param {PaymentDetails | null | undefined} details
 * @returns {boolean}
 */
export const isPaymentDetailsFilled = (
  details: PaymentDetails | null | undefined,
): boolean =>
  !!details &&
  !!text(details.accountName) &&
  !!text(details.sortCode) &&
  !!text(details.accountNumber);

/**
 * The payment details a document prints, or null when they are not filled in.
 * The reference is the one set, else the invoice number.
 * @param {PaymentDetails | null | undefined} details
 * @param {string | null | undefined} invoiceNumber
 * @returns {PrintedPaymentDetails | null}
 */
export const resolvePaymentDetails = (
  details: PaymentDetails | null | undefined,
  invoiceNumber?: string | null,
): PrintedPaymentDetails | null => {
  if (!details || !isPaymentDetailsFilled(details)) return null;
  return {
    accountName: text(details.accountName),
    sortCode: formatSortCode(details.sortCode),
    accountNumber: text(details.accountNumber),
    reference: text(details.reference) || text(invoiceNumber),
  };
};

/** A sort code as typed, without spaces or hyphens: what is saved. */
export const normaliseSortCode = (value: string | null | undefined): string =>
  text(value).replace(/[\s-]/g, '');

/** An account number as typed, without spaces: what is saved. */
export const normaliseAccountNumber = (
  value: string | null | undefined,
): string => text(value).replace(/\s/g, '');
