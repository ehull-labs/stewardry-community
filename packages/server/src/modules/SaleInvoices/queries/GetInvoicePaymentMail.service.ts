import {
  InvoicePaymentEmailProps,
  renderInvoicePaymentEmail,
} from '@bigcapital/email-components';
import { GetSaleInvoice } from './GetSaleInvoice.service';
import { GetPdfTemplateService } from '@/modules/PdfTemplate/queries/GetPdfTemplate.service';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { GetInvoicePaymentMailAttributesTransformer } from './GetInvoicePaymentMailAttributes.transformer';
import { Injectable } from '@nestjs/common';
import { BusinessEmailLogo } from '@/modules/MailNotification/BusinessEmailLogo.service';
import { RenderedBusinessEmail } from '@/modules/MailNotification/MailNotification.types';

@Injectable()
export class GetInvoicePaymentMail {
  constructor(
    private readonly getSaleInvoiceService: GetSaleInvoice,
    private readonly getBrandingTemplate: GetPdfTemplateService,
    private readonly transformer: TransformerInjectable,
    private readonly businessEmailLogo: BusinessEmailLogo,
  ) {}

  /**
   * Retrieves the mail template attributes of the given invoice.
   * Invoice template attributes are composed of the invoice and branding template attributes.
   * @param {number} invoiceId - Invoice id.
   */
  public async getMailTemplateAttributes(invoiceId: number) {
    const invoice = await this.getSaleInvoiceService.getSaleInvoice(invoiceId);
    const brandingTemplate = await this.getBrandingTemplate.getPdfTemplate(
      invoice.pdfTemplateId,
    );
    const mailTemplateAttributes = await this.transformer.transform(
      invoice,
      new GetInvoicePaymentMailAttributesTransformer(),
      {
        invoice,
        brandingTemplate,
      },
    );
    return mailTemplateAttributes;
  }

  /**
   * Renders the invoice email: HTML, plain text, and the business logo as an
   * inline attachment (or the business name as a wordmark without one).
   * @param {number} invoiceId - Sale invoice id.
   */
  public async getMailTemplate(
    invoiceId: number,
    overrideAttributes?: Partial<InvoicePaymentEmailProps>,
  ): Promise<{ html: string } & RenderedBusinessEmail> {
    const attributes = await this.getMailTemplateAttributes(invoiceId);
    const mergedAttributes = { ...attributes, ...overrideAttributes };
    const { logoSrc, attachments } = await this.businessEmailLogo.embed(
      mergedAttributes.companyLogoUri,
    );
    const { html, text } = await renderInvoicePaymentEmail({
      ...mergedAttributes,
      companyLogoUri: logoSrc,
    });
    return { html, text, inlineAttachments: attachments };
  }
}
