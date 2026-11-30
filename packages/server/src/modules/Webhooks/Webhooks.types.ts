/**
 * One subscribable event as advertised by `GET /webhooks/events`.
 */
export interface WebhookEventCatalogueItem {
  /**
   * The wire name of the event, this is what a subscription stores.
   */
  name: string;

  /**
   * The registry group the event belongs to, e.g. `saleInvoices`.
   */
  group: string;

  /**
   * Dotted path of the event inside the registry, e.g. `saleInvoices.onCreated`.
   */
  key: string;
}

/**
 * Payload carried on the BullMQ delivery job. CLS does not cross the queue
 * boundary, so the tenant context travels here explicitly.
 */
export interface WebhookDeliveryJobPayload {
  deliveryId: number;
  subscriptionId: number;
  organizationId: string;
  userId: number;
}

/**
 * Outcome of one delivery attempt, recorded on the delivery row.
 */
export interface WebhookDeliveryAttemptResult {
  succeeded: boolean;
  responseStatus: number | null;
  responseBody: string | null;
}
