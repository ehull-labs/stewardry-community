import { Module } from '@nestjs/common';
import { TenancyModule } from '@/modules/Tenancy/Tenancy.module';
import { FinancialSheetCommonModule } from '../../common/FinancialSheetCommon.module';
import { SelfEmploymentSummaryController } from './SelfEmploymentSummary.controller';
import { SelfEmploymentSummaryApplication } from './SelfEmploymentSummaryApplication';
import { SelfEmploymentSummaryService } from './SelfEmploymentSummaryService';
import { SelfEmploymentSummaryRepository } from './SelfEmploymentSummaryRepository';

@Module({
  imports: [TenancyModule, FinancialSheetCommonModule],
  providers: [
    SelfEmploymentSummaryApplication,
    SelfEmploymentSummaryService,
    SelfEmploymentSummaryRepository,
  ],
  controllers: [SelfEmploymentSummaryController],
  exports: [SelfEmploymentSummaryService],
})
export class SelfEmploymentSummaryModule {}
