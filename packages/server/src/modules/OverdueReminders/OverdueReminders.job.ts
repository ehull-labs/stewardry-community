import { Inject, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { OverdueReminderClock } from './OverdueReminderClock';
import { REMINDER_HOUR } from './OverdueReminderSchedule';
import { OverdueRemindersQueue, SendOverdueRemindersJob } from './constants';

/**
 * Every hour, queues one job for each organisation where it is past 09:00,
 * to send the overdue reminders due there. The job id carries the local
 * date and hour, so a second run in the same hour adds nothing; a later
 * hour sends what an earlier one missed. The runner checks the setting and
 * sends at most one reminder an invoice a day.
 */
@Injectable()
export class OverdueRemindersJob {
  constructor(
    private readonly clock: OverdueReminderClock,

    @InjectQueue(OverdueRemindersQueue)
    private readonly queue: Queue,

    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,

    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,
  ) {}

  @Cron('10 * * * *')
  async queueDueOrganisations(): Promise<number> {
    const tenants = await this.tenantModel
      .query()
      .withGraphFetched('metadata')
      .whereNotNull('builtAt')
      .whereNull('archivedAt')
      .whereNull('archivingAt')
      .where((query) =>
        query.where('isDeleting', false).orWhereNull('isDeleting'),
      )
      .where((query) =>
        query.where('isInactive', false).orWhereNull('isInactive'),
      );
    if (tenants.length === 0) return 0;

    const owners = await this.userTenantModel
      .query()
      .whereIn(
        'tenantId',
        tenants.map((tenant) => tenant.id),
      )
      .where('role', 'owner');
    const ownerOf = new Map(owners.map((each) => [each.tenantId, each.userId]));

    let queued = 0;
    for (const tenant of tenants) {
      const userId = ownerOf.get(tenant.id);
      if (!userId) continue;
      const { today, hour } = this.clock.localTime(tenant.metadata?.timezone);
      if (hour < REMINDER_HOUR) continue;

      await this.queue.add(
        SendOverdueRemindersJob,
        { organizationId: tenant.organizationId, userId },
        {
          jobId: `overdue-reminders-${tenant.organizationId}-${today}-${hour}`,
          removeOnComplete: 500,
          removeOnFail: 1000,
        },
      );
      queued += 1;
    }
    return queued;
  }
}
