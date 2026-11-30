import { PlanEntitlementsModule } from '@/modules/PlanEntitlements/PlanEntitlements.module';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { TenancyModule } from '../Tenancy/Tenancy.module';
import { AppEntitlementModule } from '../Marketplace/AppEntitlement.module';
import { InjectSystemModel } from '../System/SystemModels/SystemModels.module';
import { ScopeGuard } from '../Auth/scopes/Scope.guard';
import { AuthorizationGuard } from '../Roles/Authorization.guard';
import { PermissionGuard } from '../Roles/Permission.guard';
import { WebhooksController } from './Webhooks.controller';
import { WebhooksApplication } from './Webhooks.application';
import { WebhookEventBridge } from './WebhookEventBridge.service';
import { WebhookSubscription } from './models/WebhookSubscription.model';
import { WebhookDelivery } from './models/WebhookDelivery.model';
import { CreateWebhookSubscriptionService } from './commands/CreateWebhookSubscription.service';
import { DeleteWebhookSubscriptionService } from './commands/DeleteWebhookSubscription.service';
import { DispatchWebhookEventService } from './commands/DispatchWebhookEvent.service';
import { DeliverWebhookService } from './commands/DeliverWebhook.service';
import { RedeliverWebhookService } from './commands/RedeliverWebhook.service';
import { GetWebhookEventsService } from './queries/GetWebhookEvents.service';
import { GetWebhookSubscriptionsService } from './queries/GetWebhookSubscriptions.service';
import { GetWebhookDeliveriesService } from './queries/GetWebhookDeliveries.service';
import { WebhookDeliveryProcessor } from './processors/WebhookDelivery.processor';
import {
  DELIVERY_BACKOFF_DELAY,
  DELIVERY_REMOVE_ON_COMPLETE,
  DELIVERY_REMOVE_ON_FAIL,
  MAX_DELIVERY_ATTEMPTS,
  WebhookDeliveryQueue,
} from './Webhooks.constants';

const models = [
  InjectSystemModel(WebhookSubscription),
  InjectSystemModel(WebhookDelivery),
];

@Module({
  imports: [
    TenancyModule,
    AppEntitlementModule,
    PlanEntitlementsModule,
    BullModule.registerQueue({
      name: WebhookDeliveryQueue,
      defaultJobOptions: {
        attempts: MAX_DELIVERY_ATTEMPTS,
        backoff: {
          type: 'exponential',
          delay: DELIVERY_BACKOFF_DELAY,
        },
        removeOnComplete: DELIVERY_REMOVE_ON_COMPLETE,
        removeOnFail: DELIVERY_REMOVE_ON_FAIL,
      },
    }),
    BullBoardModule.forFeature({
      name: WebhookDeliveryQueue,
      adapter: BullMQAdapter,
    }),
  ],
  controllers: [WebhooksController],
  providers: [
    ...models,
    WebhooksApplication,
    WebhookEventBridge,
    CreateWebhookSubscriptionService,
    DeleteWebhookSubscriptionService,
    DispatchWebhookEventService,
    DeliverWebhookService,
    RedeliverWebhookService,
    GetWebhookEventsService,
    GetWebhookSubscriptionsService,
    GetWebhookDeliveriesService,
    WebhookDeliveryProcessor,
    ScopeGuard,
    AuthorizationGuard,
    PermissionGuard,
  ],
  exports: [...models, WebhooksApplication],
})
export class WebhooksModule {}
