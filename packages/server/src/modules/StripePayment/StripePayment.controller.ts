import { Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { StripePaymentApplication } from './StripePaymentApplication';
import { RequireRolePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { ConnectStripeAccountResponseDto } from './dtos/ConnectStripeAccountResponse.dto';
import { RefreshStripeAccountResponseDto } from './dtos/RefreshStripeAccountResponse.dto';

@Controller('/stripe')
@ApiTags('stripe')
export class StripeIntegrationController {
  constructor(private readonly stripePaymentApp: StripePaymentApplication) {}

  @Post('/connect')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @ApiOperation({
    summary: 'Connect the business’s Stripe account',
    description:
      'Creates (or reuses) the organisation’s Standard Stripe account and returns a Stripe-hosted onboarding link.',
  })
  @ApiResponse({ status: 200, type: ConnectStripeAccountResponseDto })
  public connect() {
    return this.stripePaymentApp.connect();
  }

  @Post('/refresh')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @ApiOperation({
    summary: 'Refresh the connected Stripe account status',
    description:
      'Reads from Stripe whether the connected account can take payments and pay out.',
  })
  @ApiResponse({ status: 200, type: RefreshStripeAccountResponseDto })
  public refresh() {
    return this.stripePaymentApp.refresh();
  }
}
