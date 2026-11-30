import { Module } from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { PlanEntitlementsService } from './PlanEntitlements.service';
import { PlanLimitsService } from './PlanLimits.service';
import { PlanLimitsSubscriber } from './PlanLimits.subscriber';
import { PlanUsageService } from './PlanUsage.service';

@Module({
  providers: [
    PlanEntitlementsService,
    PlanUsageService,
    PlanLimitsService,
    PlanLimitsSubscriber,
    TenancyContext,
  ],
  exports: [PlanEntitlementsService, PlanUsageService, PlanLimitsService],
})
export class PlanEntitlementsModule {}
