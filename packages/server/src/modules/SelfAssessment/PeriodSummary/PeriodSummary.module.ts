import { Module } from '@nestjs/common';
import { SelfEmploymentSummaryModule } from '@/modules/FinancialStatements/modules/SelfEmploymentSummary/SelfEmploymentSummary.module';
import { PeriodSummaryController } from './PeriodSummary.controller';
import { PeriodSummaryApplication } from './PeriodSummaryApplication';

/**
 * The Self Assessment period summary API, read by installed apps.
 */
@Module({
  imports: [SelfEmploymentSummaryModule],
  providers: [PeriodSummaryApplication],
  controllers: [PeriodSummaryController],
})
export class PeriodSummaryModule {}
