import { Scope } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ClsService, UseCls } from 'nestjs-cls';
import { RecurringInvoiceRunner } from './RecurringInvoiceRunner.service';
import {
  RecordRecurringInvoiceBounceJob,
  RecordRecurringInvoiceBouncePayload,
  RecurringInvoicesQueue,
  RunDueRecurringInvoicesPayload,
} from './constants';

/**
 * Makes one organisation's due recurring invoices, or records a bounced
 * invoice email in it.
 */
@Processor({ name: RecurringInvoicesQueue, scope: Scope.REQUEST })
export class RecurringInvoicesProcessor extends WorkerHost {
  constructor(
    private readonly runner: RecurringInvoiceRunner,
    private readonly clsService: ClsService,
  ) {
    super();
  }

  @UseCls()
  async process(
    job: Job<
      RunDueRecurringInvoicesPayload | RecordRecurringInvoiceBouncePayload
    >,
  ) {
    const { organizationId, userId } = job.data;
    this.clsService.set('organizationId', organizationId);
    this.clsService.set('userId', userId);

    if (job.name === RecordRecurringInvoiceBounceJob) {
      const { saleInvoiceId, reason } =
        job.data as RecordRecurringInvoiceBouncePayload;
      await this.runner.recordBounce(saleInvoiceId, reason);
      return;
    }
    await this.runner.runDue();
  }
}
