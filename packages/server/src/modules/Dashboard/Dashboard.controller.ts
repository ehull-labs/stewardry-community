import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  getSchemaPath,
  ApiExtraModels,
} from '@nestjs/swagger';
import { Controller, Get, UseGuards } from '@nestjs/common';
import { DashboardService } from './Dashboard.service';
import { DashboardSummaryService } from './DashboardSummary.service';
import { GetDashboardBootMetaResponseDto } from './dtos/GetDashboardBootMetaResponse.dto';
import { GetDashboardSummaryResponseDto } from './dtos/GetDashboardSummaryResponse.dto';
import { AuthorizationGuard } from '@/modules/Roles/Authorization.guard';
import { PermissionGuard } from '@/modules/Roles/Permission.guard';
import { RequirePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { ReportsAction } from '@/modules/FinancialStatements/types/Report.types';
import { ScopeGuard } from '@/modules/Auth/scopes/Scope.guard';
import { RequireScope } from '@/modules/Auth/scopes/RequireScope.decorator';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@ApiTags('Dashboard')
@Controller('dashboard')
@ScopeResource({ read: ApiScope.DashboardRead, write: null })
@ApiExtraModels(GetDashboardBootMetaResponseDto, GetDashboardSummaryResponseDto)
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly dashboardSummaryService: DashboardSummaryService,
  ) {}

  @ApiOperation({ summary: 'Get dashboard boot metadata' })
  @ApiResponse({
    status: 200,
    description: 'The dashboard details have been successfully retrieved.',
    schema: { $ref: getSchemaPath(GetDashboardBootMetaResponseDto) },
  })
  @Get('boot')
  @WithoutRolePermission(
    'boots the app: returns the role abilities the webapp uses to hide what the person cannot do',
  )
  getBootMeta() {
    return this.dashboardService.getBootMeta();
  }

  @ApiOperation({
    summary: 'Get the home dashboard figures',
    description:
      'Cash, profit and loss, receivables, payables, VAT and top sellers, in the base currency.',
  })
  @ApiResponse({
    status: 200,
    description: 'The dashboard summary has been successfully retrieved.',
    schema: { $ref: getSchemaPath(GetDashboardSummaryResponseDto) },
  })
  @Get('summary')
  @UseGuards(AuthorizationGuard, PermissionGuard, ScopeGuard)
  @RequireScope(ApiScope.DashboardRead)
  @RequirePermission(ReportsAction.READ_PROFIT_LOSS, AbilitySubject.Report)
  getSummary() {
    return this.dashboardSummaryService.getSummary();
  }
}
