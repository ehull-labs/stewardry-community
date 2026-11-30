import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { WebhookSubscription } from '../models/WebhookSubscription.model';
import { WebhookDelivery } from '../models/WebhookDelivery.model';
import {
  WebhookDeliveryJob,
  WebhookDeliveryQueue,
} from '../Webhooks.constants';
import { WebhookDeliveryJobPayload } from '../Webhooks.types';
import { isSubscribableEvent, sanitizeEventPayload } from '../utils';
import { InstallationEntitlementService } from '@/modules/Marketplace/commands/InstallationEntitlement.service';

@Injectable()
export class DispatchWebhookEventService {
  private readonly logger = new Logger(DispatchWebhookEventService.name);

  constructor(
    @InjectQueue(WebhookDeliveryQueue)
    private readonly webhookDeliveryQueue: Queue,

    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,

    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,

    @Inject(WebhookDelivery.name)
    private readonly webhookDeliveryModel: typeof WebhookDelivery,

    private readonly installationEntitlement: InstallationEntitlementService,
  ) {}

  /**
   * Fans one committed domain event out to every active subscription of the
   * tenant, recording a delivery row and queueing a job for each.
   *
   * Only ever called from inside a `runAfterTransaction` callback, so the work
   * the event describes is already committed by the time anything is queued.
   * That callback turns a rejection into an uncaught exception on a fresh tick,
   * which would take the process down, so nothing here is allowed to throw.
   * @param {string} eventName - The name of the emitted event.
   * @param {any} payload - The raw event payload, sanitized here if it is needed.
   * @param {string} organizationId - The tenant the event belongs to.
   * @param {number} userId - The system user that triggered the event.
   * @returns {Promise<void>}
   */
  public async dispatch(
    eventName: string,
    payload: any,
    organizationId: string,
    userId: number,
  ): Promise<void> {
    try {
      // The bridge filters on the same allow list, this second check is what
      // stops a subscription row that somehow exists for a denied event, or a
      // dispatch called from anywhere else, from ever being honoured.
      if (!isSubscribableEvent(eventName)) {
        return;
      }
      const tenant = await this.tenantModel.query().findOne({ organizationId });

      if (!tenant) {
        return;
      }
      const subscriptions = await this.entitledOnly(
        await this.webhookSubscriptionModel
          .query()
          .where({ tenantId: tenant.id, eventName })
          .modify('active'),
        organizationId,
        tenant.id,
      );

      if (!subscriptions.length) {
        return;
      }
      // Flattening the domain graph is the expensive half of the bridge, so it
      // only happens once the tenant is known to listen for this event.
      const sanitizedPayload = sanitizeEventPayload(payload);

      await Promise.all(
        subscriptions.map((subscription) =>
          this.queueDelivery(
            subscription,
            sanitizedPayload,
            tenant.id,
            organizationId,
            userId,
          ),
        ),
      );
    } catch (error) {
      this.logger.error(
        `Failed to dispatch the event "${eventName}" to the webhook subscriptions of the organization "${organizationId}".`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Drops the subscriptions of app installations whose organisation may no
   * longer use the app, so an app nobody pays for stops hearing about the
   * organisation's data. Subscriptions the organisation made itself always
   * stay. Each installation is asked once per dispatch.
   */
  private async entitledOnly(
    subscriptions: WebhookSubscription[],
    organizationId: string,
    tenantId: number,
  ): Promise<WebhookSubscription[]> {
    const verdicts = new Map<number, Promise<boolean>>();
    const kept = await Promise.all(
      subscriptions.map((subscription) => {
        const installationId = subscription.appInstallationId;
        if (!installationId) {
          return true;
        }
        if (!verdicts.has(installationId)) {
          verdicts.set(
            installationId,
            this.installationEntitlement.isAllowed(
              organizationId,
              tenantId,
              installationId,
            ),
          );
        }
        return verdicts.get(installationId);
      }),
    );
    return subscriptions.filter((_, index) => kept[index]);
  }

  /**
   * Records a delivery row for one subscription and queues its first attempt.
   * A single failing subscription must not take the rest of the fan-out down.
   * @param {WebhookSubscription} subscription - The receiving subscription.
   * @param {Record<string, any>} payload - The sanitized event payload.
   * @param {number} tenantId - The tenant id owning the subscription.
   * @param {string} organizationId - The tenant organization id, carried on the job.
   * @param {number} userId - The system user id, carried on the job.
   * @returns {Promise<void>}
   */
  private async queueDelivery(
    subscription: WebhookSubscription,
    payload: Record<string, any>,
    tenantId: number,
    organizationId: string,
    userId: number,
  ): Promise<void> {
    try {
      const delivery = await this.webhookDeliveryModel.query().insert({
        subscriptionId: subscription.id,
        tenantId,
        eventName: subscription.eventName,
        payload,
        attempts: 0,
        responseStatus: null,
        responseBody: null,
        deliveredAt: null,
        failedAt: null,
        nextRetryAt: null,
      });
      await this.webhookDeliveryQueue.add(WebhookDeliveryJob, {
        deliveryId: delivery.id,
        subscriptionId: subscription.id,
        organizationId,
        userId,
      } as WebhookDeliveryJobPayload);
    } catch (error) {
      this.logger.error(
        `Failed to queue the webhook delivery of "${subscription.eventName}" for the subscription #${subscription.id}.`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
