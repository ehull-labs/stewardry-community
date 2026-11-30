import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { WebhookSubscription } from '../models/WebhookSubscription.model';

@Injectable()
export class DeleteWebhookSubscriptionService {
  constructor(
    private readonly tenancyContext: TenancyContext,

    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,
  ) {}

  /**
   * Deletes the given webhook subscription of the current tenant.
   * The tenant filter is part of the delete itself, so an id belonging to
   * another tenant simply matches nothing.
   * @param {number} subscriptionId - The id of the subscription to delete.
   * @returns {Promise<{ id: number; deleted: boolean }>}
   * @throws {NotFoundException} When the tenant holds no such subscription.
   */
  public async deleteWebhookSubscription(
    subscriptionId: number,
  ): Promise<{ id: number; deleted: boolean }> {
    const tenant = await this.tenancyContext.getTenant();

    const affected = await this.webhookSubscriptionModel
      .query()
      .where({ id: subscriptionId, tenantId: tenant.id })
      .delete();

    if (affected === 0) {
      throw new NotFoundException('Webhook subscription not found.');
    }
    return { id: subscriptionId, deleted: true };
  }
}
