import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, Scope } from '@nestjs/common';
import { Job } from 'bullmq';
import { ClsService, UseCls } from 'nestjs-cls';
import { DeliverBillingEventService } from '../commands/DeliverBillingEvent.service';
import { BillingEventQueue } from '../BillingService.constants';
import { BillingEventJobPayload } from '../BillingService.types';

/**
 * Sends queued billing events. The job carries the finished envelope, so
 * delivery itself touches nothing tenant-scoped, but it runs in a context of
 * its own like every other worker.
 */
@Processor({
  name: BillingEventQueue,
  scope: Scope.REQUEST,
})
export class BillingEventDeliveryProcessor extends WorkerHost {
  private readonly logger = new Logger(BillingEventDeliveryProcessor.name);

  constructor(
    private readonly deliverService: DeliverBillingEventService,
    private readonly clsService: ClsService,
  ) {
    super();
  }

  @UseCls()
  async process(job: Job<BillingEventJobPayload>): Promise<void> {
    const { envelope, userId } = job.data;

    this.clsService.set('organizationId', envelope.organization_id);
    this.clsService.set('userId', userId);

    try {
      await this.deliverService.deliver(envelope);
    } catch (error) {
      this.logger.warn(
        `Billing event delivery attempt ${job.attemptsMade + 1} failed: ${
          error instanceof Error ? error.message : error
        }`,
      );
      throw error;
    }
  }
}
