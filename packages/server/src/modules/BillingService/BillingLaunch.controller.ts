import { Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { FirstPartySessionGuard } from '@/modules/Marketplace/FirstPartySession.guard';
import { RequireRolePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { BillingServiceApplication } from './BillingService.application';

/**
 * The webapp's way into the billing service. Unlike the routes the billing
 * service calls in on, this one is for a person's own session, so an API key
 * can't open billing as the user who made it.
 */
@Controller('billing')
@ApiTags('Billing')
@UseGuards(FirstPartySessionGuard)
export class BillingLaunchController {
  constructor(private readonly billingApp: BillingServiceApplication) {}

  @Post('launch')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Signs a short-lived URL into the billing service for the current user ' +
      'and organisation. First-party sessions only.',
  })
  @ApiResponse({ status: 200, description: 'The signed launch URL.' })
  @ApiResponse({
    status: 403,
    description:
      "The request came from an API key, or the member's role may not manage the organisation.",
  })
  @ApiResponse({
    status: 404,
    description: 'No billing launch is configured on this deployment.',
  })
  launch() {
    return this.billingApp.launch();
  }
}
