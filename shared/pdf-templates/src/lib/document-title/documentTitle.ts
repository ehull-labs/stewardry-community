/**
 * The document title is the heading printed on a document, set per template
 * (GLOSSARY.md). A template stores it as `documentTitle` in its attributes;
 * left blank, the document prints its default title.
 */
export const DefaultDocumentTitles = {
  Invoice: 'Invoice',
  VatInvoice: 'VAT Invoice',
  Quote: 'Quote',
  Receipt: 'Receipt',
  CreditNote: 'Credit Note',
  PaymentReceived: 'Payment',
} as const;

/**
 * The title a document prints: the template's typed title, or the default
 * when the title is blank.
 * @param {string | null | undefined} documentTitle - The title typed on the template.
 * @param {string} defaultTitle - The document's default title.
 * @returns {string}
 */
export const resolveDocumentTitle = (
  documentTitle: string | null | undefined,
  defaultTitle: string
): string => {
  const typedTitle = typeof documentTitle === 'string' ? documentTitle.trim() : '';
  return typedTitle || defaultTitle;
};

/**
 * An invoice's default title: "VAT Invoice" while the business is VAT
 * registered, otherwise "Invoice".
 * @param {boolean | null | undefined} vatRegistered - Whether the organisation is VAT registered.
 * @returns {string}
 */
export const getInvoiceDefaultTitle = (
  vatRegistered: boolean | null | undefined
): string =>
  vatRegistered ? DefaultDocumentTitles.VatInvoice : DefaultDocumentTitles.Invoice;

/**
 * The title an invoice prints: the typed title, or the default for the
 * organisation's VAT registration.
 * @param {string | null | undefined} documentTitle - The title typed on the template.
 * @param {boolean | null | undefined} vatRegistered - Whether the organisation is VAT registered.
 * @returns {string}
 */
export const resolveInvoiceDocumentTitle = (
  documentTitle: string | null | undefined,
  vatRegistered: boolean | null | undefined
): string =>
  resolveDocumentTitle(documentTitle, getInvoiceDefaultTitle(vatRegistered));
