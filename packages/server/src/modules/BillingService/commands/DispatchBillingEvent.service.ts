import { randomUUID } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ClsService } from 'nestjs-cls';
import {
  BILLING_EVENT_JOB_OPTIONS,
  BillingEventJob,
  BillingEventQueue,
  BillingEventType,
} from '../BillingService.constants';
import {
  BillingEventEnvelope,
  BillingEventJobPayload,
} from '../BillingService.types';

/**
 * Queues one event for the billing service, or does nothing at all when no
 * billing service is configured.
 *
 * Never throws: a billing event is a side effect of something that already
 * happened, and failing to queue one must not undo or fail that.
 */
@Injectable()
export class DispatchBillingEventService {
  private readonly logger = new Logger(DispatchBillingEventService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly clsService: ClsService,
    @InjectQueue(BillingEventQueue)
    private readonly queue: Queue<BillingEventJobPayload>,
  ) {}

  /** Whether events go out: a URL and a signing secret are both set. */
  public enabled(): boolean {
    return (
      !!this.configService.get<string>('billingService.url') &&
      !!this.configService.get<string>('billingService.signingSecret')
    );
  }

  public async dispatch(
    type: BillingEventType,
    organizationId: string,
    data: Record<string, unknown>,
  ): Promise<BillingEventEnvelope | null> {
    if (!this.enabled() || !organizationId) {
      return null;
    }
    const envelope: BillingEventEnvelope = {
      id: randomUUID(),
      type,
      occurred_at: new Date().toISOString(),
      organization_id: organizationId,
      data,
    };
    try {
      await this.queue.add(
        BillingEventJob,
        {
          envelope,
          userId: this.clsService.isActive()
            ? this.clsService.get('userId')
            : undefined,
        },
        { ...BILLING_EVENT_JOB_OPTIONS, jobId: envelope.id },
      );
      return envelope;
    } catch (error) {
      this.logger.error(
        `Could not queue billing event ${type} for ${organizationId}: ${
          error instanceof Error ? error.message : error
        }`,
      );
      return null;
    }
  }
}
