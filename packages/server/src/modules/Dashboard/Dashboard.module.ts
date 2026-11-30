import { Module } from '@nestjs/common';
import { DashboardService } from './Dashboard.service';
import { FeaturesModule } from '../Features/Features.module';
import { DashboardController } from './Dashboard.controller';
import { TenancyModule } from '../Tenancy/Tenancy.module';
import { DashboardSummaryService } from './DashboardSummary.service';
import { AccountingBasisService } from '../FinancialStatements/common/AccountingBasisService';
import { ReportPeriodService } from '../FinancialStatements/common/ReportPeriodService';

@Module({
  imports: [TenancyModule, FeaturesModule],
  providers: [
    DashboardService,
    DashboardSummaryService,
    AccountingBasisService,
    ReportPeriodService,
  ],
  controllers: [DashboardController],
})
export class DashboardModule {}
