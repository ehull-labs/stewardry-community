import { renderInvoicePaperTemplateHtml } from '@bigcapital/pdf-templates';
import {
  invoicePaymentDetails,
  isValidAccountNumber,
  isValidSortCode,
  normaliseAccountNumber,
  normaliseSortCode,
  paymentDetailsFromSettings,
} from './PaymentDetails';
import { SettingsOptions } from '@/constants/metable-options';
import { SaveSettingsService } from '@/modules/Settings/commands/SaveSettings.service';
import { SaleInvoicePdfTemplate } from './queries/SaleInvoicePdfTemplate.service';
import { GetOrganizationBrandingAttributesService } from '@/modules/PdfTemplate/queries/GetOrganizationBrandingAttributes.service';
import { MetableConfig } from '@/modules/Metable/MetableConfig';

const filled = {
  accountName: 'Smith Plumbing',
  sortCode: '123456',
  accountNumber: '12345678',
  reference: '',
};

const settingsOf =
  (values: Record<string, unknown>) =>
  (key: string): unknown =>
    values[key];

describe('Payment details', () => {
  describe('from invoice settings', () => {
    it('reads the account name, sort code, account number and reference', () => {
      expect(
        paymentDetailsFromSettings(
          settingsOf({
            payment_account_name: 'Smith Plumbing',
            payment_sort_code: '12-34-56',
            payment_account_number: '12345678',
            payment_reference: 'SMITH',
          }),
        ),
      ).toEqual({ ...filled, reference: 'SMITH' });
    });

    it('is absent until the name, sort code and account number are all filled in', () => {
      expect(paymentDetailsFromSettings(settingsOf({}))).toBeNull();
      expect(
        paymentDetailsFromSettings(
          settingsOf({
            payment_account_name: 'Smith Plumbing',
            payment_sort_code: '123456',
          }),
        ),
      ).toBeNull();
    });
  });

  describe('on an invoice', () => {
    it('quotes the invoice number as the reference by default', () => {
      expect(invoicePaymentDetails(filled, 'INV-0042')).toEqual({
        accountName: 'Smith Plumbing',
        sortCode: '12-34-56',
        accountNumber: '12345678',
        reference: 'INV-0042',
      });
    });

    it('quotes the reference set instead of the invoice number', () => {
      expect(
        invoicePaymentDetails({ ...filled, reference: 'SMITH' }, 'INV-0042')
          ?.reference,
      ).toBe('SMITH');
    });

    it('is absent when the template hides it', () => {
      expect(invoicePaymentDetails(filled, 'INV-0042', false)).toBeNull();
    });

    it('is absent when not filled in', () => {
      expect(invoicePaymentDetails(null, 'INV-0042')).toBeNull();
    });
  });

  describe('validation', () => {
    it('takes a sort code of six digits, with or without hyphens and spaces', () => {
      expect(normaliseSortCode('12-34-56')).toBe('123456');
      expect(normaliseSortCode(' 12 34 56 ')).toBe('123456');
      expect(isValidSortCode('123456')).toBe(true);
      expect(isValidSortCode('12345')).toBe(false);
      expect(isValidSortCode('1234567')).toBe(false);
      expect(isValidSortCode('12345a')).toBe(false);
    });

    it('takes an account number of eight digits', () => {
      expect(normaliseAccountNumber('1234 5678')).toBe('12345678');
      expect(isValidAccountNumber('01234567')).toBe(true);
      expect(isValidAccountNumber('1234567')).toBe(false);
      expect(isValidAccountNumber('123456789')).toBe(false);
    });

    it('takes blank to clear them', () => {
      expect(isValidSortCode('')).toBe(true);
      expect(isValidAccountNumber('')).toBe(true);
    });

    describe('saving the settings', () => {
      const saveWith = (value: string, key = 'payment_sort_code') => {
        const set = jest.fn();
        const store = {
          config: new MetableConfig(SettingsOptions),
          set,
          save: jest.fn(),
        };
        const service = new SaveSettingsService(
          (async () => store) as any,
          { emitAsync: async () => [] } as any,
        );
        return {
          set,
          save: service.saveSettings({
            options: [{ group: 'sales_invoices', key, value }],
          }),
        };
      };

      it('stores a sort code as its six digits', async () => {
        const { set, save } = saveWith('12-34-56');
        await save;
        expect(set).toHaveBeenCalledWith(
          expect.objectContaining({ value: '123456' }),
        );
      });

      it('refuses a sort code that is not six digits', async () => {
        const { set, save } = saveWith('12-34-5');
        await expect(save).rejects.toMatchObject({
          errorType: 'SETTING_VALUE_INVALID',
        });
        expect(set).not.toHaveBeenCalled();
      });

      it('refuses an account number that is not eight digits', async () => {
        await expect(
          saveWith('1234567', 'payment_account_number').save,
        ).rejects.toMatchObject({ errorType: 'SETTING_VALUE_INVALID' });
      });
    });
  });

  describe('the invoice template', () => {
    const attributesFor = async (
      templateAttributes: Record<string, unknown> | null,
      paymentDetails: unknown,
    ) => {
      const { attributes } = await new SaleInvoicePdfTemplate(
        {
          getPdfTemplate: async () =>
            templateAttributes && { attributes: templateAttributes },
        } as any,
        { execute: async () => ({ paymentDetails }) } as any,
      ).getInvoicePdfTemplate(templateAttributes ? 1 : undefined);
      return attributes as Record<string, any>;
    };
    const print = (attributes: Record<string, any>, invoiceNo: string) =>
      renderInvoicePaperTemplateHtml({
        ...attributes,
        invoiceNumber: invoiceNo,
        paymentDetails: invoicePaymentDetails(
          attributes.paymentDetails,
          invoiceNo,
          attributes.showPaymentDetails,
        ),
      });

    it('prints the payment details by default once filled in', async () => {
      for (const template of [null, {}]) {
        const html = print(await attributesFor(template, filled), 'INV-0042');
        expect(html).toContain('Payment details');
        expect(html).toContain('12-34-56');
        expect(html).toContain('12345678');
        expect(html).toMatch(/Reference<\/div><div[^>]*>INV-0042/);
      }
    });

    it('prints none when the template toggle is off', async () => {
      const html = print(
        await attributesFor({ showPaymentDetails: false }, filled),
        'INV-0042',
      );
      expect(html).not.toContain('Payment details');
      expect(html).not.toContain('12-34-56');
    });

    it('prints none when they are not filled in', async () => {
      const html = print(await attributesFor({}, null), 'INV-0042');
      expect(html).not.toContain('Payment details');
    });

    it('prints only the organisation’s details, never ones stored on a template', async () => {
      const attributes = await attributesFor(
        { paymentDetails: { ...filled, accountNumber: '99999999' } },
        filled,
      );
      expect(attributes.paymentDetails.accountNumber).toBe('12345678');
    });
  });

  describe('branding attributes', () => {
    const brandingFor = (
      metadata: Record<string, unknown>,
      settings: Record<string, unknown> = {},
    ) =>
      new GetOrganizationBrandingAttributesService(
        { getTenant: async () => ({ metadata }) } as any,
        { getPresignedUrl: async () => '' } as any,
        (async () => ({ get: ({ key }) => settings[key] })) as any,
      ).execute();

    it('carry the organisation’s payment details', async () => {
      const branding = await brandingFor(
        {},
        {
          payment_account_name: 'Smith Plumbing',
          payment_sort_code: '123456',
          payment_account_number: '12345678',
        },
      );
      expect(branding.paymentDetails).toEqual(filled);
    });

    it('carry none until they are filled in', async () => {
      expect((await brandingFor({})).paymentDetails).toBeNull();
    });

    it('name the business "legal name trading as trading name"', async () => {
      const branding = await brandingFor({
        documentName: 'Jane Smith trading as Smith Plumbing',
      });
      expect(branding.companyName).toBe('Jane Smith trading as Smith Plumbing');
    });
  });
});
