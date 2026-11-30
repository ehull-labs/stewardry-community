import { raw } from 'objection';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { ServiceError } from '@/modules/Items/ServiceError';
import { CLS_APP_INSTALLATION_ID } from '@/common/types/Scopes';
import { WebhookSubscription } from '../models/WebhookSubscription.model';
import { CreateWebhookSubscriptionDto } from '../dtos/CreateWebhookSubscription.dto';
import { ERRORS } from '../Webhooks.constants';
import {
  assertSafeWebhookUrl,
  generateSigningSecret,
  isSubscribableEvent,
} from '../utils';
import { isDuplicateKeyError } from '@/utils/is-duplicate-key-error';
import { PlanEntitlementsService } from '@/modules/PlanEntitlements/PlanEntitlements.service';

/**
 * How many leading characters of `target_url` take part in the unique key,
 * mirrors the prefix length of the index created by the table migration.
 */
const TARGET_URL_INDEX_PREFIX_LENGTH = 500;

@Injectable()
export class CreateWebhookSubscriptionService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly cls: ClsService,

    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,

    private readonly planEntitlements: PlanEntitlementsService,
  ) {}

  /**
   * Registers a webhook subscription for the current tenant.
   *
   * The target url is vetted against the SSRF guard before anything is written,
   * and the freshly minted signing secret is handed back exactly once, here.
   * @param {CreateWebhookSubscriptionDto} createDto - The event name and target url.
   * @returns {Promise<Record<string, any>>} The created subscription including its signing secret.
   * @throws {ServiceError} When the event is unknown or already subscribed to that url.
   */
  public async createWebhookSubscription(
    createDto: CreateWebhookSubscriptionDto,
  ): Promise<Record<string, any>> {
    const tenant = await this.tenancyContext.getTenant();

    // When a marketplace app registers the subscription it is tied to the
    // installation, so uninstalling the app takes its subscriptions with it.
    const appInstallationId =
      this.cls.get<number>(CLS_APP_INSTALLATION_ID) ?? null;

    // Webhooks are how an integration hears about changes, so they come with
    // API access. An app's own subscriptions are governed by its entitlement.
    await this.planEntitlements.assertApiAllowed(tenant.id, {
      appInstallationId,
    });

    if (!isSubscribableEvent(createDto.eventName)) {
      throw new ServiceError(
        ERRORS.WEBHOOK_EVENT_NOT_SUBSCRIBABLE,
        `The event "${createDto.eventName}" cannot be subscribed to.`,
      );
    }
    // Rejects anything that is not a publicly routable https endpoint.
    await assertSafeWebhookUrl(createDto.targetUrl);

    // Matches on the same 500 character prefix the unique index covers, two
    // urls that only differ past it collide there and must collide here too.
    const existingSubscription = await this.webhookSubscriptionModel
      .query()
      .where({
        tenantId: tenant.id,
        eventName: createDto.eventName,
      })
      .where(
        raw('LEFT(??, ?)', ['targetUrl', TARGET_URL_INDEX_PREFIX_LENGTH]),
        createDto.targetUrl.slice(0, TARGET_URL_INDEX_PREFIX_LENGTH),
      )
      .first();

    if (existingSubscription) {
      throw new ServiceError(
        ERRORS.WEBHOOK_SUBSCRIPTION_ALREADY_EXISTS,
        'That event is already delivered to the given url.',
        null,
        HttpStatus.CONFLICT,
      );
    }
    const signingSecret = generateSigningSecret();

    let subscription: WebhookSubscription;

    try {
      subscription = await this.webhookSubscriptionModel.query().insert({
        tenantId: tenant.id,
        appInstallationId,
        eventName: createDto.eventName,
        targetUrl: createDto.targetUrl,
        signingSecret,
        active: true,
        consecutiveFailures: 0,
        disabledAt: null,
      });
    } catch (error) {
      // Two concurrent requests both pass the check above, the loser of the
      // race gets the same conflict rather than a raw driver error.
      if (isDuplicateKeyError(error)) {
        throw new ServiceError(
          ERRORS.WEBHOOK_SUBSCRIPTION_ALREADY_EXISTS,
          'That event is already delivered to the given url.',
          null,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
    // The model strips the secret from every serialization, so it is attached
    // back onto this single response by hand.
    return { ...subscription.toJSON(), signingSecret };
  }
}
