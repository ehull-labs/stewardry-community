import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { RequirePermission } from '@/modules/Roles/RequirePermission.decorator';
import { PermissionGuard } from '@/modules/Roles/Permission.guard';
import { AuthorizationGuard } from '@/modules/Roles/Authorization.guard';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { SaleInvoiceAction } from '@/modules/SaleInvoices/SaleInvoice.types';
import { RecurringInvoicesApplication } from './RecurringInvoices.application';
import { RecurringInvoiceProfileDto } from './dtos/RecurringInvoiceProfile.dto';

/**
 * Recurring Profiles: a saved invoice and a schedule. They use the sale
 * invoice permissions and API scopes, since every one makes invoices.
 */
@Controller('recurring-invoices')
@ScopeResource({ read: ApiScope.InvoicesRead, write: ApiScope.InvoicesWrite })
@ApiTags('Recurring Invoices')
@ApiCommonHeaders()
@UseGuards(AuthorizationGuard, PermissionGuard)
export class RecurringInvoicesController {
  constructor(
    private readonly recurringInvoices: RecurringInvoicesApplication,
  ) {}

  @Post()
  @RequirePermission(SaleInvoiceAction.Create, AbilitySubject.SaleInvoice)
  @ApiOperation({ summary: 'Create a recurring invoice.' })
  create(@Body() dto: RecurringInvoiceProfileDto) {
    return this.recurringInvoices.createProfile(dto);
  }

  @Get()
  @RequirePermission(SaleInvoiceAction.View, AbilitySubject.SaleInvoice)
  @ApiOperation({ summary: 'List the recurring invoices.' })
  async list() {
    return { recurringInvoices: await this.recurringInvoices.getProfiles() };
  }

  @Get(':id')
  @RequirePermission(SaleInvoiceAction.View, AbilitySubject.SaleInvoice)
  @ApiOperation({
    summary: 'A recurring invoice, with its lines and occurrences.',
  })
  get(@Param('id', ParseIntPipe) id: number) {
    return this.recurringInvoices.getProfile(id);
  }

  @Put(':id')
  @RequirePermission(SaleInvoiceAction.Edit, AbilitySubject.SaleInvoice)
  @ApiOperation({
    summary: 'Edit a recurring invoice; future occurrences only.',
  })
  edit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RecurringInvoiceProfileDto,
  ) {
    return this.recurringInvoices.editProfile(id, dto);
  }

  @Delete(':id')
  @RequirePermission(SaleInvoiceAction.Delete, AbilitySubject.SaleInvoice)
  @ApiOperation({
    summary: 'Delete a recurring invoice; the invoices it made are kept.',
  })
  async delete(@Param('id', ParseIntPipe) id: number) {
    await this.recurringInvoices.deleteProfile(id);
    return { id };
  }

  @Post(':id/pause')
  @RequirePermission(SaleInvoiceAction.Edit, AbilitySubject.SaleInvoice)
  @ApiOperation({ summary: 'Pause a recurring invoice.' })
  pause(@Param('id', ParseIntPipe) id: number) {
    return this.recurringInvoices.pauseProfile(id);
  }

  @Post(':id/run-now')
  @RequirePermission(SaleInvoiceAction.Create, AbilitySubject.SaleInvoice)
  @ApiOperation({
    summary: 'Make the most recent failed occurrence now.',
  })
  runNow(@Param('id', ParseIntPipe) id: number) {
    return this.recurringInvoices.runNow(id);
  }

  @Get(':id/invoices')
  @RequirePermission(SaleInvoiceAction.View, AbilitySubject.SaleInvoice)
  @ApiOperation({ summary: 'The invoices a recurring invoice has made.' })
  async generatedInvoices(@Param('id', ParseIntPipe) id: number) {
    return {
      saleInvoices: await this.recurringInvoices.getGeneratedInvoices(id),
    };
  }

  @Post(':id/resume')
  @RequirePermission(SaleInvoiceAction.Edit, AbilitySubject.SaleInvoice)
  @ApiOperation({
    summary: 'Resume a paused recurring invoice at its next future date.',
  })
  resume(@Param('id', ParseIntPipe) id: number) {
    return this.recurringInvoices.resumeProfile(id);
  }
}
