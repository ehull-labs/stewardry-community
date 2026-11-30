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
import { ReportsAction } from '../../types/Report.types';
import { SelfEmploymentSummaryApplication } from './SelfEmploymentSummaryApplication';
import { SelfEmploymentSummaryQueryDto } from './dtos/SelfEmploymentSummaryQuery.dto';
import { SelfEmploymentSummaryResponseDto } from './dtos/SelfEmploymentSummaryResponse.dto';

@Controller('/reports/self-employment-summary')
@ScopeResource({ read: ApiScope.ReportsRead, write: null })
@ApiTags('Reports')
@ApiCommonHeaders()
@UseGuards(AuthorizationGuard, PermissionGuard, ScopeGuard)
@RequireScope(ApiScope.ReportsRead)
export class SelfEmploymentSummaryController {
  constructor(private readonly summaryApp: SelfEmploymentSummaryApplication) {}

  // The summary is the profit and loss in HMRC's boxes, so the profit and
  // loss permission governs it.
  @Get()
  @RequirePermission(ReportsAction.READ_PROFIT_LOSS, AbilitySubject.Report)
  @ApiOperation({
    summary:
      "Get the self-employment summary: a period's income and expenses in HMRC's SA103F boxes",
  })
  @ApiResponse({ status: 200, type: SelfEmploymentSummaryResponseDto })
  public async getSelfEmploymentSummary(
    @Query() query: SelfEmploymentSummaryQueryDto,
  ) {
    return this.summaryApp.report(query);
  }
}
