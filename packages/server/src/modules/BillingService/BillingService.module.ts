import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { PlanEntitlementsModule } from '@/modules/PlanEntitlements/PlanEntitlements.module';
import { RolesModule } from '@/modules/Roles/Roles.module';
import { AppEntitlementModule } from '@/modules/Marketplace/AppEntitlement.module';
import { UsersModule } from '@/modules/UsersModule/Users.module';
import { CompaniesHouseModule } from '@/modules/CompaniesHouse/CompaniesHouse.module';
import { OrganizationArchiveModule } from '@/modules/OrganizationArchive/OrganizationArchive.module';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { FirstPartySessionGuard } from '@/modules/Marketplace/FirstPartySession.guard';
import { BillingLaunchController } from './BillingLaunch.controller';
import { BillingServiceController } from './BillingService.controller';
import { BillingServiceApplication } from './BillingService.application';
import { BillingServiceAccountController } from './BillingServiceAccount.controller';
import {
  BillingServiceAccountTokenGuard,
  BillingServiceTokenGuard,
} from './BillingServiceToken.guard';
import { GetBillingMembersService } from './queries/GetBillingMembers.service';
import { GetBillingRolesService } from './queries/GetBillingRoles.service';
import { ListOrganizationsService } from './queries/ListOrganizations.service';
import { SetPlanRecordService } from './commands/SetPlanRecord.service';
import { DispatchBillingEventService } from './commands/DispatchBillingEvent.service';
import { DeliverBillingEventService } from './commands/DeliverBillingEvent.service';
import { SignBillingLaunchService } from './commands/SignBillingLaunch.service';
import { BillingEventDeliveryProcessor } from './processors/BillingEventDelivery.processor';
import { BillingEventsSubscriber } from './subscribers/BillingEvents.subscriber';
import { BillingEventQueue } from './BillingService.constants';

/**
 * The connection to an external billing service: the token-guarded routes it
 * calls in on, and the signed system events the core sends it. See
 * BILLING_SERVICE.md.
 */
@Module({
  imports: [
    PlanEntitlementsModule,
    AppEntitlementModule,
    RolesModule,
    UsersModule,
    CompaniesHouseModule,
    OrganizationArchiveModule,
    BullModule.registerQueue({ name: BillingEventQueue }),
    BullBoardModule.forFeature({
      name: BillingEventQueue,
      adapter: BullMQAdapter,
    }),
  ],
  controllers: [
    BillingServiceController,
    BillingServiceAccountController,
    BillingLaunchController,
  ],
  providers: [
    TenancyContext,
    BillingServiceTokenGuard,
    BillingServiceAccountTokenGuard,
    BillingServiceApplication,
    ListOrganizationsService,
    GetBillingMembersService,
    GetBillingRolesService,
    SetPlanRecordService,
    DispatchBillingEventService,
    DeliverBillingEventService,
    SignBillingLaunchService,
    FirstPartySessionGuard,
    BillingEventDeliveryProcessor,
    BillingEventsSubscriber,
  ],
  exports: [BillingServiceTokenGuard, DispatchBillingEventService],
})
export class BillingServiceModule {}
