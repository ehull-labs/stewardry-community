import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TenancyModule } from '../Tenancy/Tenancy.module';
import { SaleInvoicesModule } from '../SaleInvoices/SaleInvoices.module';
import { OverdueReminderClock } from './OverdueReminderClock';
import { OverdueReminderRunner } from './OverdueReminderRunner.service';
import { OverdueRemindersJob } from './OverdueReminders.job';
import { OverdueRemindersProcessor } from './OverdueReminders.processor';
import { OverdueRemindersSinceSubscriber } from './OverdueRemindersSince.subscriber';
import { OverdueRemindersQueue } from './constants';

/** Overdue reminders (#119), in the core on every plan. */
@Module({
  imports: [
    TenancyModule,
    SaleInvoicesModule,
    BullModule.registerQueue({ name: OverdueRemindersQueue }),
  ],
  providers: [
    OverdueReminderClock,
    OverdueReminderRunner,
    OverdueRemindersJob,
    OverdueRemindersProcessor,
    OverdueRemindersSinceSubscriber,
  ],
})
export class OverdueRemindersModule {}
