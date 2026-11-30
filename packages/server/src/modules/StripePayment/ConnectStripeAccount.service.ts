import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ClsService } from 'nestjs-cls';
import { StripePaymentService } from './StripePaymentService';
import { PaymentIntegration } from './models/PaymentIntegration.model';
import { TenantModelProxy } from '../System/models/TenantBaseModel';
import { events } from '@/common/events/events';
import { stripeAccountStatus } from './StripeAccountStatus';

/**
 * Connects the business's own Stripe account through Stripe-hosted
 * onboarding (Account Links), which Stripe recommends for new platforms
 * over OAuth.
 *
 * The first call creates a Standard account for the organisation and its
 * integration; later calls reuse it, so leaving onboarding half way and
 * coming back picks up where it stopped.
 */
@Injectable()
export class ConnectStripeAccountService {
  constructor(
    private readonly stripePaymentService: StripePaymentService,
    private readonly configService: ConfigService,
    private readonly clsService: ClsService,
    private readonly eventPublisher: EventEmitter2,

    @Inject(PaymentIntegration.name)
    private readonly paymentIntegrationModel: TenantModelProxy<
      typeof PaymentIntegration
    >,
  ) {}

  /**
   * Returns the Stripe onboarding URL to send the business to.
   */
  async connect(): Promise<{ url: string }> {
    let integration = await this.paymentIntegrationModel()
      .query()
      .orderBy('createdAt', 'ASC')
      .findOne({ service: 'Stripe' });

    if (!integration) {
      const organizationId = this.clsService.get<string>('organizationId');
      const account =
        await this.stripePaymentService.createAccount(organizationId);

      integration = await this.paymentIntegrationModel()
        .query()
        .insertAndFetch({
          name: 'Stripe',
          service: 'Stripe',
          accountId: account.id,
          ...stripeAccountStatus(account),
        });
      // Seeds the Stripe clearing account and the integration's options.
      await this.eventPublisher.emitAsync(
        events.stripeIntegration.onConnected,
        {
          paymentIntegrationId: integration.id,
        },
      );
    }
    const base = this.preferencesUrl();
    const link = await this.stripePaymentService.createAccountLink(
      integration.accountId,
      `${base}/return`,
      `${base}/refresh`,
    );
    return { url: link.url };
  }

  private preferencesUrl(): string {
    const url = new URL(this.configService.getOrThrow<string>('app.baseUrl'));
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/preferences/payment-methods/stripe`;
    url.search = '';
    url.hash = '';
    return url.toString();
  }
}
