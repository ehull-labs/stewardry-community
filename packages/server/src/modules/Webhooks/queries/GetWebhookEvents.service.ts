import { Injectable } from '@nestjs/common';
import { getSubscribableEvents } from '../utils';
import { WebhookEventCatalogueItem } from '../Webhooks.types';

@Injectable()
export class GetWebhookEventsService {
  /**
   * Retrieves the catalogue of the events a webhook may subscribe to, derived
   * from the application event registry.
   * @returns {WebhookEventCatalogueItem[]}
   */
  public getWebhookEvents(): WebhookEventCatalogueItem[] {
    return getSubscribableEvents();
  }
}
