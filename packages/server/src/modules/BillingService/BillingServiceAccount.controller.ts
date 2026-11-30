import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeController,
  ApiOperation,
} from '@nestjs/swagger';
import { PublicRoute } from '@/modules/Auth/guards/jwt.guard';
import { BillingServiceApplication } from './BillingService.application';
import { BillingServiceAccountTokenGuard } from './BillingServiceToken.guard';
import { ListOrganizationsQueryDto } from './dtos/ListOrganizationsQuery.dto';

/**
 * Billing-service routes that span organisations, so have no organisation to
 * act on. See BILLING_SERVICE.md beside this file for the contract.
 */
@Controller('billing-service/organizations')
@PublicRoute()
@UseGuards(BillingServiceAccountTokenGuard)
@ApiExcludeController()
@ApiBearerAuth()
export class BillingServiceAccountController {
  constructor(private readonly billingApp: BillingServiceApplication) {}

  @Get()
  @ApiOperation({ summary: 'List every organisation, a page at a time' })
  list(@Query() query: ListOrganizationsQueryDto) {
    return this.billingApp.listOrganizations(query);
  }
}
