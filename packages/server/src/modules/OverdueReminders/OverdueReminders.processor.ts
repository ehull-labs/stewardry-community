import { Scope } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ClsService, UseCls } from 'nestjs-cls';
import { OverdueReminderRunner } from './OverdueReminderRunner.service';
import {
  OverdueRemindersQueue,
  SendOverdueRemindersPayload,
} from './constants';

/** Sends one organisation's overdue reminders due now. */
@Processor({ name: OverdueRemindersQueue, scope: Scope.REQUEST })
export class OverdueRemindersProcessor extends WorkerHost {
  constructor(
    private readonly runner: OverdueReminderRunner,
    private readonly clsService: ClsService,
  ) {
    super();
  }

  @UseCls()
  async process(job: Job<SendOverdueRemindersPayload>) {
    const { organizationId, userId } = job.data;
    this.clsService.set('organizationId', organizationId);
    this.clsService.set('userId', userId);

    await this.runner.runDue();
  }
}
