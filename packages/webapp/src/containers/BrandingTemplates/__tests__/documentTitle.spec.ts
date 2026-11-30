import { describe, expect, it } from 'vitest';
import {
  DefaultDocumentTitles,
  getInvoiceDefaultTitle,
  resolveDocumentTitle,
  resolveInvoiceDocumentTitle,
} from '../documentTitle';

describe('document title', () => {
  describe('an invoice', () => {
    it('defaults to "VAT Invoice" while the organisation is VAT registered', () => {
      expect(getInvoiceDefaultTitle(true)).toBe('VAT Invoice');
      expect(resolveInvoiceDocumentTitle('', true)).toBe('VAT Invoice');
    });

    it('defaults to "Invoice" otherwise', () => {
      expect(getInvoiceDefaultTitle(false)).toBe('Invoice');
      expect(resolveInvoiceDocumentTitle(undefined, undefined)).toBe('Invoice');
      expect(resolveInvoiceDocumentTitle(null, false)).toBe('Invoice');
    });

    it('prints a typed title whether VAT registered or not', () => {
      expect(resolveInvoiceDocumentTitle('Tax Invoice', true)).toBe(
        'Tax Invoice',
      );
      expect(resolveInvoiceDocumentTitle('Tax Invoice', false)).toBe(
        'Tax Invoice',
      );
    });

    it('treats a title of only spaces as blank', () => {
      expect(resolveInvoiceDocumentTitle('   ', true)).toBe('VAT Invoice');
    });
  });

  it.each([
    [DefaultDocumentTitles.Quote, 'Quote'],
    [DefaultDocumentTitles.Receipt, 'Receipt'],
    [DefaultDocumentTitles.CreditNote, 'Credit Note'],
    [DefaultDocumentTitles.PaymentReceived, 'Payment'],
  ])(
    'prints %s when blank, and the typed title otherwise',
    (defaultTitle, expected) => {
      expect(resolveDocumentTitle('', defaultTitle)).toBe(expected);
      expect(resolveDocumentTitle(undefined, defaultTitle)).toBe(expected);
      expect(resolveDocumentTitle('Our Title', defaultTitle)).toBe('Our Title');
    },
  );
});
