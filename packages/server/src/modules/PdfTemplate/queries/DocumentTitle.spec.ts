import {
  renderCreditNotePaperTemplateHtml,
  renderEstimatePaperTemplateHtml,
  renderInvoicePaperTemplateHtml,
  renderPaymentReceivedPaperTemplateHtml,
  renderReceiptPaperTemplateHtml,
  resolveDocumentTitle,
  resolveInvoiceDocumentTitle,
} from '@bigcapital/pdf-templates';
import { GetOrganizationBrandingAttributesService } from './GetOrganizationBrandingAttributes.service';
import { SaleInvoicePdfTemplate } from '@/modules/SaleInvoices/queries/SaleInvoicePdfTemplate.service';

/** The heading a rendered paper template prints. */
const titleOf = (html: string) => html.match(/<h1[^>]*>([^<]*)<\/h1>/)?.[1];

describe('Document title', () => {
  describe('an invoice', () => {
    it('is titled "VAT Invoice" while the organisation is VAT registered', () => {
      expect(resolveInvoiceDocumentTitle('', true)).toBe('VAT Invoice');
      expect(
        titleOf(renderInvoicePaperTemplateHtml({ vatRegistered: true })),
      ).toBe('VAT Invoice');
    });

    it('is titled "Invoice" otherwise', () => {
      expect(resolveInvoiceDocumentTitle(undefined, false)).toBe('Invoice');
      expect(resolveInvoiceDocumentTitle(null, undefined)).toBe('Invoice');
      expect(titleOf(renderInvoicePaperTemplateHtml({}))).toBe('Invoice');
    });

    it('prints a typed title whether VAT registered or not', () => {
      expect(resolveInvoiceDocumentTitle('Tax Invoice', true)).toBe(
        'Tax Invoice',
      );
      expect(resolveInvoiceDocumentTitle('Tax Invoice', false)).toBe(
        'Tax Invoice',
      );
      expect(
        titleOf(
          renderInvoicePaperTemplateHtml({
            documentTitle: 'Tax Invoice',
            vatRegistered: true,
          }),
        ),
      ).toBe('Tax Invoice');
    });

    it('treats a title of only spaces as blank', () => {
      expect(resolveInvoiceDocumentTitle('   ', true)).toBe('VAT Invoice');
    });
  });

  it.each([
    ['quote', renderEstimatePaperTemplateHtml, 'Quote'],
    ['receipt', renderReceiptPaperTemplateHtml, 'Receipt'],
    ['credit note', renderCreditNotePaperTemplateHtml, 'Credit Note'],
    ['payment received', renderPaymentReceivedPaperTemplateHtml, 'Payment'],
  ])(
    'a %s prints its default title when blank and a typed title otherwise',
    (_name, render: (props: object) => string, defaultTitle) => {
      expect(titleOf(render({}))).toBe(defaultTitle);
      expect(titleOf(render({ documentTitle: '' }))).toBe(defaultTitle);
      expect(titleOf(render({ documentTitle: 'Our Title' }))).toBe('Our Title');
    },
  );

  it('keeps the typed title as typed, trimmed of spaces', () => {
    expect(resolveDocumentTitle('  Pro Forma  ', 'Invoice')).toBe('Pro Forma');
  });
});

describe('GetOrganizationBrandingAttributesService', () => {
  const brandingFor = (metadata: Record<string, unknown>) =>
    new GetOrganizationBrandingAttributesService(
      { getTenant: async () => ({ metadata }) } as any,
      { getPresignedUrl: async () => '' } as any,
      (async () => ({ get: () => undefined })) as any,
    ).execute();

  it('carries whether the organisation is VAT registered', async () => {
    expect((await brandingFor({ vatRegistered: true })).vatRegistered).toBe(
      true,
    );
    expect((await brandingFor({ vatRegistered: false })).vatRegistered).toBe(
      false,
    );
    expect((await brandingFor({})).vatRegistered).toBe(false);
  });
});

describe('SaleInvoicePdfTemplate', () => {
  const attributesFor = (
    templateAttributes: Record<string, unknown> | null,
    vatRegistered: boolean,
  ) =>
    new SaleInvoicePdfTemplate(
      {
        getPdfTemplate: async () =>
          templateAttributes && { attributes: templateAttributes },
      } as any,
      { execute: async () => ({ vatRegistered }) } as any,
    )
      .getInvoicePdfTemplate(templateAttributes ? 1 : undefined)
      .then(({ attributes }) => attributes as Record<string, unknown>);

  it('keeps the typed title stored on the template', async () => {
    const attributes = await attributesFor(
      { documentTitle: 'Tax Invoice' },
      true,
    );

    expect(attributes.documentTitle).toBe('Tax Invoice');
    expect(titleOf(renderInvoicePaperTemplateHtml(attributes))).toBe(
      'Tax Invoice',
    );
  });

  it.each([
    [true, 'VAT Invoice'],
    [false, 'Invoice'],
  ])(
    'prints the default title for VAT registered %s with no typed title',
    async (vatRegistered, title) => {
      for (const template of [null, {}, { documentTitle: '' }]) {
        const attributes = await attributesFor(template, vatRegistered);
        expect(titleOf(renderInvoicePaperTemplateHtml(attributes))).toBe(title);
      }
    },
  );
});
