import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Next,
  HttpCode,
} from '@nestjs/common';
import { Request, NextFunction } from 'express';
import {
  ApiOperation,
  ApiTags,
  ApiResponse,
  ApiBody,
  ApiExtraModels,
  getSchemaPath,
} from '@nestjs/swagger';
import { SubscriptionApplication } from './SubscriptionApplication';
import { IgnoreTenantInitializedRoute } from '../Tenancy/EnsureTenantIsInitialized.guard';
import { IgnoreTenantSeededRoute } from '../Tenancy/EnsureTenantIsSeeded.guards';
import { SubscriptionResponseDto } from './dtos/SubscriptionResponse.dto';
import { SubscriptionsListResponseDto } from './dtos/SubscriptionsListResponse.dto';
import {
  LemonSubscriptionResponseDto,
  LemonSubscriptionUrlsDto,
} from './dtos/LemonSubscriptionResponse.dto';
import { LemonSubscriptionsListResponseDto } from './dtos/LemonSubscriptionsListResponse.dto';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import {
  RequireRolePermission,
  RequireRolePermissionOnceBuilt,
} from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('subscription')
@ScopeResource({ read: ApiScope.SubscriptionRead, write: null })
@ApiTags('Subscriptions')
@ApiExtraModels(
  SubscriptionResponseDto,
  SubscriptionsListResponseDto,
  LemonSubscriptionResponseDto,
  LemonSubscriptionUrlsDto,
  LemonSubscriptionsListResponseDto,
)
@IgnoreTenantInitializedRoute()
@IgnoreTenantSeededRoute()
export class SubscriptionsController {
  constructor(private readonly subscriptionApp: SubscriptionApplication) {}

  @Get()
  @WithoutRolePermission(
    'the plan, which the app shell reads to show what is included',
  )
  @ApiOperation({ summary: 'Get all subscriptions for the current tenant' })
  @ApiResponse({
    status: 200,
    description: 'List of subscriptions retrieved successfully',
    schema: { $ref: getSchemaPath(SubscriptionsListResponseDto) },
  })
  @HttpCode(200)
  async getSubscriptions() {
    const subscriptions = await this.subscriptionApp.getSubscriptions();

    return { subscriptions };
  }

  @Get('lemon')
  @WithoutRolePermission(
    'the plan, which the app shell reads to show what is included',
  )
  @ApiOperation({
    summary: 'Get Lemon Squeezy subscription details for the current tenant',
  })
  @ApiResponse({
    status: 200,
    description: 'Lemon subscription details retrieved successfully',
    schema: { $ref: getSchemaPath(LemonSubscriptionsListResponseDto) },
  })
  @HttpCode(200)
  async getLemonSubscriptions() {
    const lemonSubscriptions =
      await this.subscriptionApp.getLemonSubscriptions();

    return { lemonSubscriptions };
  }

  @Post('lemon/checkout_url')
  @RequireRolePermissionOnceBuilt('Mutate', AbilitySubject.Preferences)
  @HttpCode(200)
  @ApiOperation({ summary: 'Get LemonSqueezy checkout URL' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        variantId: {
          type: 'string',
          description: 'The variant ID for the subscription plan',
        },
      },
      required: ['variantId'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Checkout URL retrieved successfully',
  })
  async getCheckoutUrl(@Body('variantId') variantId: number) {
    const checkout =
      await this.subscriptionApp.getLemonSqueezyCheckoutUri(variantId);

    return checkout;
  }

  @Post('cancel')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @ApiOperation({ summary: 'Cancel the current organization subscription' })
  @ApiResponse({
    status: 200,
    description: 'Subscription canceled successfully',
  })
  async cancelSubscription(
    @Req() req: Request,
    // Declared because @Next() changes how Nest sends the response.
    @Next() _next: NextFunction,
  ) {
    const tenantId = req.headers['organization-id'] as string;
    await this.subscriptionApp.cancelSubscription(tenantId);

    return {
      status: 200,
      message: 'The organization subscription has been canceled.',
    };
  }

  @Post('resume')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @HttpCode(200)
  @ApiOperation({ summary: 'Resume the current organization subscription' })
  @ApiResponse({
    status: 200,
    description: 'Subscription resumed successfully',
  })
  async resumeSubscription(
    @Req() req: Request,
    // Declared because @Next() changes how Nest sends the response.
    @Next() _next: NextFunction,
  ) {
    const tenantId = req.headers['organization-id'] as string;
    await this.subscriptionApp.resumeSubscription(tenantId);

    return {
      status: 200,
      message: 'The organization subscription has been resumed.',
    };
  }

  @Post('change')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @ApiOperation({
    summary: 'Change the subscription plan of the current organization',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        variant_id: {
          type: 'number',
          description: 'The variant ID for the new subscription plan',
        },
      },
      required: ['variant_id'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription plan changed successfully',
  })
  async changeSubscriptionPlan(@Body('variant_id') variantId: number) {
    await this.subscriptionApp.changeSubscriptionPlan(variantId);

    return {
      message: 'The subscription plan has been changed.',
    };
  }
}
