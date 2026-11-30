import { StripePaymentService } from '../StripePayment/StripePaymentService';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { TenantModelProxy } from '../System/models/TenantBaseModel';
import { SaleInvoice } from '../SaleInvoices/models/SaleInvoice';
import { PaymentLinkResolver } from './PaymentLinkResolver.service';
import { getInvoiceStripeAccountId } from './payment-link.utils';
import { StripeInvoiceCheckoutSessionPOJO } from '../StripePayment/StripePayment.types';
import { ModelObject } from 'objection';
import { ConfigService } from '@nestjs/config';
import { toStripeMinorAmount } from '../StripePayment/stripe-amount';

@Injectable()
export class CreateInvoiceCheckoutSession {
  constructor(
    private readonly stripePaymentService: StripePaymentService,
    private readonly configService: ConfigService,

    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,

    private readonly paymentLinkResolver: PaymentLinkResolver,
  ) {}

  /**
   * Creates a new Stripe checkout session from the given sale invoice.
   * @param {number} saleInvoiceId - Sale invoice id.
   * @returns {Promise<StripeInvoiceCheckoutSessionPOJO>}
   */
  async createInvoiceCheckoutSession(
    publicPaymentLinkId: string,
  ): Promise<StripeInvoiceCheckoutSessionPOJO> {
    // Resolves the shared link and switches to the organisation owning it.
    const paymentLink =
      await this.paymentLinkResolver.resolveInvoiceLink(publicPaymentLinkId);

    // Retrieves the invoice from associated payment link.
    const invoice = await this.saleInvoiceModel()
      .query()
      .findById(paymentLink.resourceId)
      .withGraphFetched('paymentMethods.paymentIntegration')
      .throwIfNotFound();

    const stripeAccountId = getInvoiceStripeAccountId(invoice);
    const amount = this.checkoutAmount(invoice);
    if (!stripeAccountId) {
      throw new BadRequestException(
        'Online payment is not available for this invoice.',
      );
    }

    // Both outcomes return to the public invoice. Payment status remains
    // server-derived; a browser redirect must never mark an invoice as paid.
    const returnUrl = new URL(
      this.configService.getOrThrow<string>('app.baseUrl'),
    );
    if (
      !['https:', 'http:'].includes(returnUrl.protocol) ||
      returnUrl.username ||
      returnUrl.password
    ) {
      throw new Error(
        'Checkout requires an HTTP(S) application base URL without credentials.',
      );
    }
    returnUrl.pathname = `${returnUrl.pathname.replace(/\/+$/, '')}/payment/${encodeURIComponent(publicPaymentLinkId)}`;
    returnUrl.search = '';
    returnUrl.hash = '';

    // Creates checkout session for the given invoice.
    const session = await this.createCheckoutSession(
      invoice,
      amount,
      returnUrl.toString(),
      stripeAccountId,
      {
        tenantId: paymentLink.tenantId,
        paymentLinkId: paymentLink.id,
      },
    );
    // Do not hand out a checkout if a payment, credit or write-off changed the
    // balance while Stripe was creating it. This is not a lock on future edits.
    try {
      const current = await this.saleInvoiceModel()
        .query()
        .findById(paymentLink.resourceId)
        .withGraphFetched('paymentMethods.paymentIntegration')
        .throwIfNotFound();
      const currentAccount = getInvoiceStripeAccountId(current);
      if (
        this.checkoutAmount(current) !== amount ||
        current.currencyCode !== invoice.currencyCode ||
        currentAccount !== stripeAccountId
      ) {
        throw new ConflictException(
          'The invoice changed. Refresh it before paying.',
        );
      }
    } catch (error) {
      await this.stripePaymentService.stripe.checkout.sessions.expire(
        session.id,
        { stripeAccount: stripeAccountId },
      );
      throw error;
    }
    return {
      sessionId: session.id,
      publishableKey: this.configService.get('stripePayment.publishableKey'),
      redirectTo: session.url,
    };
  }

  private checkoutAmount(invoice: ModelObject<SaleInvoice>): number {
    if (!invoice.isDelivered || invoice.dueAmount <= 0) {
      throw new BadRequestException('This invoice has no payable balance.');
    }
    try {
      return toStripeMinorAmount(invoice.dueAmount, invoice.currencyCode);
    } catch {
      throw new BadRequestException(
        'The invoice balance cannot be paid in this currency.',
      );
    }
  }

  /**
   * Creates a new Stripe checkout session for the given sale invoice.
   * @param {ISaleInvoice} invoice - The sale invoice for which the checkout session is created.
   * @param {string} returnUrl - The public invoice URL for both checkout outcomes.
   * @param {string} stripeAccountId - The Stripe account ID associated with the payment method.
   * @returns {Promise<any>} - The created Stripe checkout session.
   */
  private createCheckoutSession(
    invoice: ModelObject<SaleInvoice>,
    amount: number,
    returnUrl: string,
    stripeAccountId: string,
    metadata: { tenantId: number; paymentLinkId: number },
  ) {
    const checkoutMetadata = {
      saleInvoiceId: String(invoice.id),
      resource: 'SaleInvoice',
      tenantId: String(metadata.tenantId),
      paymentLinkId: String(metadata.paymentLinkId),
      amountMinor: String(amount),
      currency: invoice.currencyCode.toUpperCase(),
    };

    return this.stripePaymentService.stripe.checkout.sessions.create(
      {
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: invoice.currencyCode,
              product_data: {
                name: invoice.invoiceNo,
              },
              unit_amount: amount,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        // Leave one minute for transit above Stripe's 30-minute minimum.
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
        success_url: returnUrl,
        cancel_url: returnUrl,
        metadata: checkoutMetadata,
        // The payment intent retains the immutable checkout values for
        // reconciliation if Stripe sends a later payment event.
        payment_intent_data: { metadata: checkoutMetadata },
      },
      { stripeAccount: stripeAccountId },
    );
  }
}
