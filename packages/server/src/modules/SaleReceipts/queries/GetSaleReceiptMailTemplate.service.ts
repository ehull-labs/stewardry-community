import {
  ReceiptEmailTemplateProps,
  renderReceiptEmailTemplate,
} from '@bigcapital/email-components';
import { Injectable } from '@nestjs/common';
import { GetSaleReceipt } from './GetSaleReceipt.service';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { GetPdfTemplateService } from '@/modules/PdfTemplate/queries/GetPdfTemplate.service';
import { GetSaleReceiptMailTemplateAttributesTransformer } from './GetSaleReceiptMailTemplate.transformer';
import { BusinessEmailLogo } from '@/modules/MailNotification/BusinessEmailLogo.service';
import { RenderedBusinessEmail } from '@/modules/MailNotification/MailNotification.types';

@Injectable()
export class GetSaleReceiptMailTemplateService {
  constructor(
    private readonly getReceiptService: GetSaleReceipt,
    private readonly transformer: TransformerInjectable,
    private readonly getBrandingTemplate: GetPdfTemplateService,
    private readonly businessEmailLogo: BusinessEmailLogo,
  ) {}

  /**
   * Retrieves the mail template attributes of the given estimate.
   * Estimate template attributes are composed of the estimate and branding template attributes.
   * @param {number} receiptId - Receipt id.
   * @returns {Promise<EstimatePaymentEmailProps>}
   */
  public async getMailTemplateAttributes(
    receiptId: number,
  ): Promise<ReceiptEmailTemplateProps> {
    const receipt = await this.getReceiptService.getSaleReceipt(receiptId);
    const brandingTemplate = await this.getBrandingTemplate.getPdfTemplate(
      receipt.pdfTemplateId,
    );
    const mailTemplateAttributes = await this.transformer.transform(
      receipt,
      new GetSaleReceiptMailTemplateAttributesTransformer(),
      {
        receipt,
        brandingTemplate,
      },
    );
    return mailTemplateAttributes;
  }

  /**
   * Retrieves the mail template html content.
   * @param {number} receiptId
   * @param overrideAttributes
   * @returns
   */
  public async getMailTemplate(
    receiptId: number,
    overrideAttributes?: Partial<any>,
  ): Promise<{ html: string } & RenderedBusinessEmail> {
    const attributes = await this.getMailTemplateAttributes(receiptId);
    const mergedAttributes = {
      ...attributes,
      ...overrideAttributes,
    };
    const { logoSrc, attachments } = await this.businessEmailLogo.embed(
      mergedAttributes.companyLogoUri,
    );
    const { html, text } = await renderReceiptEmailTemplate({
      ...mergedAttributes,
      companyLogoUri: logoSrc,
    });
    return { html, text, inlineAttachments: attachments };
  }
}
