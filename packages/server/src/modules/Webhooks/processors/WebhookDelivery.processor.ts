import { Processor, WorkerHost } from '@nestjs/bullmq';
import { DelayedError, Job } from 'bullmq';
import { Scope } from '@nestjs/common';
import { ClsService, UseCls } from 'nestjs-cls';
import { DeliverWebhookService } from '../commands/DeliverWebhook.service';
import {
  DELIVERY_PLAN_HOLD_DELAY,
  MAX_DELIVERY_ATTEMPTS,
  WebhookDeliveryQueue,
} from '../Webhooks.constants';
import { WebhookDeliveryJobPayload } from '../Webhooks.types';

@Processor({
  name: WebhookDeliveryQueue,
  scope: Scope.REQUEST,
})
export class WebhookDeliveryProcessor extends WorkerHost {
  constructor(
    private readonly deliverWebhookService: DeliverWebhookService,
    private readonly clsService: ClsService,
  ) {
    super();
  }

  /**
   * Sends one queued webhook delivery.
   * CLS does not cross the queue boundary, so the tenant context is restored
   * from the job payload before anything tenant scoped is touched.
   * @param {Job<WebhookDeliveryJobPayload>} job - The delivery job.
   * @returns {Promise<void>}
   */
  @UseCls()
  async process(job: Job<WebhookDeliveryJobPayload>, token?: string) {
    const { deliveryId, organizationId, userId } = job.data;

    this.clsService.set('organizationId', organizationId);
    this.clsService.set('userId', userId);

    // Without `api` on the plan the delivery waits, without using up an
    // attempt, and goes out once the organisation has it again.
    if (await this.deliverWebhookService.isHeldByPlan(deliveryId)) {
      await job.moveToDelayed(Date.now() + DELIVERY_PLAN_HOLD_DELAY, token);
      throw new DelayedError();
    }

    const maxAttempts = job.opts?.attempts ?? MAX_DELIVERY_ATTEMPTS;
    const attemptNumber = (job.attemptsMade ?? 0) + 1;

    try {
      await this.deliverWebhookService.deliver(
        deliveryId,
        attemptNumber,
        maxAttempts,
      );
    } catch (error) {
      console.error('Failed to process webhook delivery job:', error);
      throw error;
    }
  }
}
