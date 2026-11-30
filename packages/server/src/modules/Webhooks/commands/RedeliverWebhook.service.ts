import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { ServiceError } from '@/modules/Items/ServiceError';
import { WebhookSubscription } from '../models/WebhookSubscription.model';
import { WebhookDelivery } from '../models/WebhookDelivery.model';
import {
  ERRORS,
  WebhookDeliveryJob,
  WebhookDeliveryQueue,
} from '../Webhooks.constants';
import { WebhookDeliveryJobPayload } from '../Webhooks.types';

@Injectable()
export class RedeliverWebhookService {
  constructor(
    private readonly tenancyContext: TenancyContext,

    @InjectQueue(WebhookDeliveryQueue)
    private readonly webhookDeliveryQueue: Queue,

    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,

    @Inject(WebhookDelivery.name)
    private readonly webhookDeliveryModel: typeof WebhookDelivery,
  ) {}

  /**
   * Queues a fresh delivery carrying the payload of a past one.
   *
   * A new row is recorded rather than the original being rewound, so the
   * history of the first attempt survives the retry.
   * @param {number} deliveryId - The past delivery to replay.
   * @returns {Promise<Record<string, any>>} The newly queued delivery.
   * @throws {NotFoundException} When the tenant holds no such delivery.
   * @throws {ServiceError} When the owning subscription is switched off.
   */
  public async redeliverWebhook(
    deliveryId: number,
  ): Promise<Record<string, any>> {
    const tenant = await this.tenancyContext.getTenant();
    const user = await this.tenancyContext.getSystemUser();

    const delivery = await this.webhookDeliveryModel
      .query()
      .findOne({ id: deliveryId, tenantId: tenant.id });

    if (!delivery) {
      throw new NotFoundException('Webhook delivery not found.');
    }
    const subscription = await this.webhookSubscriptionModel
      .query()
      .findOne({ id: delivery.subscriptionId, tenantId: tenant.id });

    if (!subscription) {
      throw new NotFoundException('Webhook subscription not found.');
    }
    if (!subscription.active) {
      throw new ServiceError(
        ERRORS.WEBHOOK_SUBSCRIPTION_INACTIVE,
        'The webhook subscription is not active.',
      );
    }
    const redelivery = await this.webhookDeliveryModel.query().insert({
      subscriptionId: subscription.id,
      tenantId: tenant.id,
      eventName: delivery.eventName,
      payload: delivery.payload,
      attempts: 0,
      responseStatus: null,
      responseBody: null,
      deliveredAt: null,
      failedAt: null,
      nextRetryAt: null,
    });
    await this.webhookDeliveryQueue.add(WebhookDeliveryJob, {
      deliveryId: redelivery.id,
      subscriptionId: subscription.id,
      organizationId: tenant.organizationId,
      userId: user.id,
    } as WebhookDeliveryJobPayload);

    return redelivery.toJSON();
  }
}
