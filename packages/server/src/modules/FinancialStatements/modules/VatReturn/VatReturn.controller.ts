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
import { VatReturnApplication } from './VatReturnApplication';
import { VatReturnQueryDto } from './dtos/VatReturnQuery.dto';
import { VatReturnResponseDto } from './dtos/VatReturnResponse.dto';

@Controller('/reports/vat-return')
@ScopeResource({ read: ApiScope.VatReturnRead, write: null })
@ApiTags('Reports')
@ApiCommonHeaders()
// The VAT figures are the sales tax report's data in another shape, so the
// same report permission governs them.
@UseGuards(AuthorizationGuard, PermissionGuard, ScopeGuard)
@RequireScope(ApiScope.VatReturnRead)
export class VatReturnController {
  constructor(private readonly vatReturnApp: VatReturnApplication) {}

  @Get()
  @RequirePermission(
    ReportsAction.READ_SALES_TAX_LIABILITY_SUMMARY,
    AbilitySubject.Report,
  )
  @ApiOperation({
    summary: 'Get the nine VAT return boxes for a period, from the books',
  })
  @ApiResponse({ status: 200, type: VatReturnResponseDto })
  public async getVatReturn(@Query() query: VatReturnQueryDto) {
    return this.vatReturnApp.boxes(query);
  }
}
