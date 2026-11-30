import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ClsService } from 'nestjs-cls';
import { CreatePaymentReceiveStripePayment } from '../CreatePaymentReceivedStripePayment';
import {
  StripeCheckoutSessionCompletedEventPayload,
  StripeWebhookEventPayload,
} from '../StripePayment.types';
import { events } from '@/common/events/events';
import { PaymentIntegration } from '../models/PaymentIntegration.model';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { fromStripeMinorAmount } from '../stripe-amount';
import { stripeAccountStatus } from '../StripeAccountStatus';
import { BadRequestException } from '@nestjs/common';

@Injectable()
export class StripeWebhooksSubscriber {
  constructor(
    private readonly createPaymentReceiveStripePayment: CreatePaymentReceiveStripePayment,
    private readonly clsService: ClsService,

    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,

    @Inject(PaymentIntegration.name)
    private readonly paymentIntegrationModel: TenantModelProxy<
      typeof PaymentIntegration
    >,

    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,
  ) {}

  /**
   * Handles the checkout session completed webhook event.
   * @param {StripeCheckoutSessionCompletedEventPayload} payload -
   */
  // Errors reach the webhook controller, so Stripe gets a non-2xx and retries
  // instead of a payment being logged and lost.
  @OnEvent(events.stripeWebhooks.onCheckoutSessionCompleted, {
    suppressErrors: false,
  })
  async handleCheckoutSessionCompleted({
    event,
  }: StripeCheckoutSessionCompletedEventPayload) {
    const { metadata } = event.data.object;
    if (!metadata) {
      throw new BadRequestException('Stripe checkout metadata is missing.');
    }
    // Card payments settle at checkout. An unpaid session (an asynchronous
    // method still clearing) must not be booked as money received.
    if (event.data.object.payment_status !== 'paid') {
      return;
    }
    const tenantId = parseInt(metadata.tenantId, 10);
    const saleInvoiceId = parseInt(metadata.saleInvoiceId, 10);
    const amount = event.data.object.amount_total;
    const currencyCode = event.data.object.currency?.toUpperCase();
    const expectedAmount = Number(metadata.amountMinor);

    if (
      !Number.isSafeInteger(tenantId) ||
      tenantId <= 0 ||
      !Number.isSafeInteger(saleInvoiceId) ||
      saleInvoiceId <= 0 ||
      !currencyCode ||
      !Number.isSafeInteger(amount) ||
      amount <= 0
    ) {
      throw new BadRequestException('Stripe checkout data is invalid.');
    }
    // New sessions carry an immutable amount and currency. Sessions created
    // before this release omit it, so retain safe legacy handling below.
    if (
      metadata.amountMinor !== undefined &&
      (expectedAmount !== amount ||
        metadata.currency?.toUpperCase() !== currencyCode)
    ) {
      throw new BadRequestException(
        'Stripe checkout amount does not match its session.',
      );
    }

    let paidAmount: number;
    try {
      paidAmount = fromStripeMinorAmount(amount, currencyCode);
    } catch {
      throw new BadRequestException('Stripe checkout amount is invalid.');
    }
    const stripePintentId =
      typeof event.data.object.payment_intent === 'string'
        ? event.data.object.payment_intent
        : event.data.object.id;
    if (!stripePintentId) {
      throw new BadRequestException(
        'Stripe checkout payment identifier is missing.',
      );
    }

    const tenant = await this.tenantModel
      .query()
      .findOne({ id: tenantId })
      .throwIfNotFound();

    this.clsService.set('organizationId', tenant.organizationId);

    // Only the organisation's own connected Stripe account may pay its
    // invoices: any account on the platform can create a checkout session
    // carrying another organisation's ids in its metadata.
    const integration = event.account
      ? await this.paymentIntegrationModel()
          .query()
          .findOne({ service: 'Stripe', accountId: event.account })
      : null;
    if (!integration) {
      throw new BadRequestException(
        'Stripe checkout came from an account not connected to this organisation.',
      );
    }

    // The payment is recorded as one of the organisation's active members,
    // its owner first. Membership lives in user_tenants: users.tenant_id only
    // names the workspace someone signed up with.
    const memberships = await this.userTenantModel
      .query()
      .where({ tenantId: tenant.id, active: true })
      .withGraphFetched('user')
      .orderByRaw("role = 'owner' DESC, id ASC");
    const membership = memberships.find(
      (row: any) => row.user && row.user.active !== false,
    );
    if (!membership) {
      throw new BadRequestException(
        'The organisation has no active member to record the payment.',
      );
    }
    this.clsService.set('userId', membership.userId);

    // Creates an idempotent payment received transaction. It applies only the
    // live invoice balance; any paid remainder is retained as customer credit.
    await this.createPaymentReceiveStripePayment.createPaymentReceived(
      saleInvoiceId,
      paidAmount,
      currencyCode,
      stripePintentId,
    );
  }

  /**
   * Keeps a connected account's status current: whether it can take card
   * payments and pay out. Accounts we create carry the organisation in their
   * metadata; an account without it (connected through the old OAuth flow)
   * is refreshed when the business opens payment settings instead.
   * @param {StripeWebhookEventPayload}
   */
  @OnEvent(events.stripeWebhooks.onAccountUpdated, { suppressErrors: false })
  async handleAccountUpdated({ event }: StripeWebhookEventPayload) {
    const account = event.data.object;
    const organizationId = account?.metadata?.organizationId;
    const accountId = event.account || account?.id;

    if (!organizationId || !accountId) return;

    const tenant = await this.tenantModel
      .query()
      .findOne({ organizationId })
      .throwIfNotFound();
    this.clsService.set('organizationId', tenant.organizationId);

    await this.paymentIntegrationModel()
      .query()
      .where({ service: 'Stripe', accountId })
      .patch(stripeAccountStatus(account));
  }
}
