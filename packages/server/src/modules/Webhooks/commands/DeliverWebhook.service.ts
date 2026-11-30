import axios from 'axios';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ServiceError } from '@/modules/Items/ServiceError';
import { WebhookSubscription } from '../models/WebhookSubscription.model';
import { WebhookDelivery } from '../models/WebhookDelivery.model';
import {
  DELIVERY_BACKOFF_DELAY,
  DELIVERY_TIMEOUT,
  ERRORS,
  MAX_CONSECUTIVE_FAILURES,
  MAX_REQUEST_BODY_SIZE,
  MAX_RESPONSE_BODY_LENGTH,
  MAX_RESPONSE_SIZE,
} from '../Webhooks.constants';
import {
  assertSafeWebhookUrl,
  signWebhookPayload,
  truncateResponseBody,
} from '../utils';
import { WebhookDeliveryAttemptResult } from '../Webhooks.types';
import {
  PlanEntitlementsService,
  PlanFeature,
} from '@/modules/PlanEntitlements/PlanEntitlements.service';

@Injectable()
export class DeliverWebhookService {
  private readonly logger = new Logger(DeliverWebhookService.name);

  constructor(
    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,

    @Inject(WebhookDelivery.name)
    private readonly webhookDeliveryModel: typeof WebhookDelivery,

    private readonly planEntitlements: PlanEntitlementsService,
  ) {}

  /**
   * Whether a delivery has to wait because the organisation's plan lacks
   * `api`. An app's own subscriptions never wait: the app's entitlement
   * governs them. A delivery or subscription that's gone doesn't wait either;
   * `deliver` deals with it.
   * @param {number} deliveryId
   * @returns {Promise<boolean>}
   */
  public async isHeldByPlan(deliveryId: number): Promise<boolean> {
    if (!this.planEntitlements.enforced()) return false;

    const delivery = await this.webhookDeliveryModel
      .query()
      .findById(deliveryId);
    if (!delivery) return false;

    const subscription = await this.webhookSubscriptionModel
      .query()
      .findById(delivery.subscriptionId);
    if (!subscription || subscription.appInstallationId) return false;

    return !(await this.planEntitlements.tenantHas(
      subscription.tenantId,
      PlanFeature.Api,
    ));
  }

  /**
   * Posts one recorded delivery to its subscription endpoint.
   *
   * A non 2xx answer throws, which is what hands the job back to BullMQ for the
   * next backoff attempt. A url that is no longer safe to dial is terminal, the
   * DNS record behind it will not be fixed by retrying it six times.
   * @param {number} deliveryId - The delivery row to send.
   * @param {number} attemptNumber - 1-based number of the current attempt.
   * @param {number} maxAttempts - How many attempts the job is allowed in total.
   * @returns {Promise<void>}
   * @throws {ServiceError} When the endpoint did not accept the delivery.
   */
  public async deliver(
    deliveryId: number,
    attemptNumber: number,
    maxAttempts: number,
  ): Promise<void> {
    const delivery = await this.webhookDeliveryModel
      .query()
      .findById(deliveryId);

    if (!delivery) {
      this.logger.warn(`The webhook delivery #${deliveryId} no longer exists.`);
      return;
    }
    const subscription = await this.webhookSubscriptionModel
      .query()
      .findById(delivery.subscriptionId);

    // A deleted or switched off subscription stops the delivery for good, so
    // the attempt is recorded as the final one and the job is not retried.
    if (!subscription || !subscription.active) {
      await this.recordAttempt(delivery.id, attemptNumber, attemptNumber, {
        succeeded: false,
        responseStatus: null,
        responseBody: 'The webhook subscription is no longer active.',
      });
      return;
    }
    try {
      await assertSafeWebhookUrl(subscription.targetUrl);
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : 'Unsafe target url.';

      // Treated as the final attempt, retrying a re-pointed host only widens
      // the window during which we keep dialling an internal address.
      await this.recordAttempt(delivery.id, attemptNumber, attemptNumber, {
        succeeded: false,
        responseStatus: null,
        responseBody: reason,
      });
      await this.registerSubscriptionFailure(subscription.id);

      this.logger.warn(
        `The webhook delivery #${delivery.id} was dropped: ${reason}`,
      );
      return;
    }
    // The signature covers the exact bytes on the wire, so the body is
    // serialized once here and handed to axios as a ready made string.
    const rawBody = JSON.stringify(delivery.payload ?? {});
    const rawBodySize = Buffer.byteLength(rawBody, 'utf8');

    // An oversized payload is our own fault and no endpoint will ever see it,
    // so it is recorded as a final, self describing failure instead of being
    // retried six times, and it is not counted against the subscription.
    if (rawBodySize > MAX_REQUEST_BODY_SIZE) {
      const reason = `The webhook payload of ${rawBodySize} bytes exceeds the ${MAX_REQUEST_BODY_SIZE} bytes limit and was not sent.`;

      await this.recordAttempt(delivery.id, attemptNumber, attemptNumber, {
        succeeded: false,
        responseStatus: null,
        responseBody: reason,
      });
      this.logger.warn(
        `The webhook delivery #${delivery.id} was dropped: ${reason}`,
      );
      return;
    }
    const result = await this.postDelivery(delivery, subscription, rawBody);

    await this.recordAttempt(delivery.id, attemptNumber, maxAttempts, result);

    if (result.succeeded) {
      await this.resetSubscriptionFailures(subscription);
      return;
    }
    if (attemptNumber >= maxAttempts) {
      await this.registerSubscriptionFailure(subscription.id);
    }
    // Throwing is what tells BullMQ to schedule the next backoff attempt.
    throw new ServiceError(
      ERRORS.WEBHOOK_DELIVERY_FAILED,
      `The webhook delivery #${delivery.id} was rejected with the status ${result.responseStatus ?? 'none'}.`,
    );
  }

  /**
   * Signs and posts the delivery payload to the subscription endpoint.
   * Transport level failures are reported the same way as a rejected response.
   * @param {WebhookDelivery} delivery - The delivery being sent.
   * @param {WebhookSubscription} subscription - The receiving subscription.
   * @param {string} rawBody - The exact json body to post and to sign.
   * @returns {Promise<WebhookDeliveryAttemptResult>}
   */
  private async postDelivery(
    delivery: WebhookDelivery,
    subscription: WebhookSubscription,
    rawBody: string,
  ): Promise<WebhookDeliveryAttemptResult> {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signWebhookPayload(
      subscription.signingSecret,
      timestamp,
      rawBody,
    );
    try {
      const response = await axios.post(subscription.targetUrl, rawBody, {
        headers: {
          'Content-Type': 'application/json',
          'X-Bigcapital-Event': delivery.eventName,
          'X-Bigcapital-Delivery': String(delivery.id),
          // Which organization the event belongs to. A multi-tenant receiver
          // uses this to route the event; the per-subscription signature is
          // what authenticates it, the header alone proves nothing.
          'X-Bigcapital-Organization': String(subscription.tenantId),
          'X-Bigcapital-Timestamp': String(timestamp),
          'X-Bigcapital-Signature': `sha256=${signature}`,
        },
        timeout: DELIVERY_TIMEOUT,
        maxRedirects: 0,
        // Caps the response we read. `maxBodyLength` caps the request instead,
        // and is left uncapped here: the outbound size is already checked, and
        // an axios side rejection would look like a transport failure.
        maxContentLength: MAX_RESPONSE_SIZE,
        maxBodyLength: Infinity,
        responseType: 'text',
        transformResponse: [(data: unknown) => data],
        // Every status is read here so a rejection is still recorded verbatim.
        validateStatus: () => true,
      });
      return {
        succeeded: response.status >= 200 && response.status < 300,
        responseStatus: response.status,
        responseBody: truncateResponseBody(
          response.data,
          MAX_RESPONSE_BODY_LENGTH,
        ),
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown transport error.';

      return {
        succeeded: false,
        responseStatus: null,
        responseBody: truncateResponseBody(message, MAX_RESPONSE_BODY_LENGTH),
      };
    }
  }

  /**
   * Writes the outcome of one attempt onto the delivery row.
   * @param {number} deliveryId - The delivery row to update.
   * @param {number} attemptNumber - 1-based number of the attempt just spent.
   * @param {number} maxAttempts - How many attempts the job is allowed in total.
   * @param {WebhookDeliveryAttemptResult} result - The attempt outcome.
   * @returns {Promise<void>}
   */
  private async recordAttempt(
    deliveryId: number,
    attemptNumber: number,
    maxAttempts: number,
    result: WebhookDeliveryAttemptResult,
  ): Promise<void> {
    const hasAttemptsLeft = !result.succeeded && attemptNumber < maxAttempts;

    // Mirrors the exponential backoff BullMQ applies to the job itself.
    const nextRetryAt = hasAttemptsLeft
      ? new Date(
          Date.now() + DELIVERY_BACKOFF_DELAY * Math.pow(2, attemptNumber - 1),
        )
      : null;

    await this.webhookDeliveryModel
      .query()
      .findById(deliveryId)
      .patch({
        attempts: attemptNumber,
        responseStatus: result.responseStatus,
        responseBody: result.responseBody,
        deliveredAt: result.succeeded ? new Date() : null,
        failedAt: result.succeeded || hasAttemptsLeft ? null : new Date(),
        nextRetryAt,
      });
  }

  /**
   * Clears the failure streak of a subscription after a delivery lands.
   * @param {WebhookSubscription} subscription - The subscription that answered.
   * @returns {Promise<void>}
   */
  private async resetSubscriptionFailures(
    subscription: WebhookSubscription,
  ): Promise<void> {
    if (!subscription.consecutiveFailures) {
      return;
    }
    await this.webhookSubscriptionModel
      .query()
      .findById(subscription.id)
      .patch({ consecutiveFailures: 0 });
  }

  /**
   * Counts one exhausted delivery against the subscription and switches it off
   * once the streak reaches the tolerated ceiling.
   * @param {number} subscriptionId - The subscription that keeps failing.
   * @returns {Promise<void>}
   */
  private async registerSubscriptionFailure(
    subscriptionId: number,
  ): Promise<void> {
    await this.webhookSubscriptionModel
      .query()
      .findById(subscriptionId)
      .increment('consecutiveFailures', 1);

    const subscription = await this.webhookSubscriptionModel
      .query()
      .findById(subscriptionId);

    if (
      !subscription ||
      !subscription.active ||
      subscription.consecutiveFailures < MAX_CONSECUTIVE_FAILURES
    ) {
      return;
    }
    await this.webhookSubscriptionModel
      .query()
      .findById(subscriptionId)
      .patch({ active: false, disabledAt: new Date() });

    this.logger.warn(
      `The webhook subscription #${subscriptionId} was disabled after ${subscription.consecutiveFailures} consecutive failures.`,
    );
  }
}
