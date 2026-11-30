import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { ApiScope } from '@/common/types/Scopes';
import { RequireScope } from '@/modules/Auth/scopes/RequireScope.decorator';
import { ScopeGuard } from '@/modules/Auth/scopes/Scope.guard';
import { AuthorizationGuard } from '@/modules/Roles/Authorization.guard';
import { PermissionGuard } from '@/modules/Roles/Permission.guard';
import { RequirePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject, RoleAction } from '@/modules/Roles/Roles.types';
import { WebhooksApplication } from './Webhooks.application';
import { CreateWebhookSubscriptionDto } from './dtos/CreateWebhookSubscription.dto';
import { GetWebhookDeliveriesQueryDto } from './dtos/GetWebhookDeliveriesQuery.dto';
import {
  CreatedWebhookSubscriptionDto,
  DeleteWebhookSubscriptionResponseDto,
  WebhookDeliveryDto,
  WebhookEventDto,
  WebhookSubscriptionDto,
} from './dtos/Webhook.dto';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';

/**
 * Registering a webhook subscription streams every future payload of an event
 * to a customer supplied url, which is an administration grade capability.
 *
 * `ScopeGuard` alone cannot gate it: it waves through every request that does
 * not authenticate with an API key, so `@RequireScope` narrows API key traffic
 * and nothing else. The CASL stack runs alongside it and covers both. The
 * `Webhook` subject is intentionally absent from the role ability schema, so it
 * is only ever granted by the predefined `admin` role's `manage all` rule.
 */
@Controller('webhooks')
@ScopeResource({
  read: ApiScope.WebhooksManage,
  write: ApiScope.WebhooksManage,
})
@ApiTags('Webhooks')
@ApiCommonHeaders()
@UseGuards(AuthorizationGuard, PermissionGuard, ScopeGuard)
@ApiExtraModels(
  WebhookEventDto,
  WebhookSubscriptionDto,
  CreatedWebhookSubscriptionDto,
  WebhookDeliveryDto,
  DeleteWebhookSubscriptionResponseDto,
)
export class WebhooksController {
  constructor(private readonly webhooksApplication: WebhooksApplication) {}

  @Get('events')
  @RequirePermission(RoleAction.View, AbilitySubject.Webhook)
  @RequireScope(ApiScope.WebhooksManage)
  @ApiOperation({ summary: 'Get the catalogue of the subscribable events' })
  @ApiResponse({
    status: 200,
    description: 'List of the subscribable events',
    schema: {
      type: 'array',
      items: {
        $ref: getSchemaPath(WebhookEventDto),
      },
    },
  })
  getWebhookEvents() {
    return this.webhooksApplication.getWebhookEvents();
  }

  @Get('subscriptions')
  @RequirePermission(RoleAction.View, AbilitySubject.Webhook)
  @RequireScope(ApiScope.WebhooksManage)
  @ApiOperation({
    summary: 'Get the webhook subscriptions of the current tenant',
  })
  @ApiResponse({
    status: 200,
    description: 'List of the webhook subscriptions',
    schema: {
      type: 'array',
      items: {
        $ref: getSchemaPath(WebhookSubscriptionDto),
      },
    },
  })
  getWebhookSubscriptions() {
    return this.webhooksApplication.getWebhookSubscriptions();
  }

  @Post('subscriptions')
  @RequirePermission(RoleAction.Create, AbilitySubject.Webhook)
  @RequireScope(ApiScope.WebhooksManage)
  @ApiOperation({
    summary: 'Register a webhook subscription',
    description:
      'The signing secret is returned once, in this response, and cannot be read again.',
  })
  @ApiResponse({
    status: 201,
    description: 'The created webhook subscription',
    type: CreatedWebhookSubscriptionDto,
  })
  @ApiResponse({
    status: 403,
    description:
      "FEATURE_NOT_IN_PLAN with `{ feature: 'api' }`: the organisation's plan doesn't include API access, which webhooks come with",
  })
  createWebhookSubscription(@Body() body: CreateWebhookSubscriptionDto) {
    return this.webhooksApplication.createWebhookSubscription(body);
  }

  @Delete('subscriptions/:id')
  @RequirePermission(RoleAction.Delete, AbilitySubject.Webhook)
  @RequireScope(ApiScope.WebhooksManage)
  @ApiOperation({ summary: 'Delete a webhook subscription' })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'Webhook subscription id',
  })
  @ApiResponse({
    status: 200,
    description: 'Webhook subscription deleted',
    type: DeleteWebhookSubscriptionResponseDto,
  })
  deleteWebhookSubscription(@Param('id', ParseIntPipe) id: number) {
    return this.webhooksApplication.deleteWebhookSubscription(id);
  }

  @Get('deliveries')
  @RequirePermission(RoleAction.View, AbilitySubject.Webhook)
  @RequireScope(ApiScope.WebhooksManage)
  @ApiOperation({
    summary: 'Get the recent webhook deliveries of the current tenant',
  })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of the webhook deliveries',
    schema: {
      type: 'object',
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(WebhookDeliveryDto) },
        },
        pagination: { type: 'object' },
      },
    },
  })
  getWebhookDeliveries(@Query() query: GetWebhookDeliveriesQueryDto) {
    return this.webhooksApplication.getWebhookDeliveries(query);
  }

  @Post('deliveries/:id/redeliver')
  @RequirePermission(RoleAction.Create, AbilitySubject.Webhook)
  @RequireScope(ApiScope.WebhooksManage)
  @ApiOperation({ summary: 'Queue a past webhook delivery again' })
  @ApiParam({ name: 'id', type: Number, description: 'Webhook delivery id' })
  @ApiResponse({
    status: 201,
    description: 'The newly queued webhook delivery',
    type: WebhookDeliveryDto,
  })
  redeliverWebhook(@Param('id', ParseIntPipe) id: number) {
    return this.webhooksApplication.redeliverWebhook(id);
  }
}
