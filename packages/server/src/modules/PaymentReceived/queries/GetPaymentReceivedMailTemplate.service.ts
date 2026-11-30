import {
  PaymentReceivedEmailTemplateProps,
  renderPaymentReceivedEmailTemplate,
} from '@bigcapital/email-components';
import { Injectable } from '@nestjs/common';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { GetPdfTemplateService } from '@/modules/PdfTemplate/queries/GetPdfTemplate.service';
import { GetPaymentReceivedService } from './GetPaymentReceived.service';
import { GetPaymentReceivedMailTemplateAttrsTransformer } from './GetPaymentReceivedMailTemplateAttrs.transformer';
import { BusinessEmailLogo } from '@/modules/MailNotification/BusinessEmailLogo.service';
import { RenderedBusinessEmail } from '@/modules/MailNotification/MailNotification.types';

@Injectable()
export class GetPaymentReceivedMailTemplate {
  constructor(
    private readonly getPaymentReceivedService: GetPaymentReceivedService,
    private readonly getBrandingTemplate: GetPdfTemplateService,
    private readonly transformer: TransformerInjectable,
    private readonly businessEmailLogo: BusinessEmailLogo,
  ) {}

  /**
   * Retrieves the mail template attributes of the given payment received.
   * @param {number} paymentReceivedId - Payment received id.
   * @returns {Promise<PaymentReceivedEmailTemplateProps>}
   */
  public async getMailTemplateAttributes(
    paymentReceivedId: number,
  ): Promise<PaymentReceivedEmailTemplateProps> {
    const paymentReceived =
      await this.getPaymentReceivedService.getPaymentReceive(paymentReceivedId);
    const brandingTemplate = await this.getBrandingTemplate.getPdfTemplate(
      paymentReceived.pdfTemplateId,
    );
    const mailTemplateAttributes = await this.transformer.transform(
      paymentReceived,
      new GetPaymentReceivedMailTemplateAttrsTransformer(),
      {
        paymentReceived,
        brandingTemplate,
      },
    );
    return mailTemplateAttributes;
  }

  /**
   * Retrieves the mail template html content.
   * @param {number} paymentReceivedId
   * @param {Partial<PaymentReceivedEmailTemplateProps>} overrideAttributes
   * @returns
   */
  public async getMailTemplate(
    paymentReceivedId: number,
    overrideAttributes?: Partial<PaymentReceivedEmailTemplateProps>,
  ): Promise<{ html: string } & RenderedBusinessEmail> {
    const mailTemplateAttributes =
      await this.getMailTemplateAttributes(paymentReceivedId);
    const mergedAttributes = {
      ...mailTemplateAttributes,
      ...overrideAttributes,
    };
    const { logoSrc, attachments } = await this.businessEmailLogo.embed(
      mergedAttributes.companyLogoUri,
    );
    const { html, text } = await renderPaymentReceivedEmailTemplate({
      ...mergedAttributes,
      companyLogoUri: logoSrc,
    });
    return { html, text, inlineAttachments: attachments };
  }
}
