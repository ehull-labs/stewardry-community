import { Inject, Injectable } from '@nestjs/common';
import { TenantModelProxy } from '../System/models/TenantBaseModel';
import { SaleInvoice } from '../SaleInvoices/models/SaleInvoice';
import { TransformerInjectable } from '../Transformer/TransformerInjectable.service';
import { PaymentLinkResolver } from './PaymentLinkResolver.service';
import { GetInvoicePaymentLinkMetaTransformer } from '../SaleInvoices/queries/GetInvoicePaymentLink.transformer';
import { SaleInvoicePdf } from '../SaleInvoices/queries/SaleInvoicePdf.service';

@Injectable()
export class GetInvoicePaymentLinkMetadata {
  constructor(
    private readonly transformer: TransformerInjectable,
    private readonly paymentLinkResolver: PaymentLinkResolver,
    private readonly saleInvoicePdf: SaleInvoicePdf,

    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,
  ) {}

  /**
   * Retrieves the invoice sharable link meta of the link id.
   * @param {string} linkId - Link id.
   */
  async getInvoicePaymentLinkMeta(linkId: string) {
    const paymentLink =
      await this.paymentLinkResolver.resolveInvoiceLink(linkId);

    const invoice = await this.saleInvoiceModel()
      .query()
      .findById(paymentLink.resourceId)
      .withGraphFetched('entries.item')
      .withGraphFetched('customer')
      .withGraphFetched('taxes.taxRate')
      .withGraphFetched('paymentMethods.paymentIntegration')
      .withGraphFetched('pdfTemplate')
      .throwIfNotFound();

    // The payment details the invoice's PDF prints, for the invoice preview.
    const paymentDetails = await this.saleInvoicePdf.getInvoicePaymentDetails(
      invoice.id,
    );
    return this.transformer.transform(
      invoice,
      new GetInvoicePaymentLinkMetaTransformer(),
      { paymentDetails },
    );
  }
}
