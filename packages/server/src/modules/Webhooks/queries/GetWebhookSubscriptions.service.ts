import { Inject, Injectable } from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { WebhookSubscription } from '../models/WebhookSubscription.model';

@Injectable()
export class GetWebhookSubscriptionsService {
  constructor(
    private readonly tenancyContext: TenancyContext,

    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,
  ) {}

  /**
   * Retrieves the webhook subscriptions of the current tenant.
   * The rows are serialized through the model so the signing secret is stripped.
   * @returns {Promise<Record<string, any>[]>} The tenant subscriptions.
   */
  public async getWebhookSubscriptions(): Promise<Record<string, any>[]> {
    const tenant = await this.tenancyContext.getTenant();

    const subscriptions = await this.webhookSubscriptionModel
      .query()
      .where({ tenantId: tenant.id })
      .orderBy('createdAt', 'desc');

    return subscriptions.map((subscription) => subscription.toJSON());
  }
}
