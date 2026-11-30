import { Injectable } from '@nestjs/common';
import { SaleInvoicePdf } from '../SaleInvoices/queries/SaleInvoicePdf.service';
import { PaymentLinkResolver } from './PaymentLinkResolver.service';
@Injectable()
export class GetPaymentLinkInvoicePdf {
  constructor(
    private readonly getSaleInvoicePdfService: SaleInvoicePdf,
    private readonly paymentLinkResolver: PaymentLinkResolver,
  ) {}

  /**
   * Retrieves the sale invoice PDF of the given payment link id.
   * @param {number} paymentLinkId
   * @returns {Promise<Buffer, string>}
   */
  async getPaymentLinkInvoicePdf(
    paymentLinkId: string,
  ): Promise<[Buffer, string]> {
    const paymentLink =
      await this.paymentLinkResolver.resolveInvoiceLink(paymentLinkId);

    return this.getSaleInvoicePdfService.getSaleInvoicePdf(
      paymentLink.resourceId,
    );
  }
}
