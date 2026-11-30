import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { RegisterTenancyModel } from '../Tenancy/TenancyModels/Tenancy.module';
import { ItemsModule } from '../Items/Items.module';
import { TenancyModule } from '../Tenancy/Tenancy.module';
import { SaleInvoicesModule } from '../SaleInvoices/SaleInvoices.module';
import { ExchangeRatesModule } from '../ExchangeRates/ExchangeRates.module';
import { MailModule } from '../Mail/Mail.module';
import { RecurringInvoiceProfile } from './models/RecurringInvoiceProfile';
import { RecurringInvoiceOccurrence } from './models/RecurringInvoiceOccurrence';
import { RecurringInvoiceProfilesService } from './RecurringInvoiceProfiles.service';
import { RecurringInvoicesController } from './RecurringInvoices.controller';
import { PostmarkBounceWebhookController } from './PostmarkBounceWebhook.controller';
import { PostmarkBounces } from './PostmarkBounces.service';
import { RecurringInvoicesApplication } from './RecurringInvoices.application';
import { RecurringInvoiceRunner } from './RecurringInvoiceRunner.service';
import { RecurringInvoiceNumber } from './RecurringInvoiceNumber.service';
import { RecurringInvoiceFailureMail } from './RecurringInvoiceFailureMail.service';
import { RecurringClock } from './RecurringClock';
import { RecurringInvoicesProcessor } from './RecurringInvoices.processor';
import { RecurringInvoicesJob } from './RecurringInvoices.job';
import { RecurringInvoicesQueue } from './constants';

const models = [
  RegisterTenancyModel(RecurringInvoiceProfile),
  RegisterTenancyModel(RecurringInvoiceOccurrence),
];

/** Recurring invoices (#35), in the core on every plan. */
@Module({
  imports: [
    ItemsModule,
    TenancyModule,
    SaleInvoicesModule,
    ExchangeRatesModule,
    MailModule,
    BullModule.registerQueue({ name: RecurringInvoicesQueue }),
    ...models,
  ],
  controllers: [RecurringInvoicesController, PostmarkBounceWebhookController],
  providers: [
    RecurringInvoiceProfilesService,
    RecurringInvoicesApplication,
    RecurringInvoiceRunner,
    RecurringInvoiceNumber,
    RecurringInvoiceFailureMail,
    RecurringClock,
    RecurringInvoicesProcessor,
    RecurringInvoicesJob,
    PostmarkBounces,
  ],
  exports: [...models, RecurringInvoiceProfilesService],
})
export class RecurringInvoicesModule {}
