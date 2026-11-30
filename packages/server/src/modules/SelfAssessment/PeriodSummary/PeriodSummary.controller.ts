import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { RequirePermission } from '@/modules/Roles/RequirePermission.decorator';
import { PermissionGuard } from '@/modules/Roles/Permission.guard';
import { AuthorizationGuard } from '@/modules/Roles/Authorization.guard';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { ScopeGuard } from '@/modules/Auth/scopes/Scope.guard';
import { RequireScope } from '@/modules/Auth/scopes/RequireScope.decorator';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { ReportsAction } from '@/modules/FinancialStatements/types/Report.types';
import { SelfEmploymentSummaryQueryDto } from '@/modules/FinancialStatements/modules/SelfEmploymentSummary/dtos/SelfEmploymentSummaryQuery.dto';
import { PeriodSummaryApplication } from './PeriodSummaryApplication';
import { PeriodSummaryResponseDto } from './dtos/PeriodSummaryResponse.dto';

@Controller('/self-assessment')
@ScopeResource({ read: ApiScope.SelfAssessmentRead, write: null })
@ApiTags('Self Assessment')
@ApiCommonHeaders()
@UseGuards(AuthorizationGuard, PermissionGuard, ScopeGuard)
@RequireScope(ApiScope.SelfAssessmentRead)
export class PeriodSummaryController {
  constructor(private readonly periodSummaryApp: PeriodSummaryApplication) {}

  // The self-employment summary report's figures, so the same profit and
  // loss permission governs them.
  @Get('period-summary')
  @RequirePermission(ReportsAction.READ_PROFIT_LOSS, AbilitySubject.Report)
  @ApiOperation({
    summary:
      "Get a period's self-employment summary for filing: the SA103F box " +
      'totals, uncategorised totals, transaction count and record hash',
  })
  @ApiResponse({ status: 200, type: PeriodSummaryResponseDto })
  public async getPeriodSummary(@Query() query: SelfEmploymentSummaryQueryDto) {
    return this.periodSummaryApp.periodSummary(query);
  }
}
