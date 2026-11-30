import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { TransactionsByReferenceApplication } from './TransactionsByReferenceApplication';
import { TransactionsByReferenceQueryDto } from './TransactionsByReferenceQuery.dto';
import { TransactionsByReferenceResponseDto } from './TransactionsByReferenceResponse.dto';
import { NumberFormatQueryDto } from '@/modules/BankingTransactions/dtos/NumberFormatQuery.dto';
import {
  ApiExtraModels,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { RequirePermission } from '@/modules/Roles/RequirePermission.decorator';
import { PermissionGuard } from '@/modules/Roles/Permission.guard';
import { AuthorizationGuard } from '@/modules/Roles/Authorization.guard';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { ReportsAction } from '../../types/Report.types';
import { ScopeGuard } from '@/modules/Auth/scopes/Scope.guard';
import { RequireScope } from '@/modules/Auth/scopes/RequireScope.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';

@Controller('reports/transactions-by-reference')
@ScopeResource({ read: ApiScope.ReportsRead, write: null })
@ApiTags('Reports')
@UseGuards(AuthorizationGuard, PermissionGuard, ScopeGuard)
@RequirePermission(ReportsAction.READ_JOURNAL, AbilitySubject.Report)
@RequireScope(ApiScope.ReportsRead)
@ApiExtraModels(NumberFormatQueryDto, TransactionsByReferenceResponseDto)
export class TransactionsByReferenceController {
  constructor(
    private readonly transactionsByReferenceApp: TransactionsByReferenceApplication,
  ) {}

  @Get()
  @ApiResponse({
    status: 200,
    description: 'Transactions by reference',
    schema: { $ref: getSchemaPath(TransactionsByReferenceResponseDto) },
  })
  @ApiOperation({ summary: 'Get transactions by reference' })
  @ApiQuery({
    name: 'numberFormat',
    required: false,
    description:
      'Number formatting options (serialized as bracket notation, e.g. numberFormat[precision]=2)',
    schema: { $ref: getSchemaPath(NumberFormatQueryDto) },
  })
  async getTransactionsByReference(
    @Query() query: TransactionsByReferenceQueryDto,
  ) {
    const data = await this.transactionsByReferenceApp.getTransactions(query);

    return data;
  }
}
