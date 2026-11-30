import { Inject, Injectable } from '@nestjs/common';
import { StripePaymentService } from './StripePaymentService';
import { PaymentIntegration } from './models/PaymentIntegration.model';
import { TenantModelProxy } from '../System/models/TenantBaseModel';
import { stripeAccountStatus } from './StripeAccountStatus';

/**
 * Reads the organisation's connected Stripe account and stores whether it can
 * take payments and pay out. Called when the business comes back from Stripe
 * onboarding, so they don't wait on the webhook; it also covers accounts
 * connected through the old OAuth flow, whose webhooks we can't route.
 */
@Injectable()
export class RefreshStripeAccountService {
  constructor(
    private readonly stripePaymentService: StripePaymentService,

    @Inject(PaymentIntegration.name)
    private readonly paymentIntegrationModel: TenantModelProxy<
      typeof PaymentIntegration
    >,
  ) {}

  async refresh(): Promise<{
    paymentEnabled: boolean;
    payoutEnabled: boolean;
  }> {
    const integration = await this.paymentIntegrationModel()
      .query()
      .orderBy('createdAt', 'ASC')
      .findOne({ service: 'Stripe' })
      .throwIfNotFound();

    const account = await this.stripePaymentService.retrieveAccount(
      integration.accountId,
    );
    const status = stripeAccountStatus(account);

    await this.paymentIntegrationModel()
      .query()
      .findById(integration.id)
      .patch(status);

    return {
      paymentEnabled: status.paymentEnabled,
      payoutEnabled: status.payoutEnabled,
    };
  }
}
