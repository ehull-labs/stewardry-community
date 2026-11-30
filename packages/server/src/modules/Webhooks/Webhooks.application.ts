import { Injectable } from '@nestjs/common';
import { GetWebhookEventsService } from './queries/GetWebhookEvents.service';
import { GetWebhookSubscriptionsService } from './queries/GetWebhookSubscriptions.service';
import { GetWebhookDeliveriesService } from './queries/GetWebhookDeliveries.service';
import { CreateWebhookSubscriptionService } from './commands/CreateWebhookSubscription.service';
import { DeleteWebhookSubscriptionService } from './commands/DeleteWebhookSubscription.service';
import { RedeliverWebhookService } from './commands/RedeliverWebhook.service';
import { CreateWebhookSubscriptionDto } from './dtos/CreateWebhookSubscription.dto';
import { GetWebhookDeliveriesQueryDto } from './dtos/GetWebhookDeliveriesQuery.dto';
import { WebhookEventCatalogueItem } from './Webhooks.types';

@Injectable()
export class WebhooksApplication {
  constructor(
    private readonly getWebhookEventsService: GetWebhookEventsService,
    private readonly getWebhookSubscriptionsService: GetWebhookSubscriptionsService,
    private readonly getWebhookDeliveriesService: GetWebhookDeliveriesService,
    private readonly createWebhookSubscriptionService: CreateWebhookSubscriptionService,
    private readonly deleteWebhookSubscriptionService: DeleteWebhookSubscriptionService,
    private readonly redeliverWebhookService: RedeliverWebhookService,
  ) {}

  /**
   * Retrieves the catalogue of the subscribable events.
   * @returns {WebhookEventCatalogueItem[]}
   */
  public getWebhookEvents(): WebhookEventCatalogueItem[] {
    return this.getWebhookEventsService.getWebhookEvents();
  }

  /**
   * Retrieves the webhook subscriptions of the current tenant.
   * @returns {Promise<Record<string, any>[]>}
   */
  public getWebhookSubscriptions(): Promise<Record<string, any>[]> {
    return this.getWebhookSubscriptionsService.getWebhookSubscriptions();
  }

  /**
   * Registers a webhook subscription for the current tenant.
   * @param {CreateWebhookSubscriptionDto} createDto - The event name and target url.
   * @returns {Promise<Record<string, any>>} The subscription including its signing secret.
   */
  public createWebhookSubscription(
    createDto: CreateWebhookSubscriptionDto,
  ): Promise<Record<string, any>> {
    return this.createWebhookSubscriptionService.createWebhookSubscription(
      createDto,
    );
  }

  /**
   * Deletes the given webhook subscription of the current tenant.
   * @param {number} subscriptionId - The id of the subscription to delete.
   * @returns {Promise<{ id: number; deleted: boolean }>}
   */
  public deleteWebhookSubscription(
    subscriptionId: number,
  ): Promise<{ id: number; deleted: boolean }> {
    return this.deleteWebhookSubscriptionService.deleteWebhookSubscription(
      subscriptionId,
    );
  }

  /**
   * Retrieves the recent webhook deliveries of the current tenant.
   * @param {GetWebhookDeliveriesQueryDto} query - Paging and optional subscription filter.
   * @returns {Promise<{ data: Record<string, any>[]; pagination: { total: number; page: number; pageSize: number } }>}
   */
  public getWebhookDeliveries(query: GetWebhookDeliveriesQueryDto) {
    return this.getWebhookDeliveriesService.getWebhookDeliveries(query);
  }

  /**
   * Queues a fresh delivery carrying the payload of a past one.
   * @param {number} deliveryId - The past delivery to replay.
   * @returns {Promise<Record<string, any>>} The newly queued delivery.
   */
  public redeliverWebhook(deliveryId: number): Promise<Record<string, any>> {
    return this.redeliverWebhookService.redeliverWebhook(deliveryId);
  }
}
