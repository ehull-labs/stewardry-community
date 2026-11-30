import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Knex } from 'knex';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { findUnknownScopes, intersectScopes } from '@/common/types/Scopes';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { GenerateApiKey } from '@/modules/Auth/commands/GenerateApiKey.service';
import { WebhookSubscription } from '@/modules/Webhooks/models/WebhookSubscription.model';
import {
  assertSafeWebhookUrl,
  generateSigningSecret,
} from '@/modules/Webhooks/utils';
import { MarketplaceApp } from '../models/MarketplaceApp.model';
import { AppInstallation } from '../models/AppInstallation.model';
import { AppInstallationTransformer } from '../queries/AppInstallation.transformer';
import {
  AppStatus,
  IInstallAppResult,
  IMarketplaceAppInstallationEventPayload,
  InstallationStatus,
} from '../Marketplace.types';
import { ERRORS, INSTALLATION_API_KEY_NAME_PREFIX } from '../constants';
import { DeliverInstallationKeyService } from './DeliverInstallationKey.service';
import { AppEntitlementService } from './AppEntitlement.service';

@Injectable()
export class InstallAppService {
  /**
   * @param {TransformerInjectable} transformer - The transformer injectable.
   * @param {TenancyContext} tenancyContext - The tenancy context.
   * @param {GenerateApiKey} generateApiKey - The api key generator.
   * @param {typeof MarketplaceApp} marketplaceAppModel - The marketplace app model.
   * @param {typeof AppInstallation} appInstallationModel - The app installation model.
   * @param {typeof WebhookSubscription} webhookSubscriptionModel - The webhook subscription model.
   */
  constructor(
    private readonly transformer: TransformerInjectable,
    private readonly tenancyContext: TenancyContext,
    private readonly generateApiKey: GenerateApiKey,

    @Inject(MarketplaceApp.name)
    private readonly marketplaceAppModel: typeof MarketplaceApp,

    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,

    private readonly deliverInstallationKey: DeliverInstallationKeyService,
    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,
    private readonly eventEmitter: EventEmitter2,
    private readonly appEntitlement: AppEntitlementService,
  ) {}

  /**
   * Installs the given published app into the current tenant.
   *
   * The tenant and the installing user always come from the request context,
   * never from the payload, so a caller cannot install an app into a workspace
   * it does not belong to.
   *
   * The granted scopes are the intersection of what the user consented to and
   * what the app declared, so an installation can never hold more power than
   * its listing advertises.
   * @param {string} slug - The app unique slug.
   * @param {string[]} requestedScopes - The scopes the user consented to.
   * @returns {Promise<IInstallAppResult>} The installation and the plaintext
   *   api key, which is readable exactly once.
   * @throws {ServiceError} APP_NOT_ENTITLED when the organisation may not use
   *   the app.
   */
  public async install(
    slug: string,
    requestedScopes: string[],
  ): Promise<IInstallAppResult> {
    const tenant = await this.tenancyContext.getTenant();
    const user = await this.tenancyContext.getSystemUser();

    const app = await this.marketplaceAppModel.query().findOne({ slug });

    if (!app) {
      throw new NotFoundException(
        'The marketplace app not found.',
        ERRORS.APP_NOT_FOUND,
      );
    }
    if (app.status !== AppStatus.Published) {
      throw new BadRequestException(
        'The marketplace app is not available for installation.',
        ERRORS.APP_NOT_PUBLISHED,
      );
    }
    // Off sale stops new installations only; existing ones keep working.
    if (app.onSale !== undefined && app.onSale !== null && !app.onSale) {
      throw new BadRequestException(
        'The marketplace app is no longer available to new customers.',
        ERRORS.APP_NOT_ON_SALE,
      );
    }
    const grantedScopes = this.resolveGrantedScopes(
      requestedScopes,
      app.scopesRequested || [],
    );
    // An app may only be installed once per tenant. A previously uninstalled
    // installation is revived rather than duplicated, the unique (app, tenant)
    // key leaves no room for a second row.
    const existingInstallation = await this.appInstallationModel
      .query()
      .findOne({ appId: app.id, tenantId: tenant.id });

    this.validateInstallable(existingInstallation);

    // Last of the checks: it's a network call, and nothing is written yet.
    await this.appEntitlement.assertAllowed(tenant.organizationId, app);

    // Resolves the events to subscribe, and refuses an unsafe endpoint before
    // anything is written. The dns lookup it performs must not hold a
    // transaction open.
    const webhookEvents = await this.resolveWebhookEvents(app);
    const installedAt = new Date();

    // The installation row and its webhook subscriptions land together, a
    // half-installed app must never survive.
    const installation = await this.appInstallationModel.transaction(
      async (trx: Knex.Transaction) => {
        const installationRow = existingInstallation
          ? await this.appInstallationModel
              .query(trx)
              .patchAndFetchById(existingInstallation.id, {
                scopesGranted: grantedScopes,
                scopesOffered: app.scopesRequested || [],
                status: InstallationStatus.Active,
                installedByUserId: user.id,
                installedAt,
                uninstalledAt: null,
              })
          : await this.appInstallationModel.query(trx).insertAndFetch({
              appId: app.id,
              tenantId: tenant.id,
              installedByUserId: user.id,
              scopesGranted: grantedScopes,
              scopesOffered: app.scopesRequested || [],
              status: InstallationStatus.Active,
              installedAt,
            });

        await this.subscribeWebhookEvents(
          installationRow.id,
          tenant.id,
          app.webhookUrl,
          webhookEvents,
          trx,
        );
        return installationRow;
      },
    );
    // Mints the credential last, since the api key generator writes on its own
    // connection: a key inserted inside the transaction above would block on
    // the still uncommitted installation row its foreign key points at.
    const apiKey = await this.mintInstallationApiKey(
      app,
      installation.id,
      grantedScopes,
      !existingInstallation,
    );
    // Everything past the mint runs under the same unwind: the plaintext key is
    // readable exactly once, so a failure here would leave a live credential
    // behind an installation whose caller only ever saw a 500.
    let result: IInstallAppResult;
    try {
      const installationWithApp = await this.appInstallationModel
        .query()
        .findById(installation.id)
        .withGraphFetched('app');

      const transformedInstallation = await this.transformer.transform(
        installationWithApp,
        new AppInstallationTransformer(),
      );
      // Hand the key to the app as well, when it says where. Best-effort: a
      // failed delivery leaves the install standing and the key on screen.
      const delivery = app.installUrl
        ? await this.deliverInstallationKey.deliverKey(
            installation.id,
            apiKey,
            grantedScopes,
          )
        : { delivered: false, reason: undefined };
      result = {
        installation: transformedInstallation,
        apiKey,
        keyDelivered: delivery.delivered,
        ...(app.installUrl && !delivery.delivered
          ? { keyDeliveryProblem: delivery.reason }
          : {}),
      };
    } catch (error) {
      await this.revokeInstallationApiKeys(installation.id, tenant.id);
      await this.unwindInstallation(installation.id, !existingInstallation);
      throw error;
    }
    // Outside the unwind: the install is complete and a subscriber's failure
    // must not take it back. Triggers `onMarketplaceAppInstalled`.
    await this.eventEmitter.emitAsync(events.marketplace.appInstalled, {
      tenantId: tenant.id,
      organizationId: tenant.organizationId,
      installationId: installation.id,
      appId: app.id,
      appSlug: app.slug,
    } as IMarketplaceAppInstallationEventPayload);

    return result;
  }

  /**
   * Narrows the consented scopes down to the ceiling the app declared.
   * @param {string[]} requestedScopes - The scopes the user consented to.
   * @param {string[]} ceiling - The scopes the app declared.
   * @returns {string[]} The scopes to grant.
   * @throws {BadRequestException} When a scope is unknown, sits outside the
   *   ceiling, or nothing is left to grant.
   */
  private resolveGrantedScopes(
    requestedScopes: string[],
    ceiling: string[],
  ): string[] {
    const scopes = requestedScopes || [];
    const unknownScopes = findUnknownScopes(scopes);

    if (unknownScopes.length > 0) {
      throw new BadRequestException(
        `Unknown API scopes: ${unknownScopes.join(', ')}.`,
        ERRORS.APP_SCOPES_UNKNOWN,
      );
    }
    const outsideCeiling = scopes.filter((scope) => !ceiling.includes(scope));

    if (outsideCeiling.length > 0) {
      throw new BadRequestException(
        `The app did not request these scopes: ${outsideCeiling.join(', ')}.`,
        ERRORS.INSTALL_SCOPES_EXCEED_CEILING,
      );
    }
    const grantedScopes = intersectScopes(scopes, ceiling);

    if (grantedScopes.length === 0) {
      throw new BadRequestException(
        'The installation must be granted at least one API scope.',
        ERRORS.INSTALL_SCOPES_EMPTY,
      );
    }
    return grantedScopes;
  }

  /**
   * Validates the app is not already installed on the current tenant.
   * @param {AppInstallation | undefined} installation - The existing installation, if any.
   * @throws {BadRequestException}
   */
  private validateInstallable(installation: AppInstallation | undefined) {
    if (!installation) {
      return;
    }
    if (installation.status === InstallationStatus.Active) {
      throw new BadRequestException(
        'The app is already installed on this organization.',
        ERRORS.INSTALLATION_ALREADY_EXISTS,
      );
    }
    if (installation.status === InstallationStatus.Suspended) {
      throw new BadRequestException(
        'The installation of this app is suspended on this organization.',
        ERRORS.INSTALLATION_SUSPENDED,
      );
    }
  }

  /**
   * Resolves the events an installation of the given app subscribes to, and
   * refuses an endpoint that is not publicly routable.
   * @param {MarketplaceApp} app - The marketplace app.
   * @returns {Promise<string[]>} The event names to subscribe.
   */
  private async resolveWebhookEvents(app: MarketplaceApp): Promise<string[]> {
    const webhookEvents = app.webhookEvents || [];

    if (!app.webhookUrl || webhookEvents.length === 0) {
      return [];
    }
    // Guards against an endpoint that resolves inside our own network.
    await assertSafeWebhookUrl(app.webhookUrl);

    return webhookEvents;
  }

  /**
   * Subscribes the installation to the app declared events.
   *
   * A subscription is only ever reused when this same installation owns it: a
   * row belonging to another installation, or registered by hand, holds the
   * `(tenant, event, target url)` unique key this installation needs, and
   * leaning on it would hand this installation's deliveries to a row it does
   * not own — one that disappears the moment its owner is uninstalled. That
   * collision is a hard error rather than a silent no-op.
   * @param {number} installationId - The app installation id.
   * @param {number} tenantId - The tenant id.
   * @param {string} targetUrl - The app webhook endpoint.
   * @param {string[]} eventNames - The event names to subscribe.
   * @param {Knex.Transaction} trx - The system db transaction.
   * @returns {Promise<void>}
   * @throws {BadRequestException} When another subscription already holds the
   *   same tenant, event and target url.
   */
  private async subscribeWebhookEvents(
    installationId: number,
    tenantId: number,
    targetUrl: string,
    eventNames: string[],
    trx: Knex.Transaction,
  ): Promise<void> {
    if (eventNames.length === 0) {
      return;
    }
    const existingSubscriptions = await this.webhookSubscriptionModel
      .query(trx)
      .where({ tenantId, targetUrl })
      .whereIn('eventName', eventNames);

    const conflictingSubscriptions = existingSubscriptions.filter(
      (subscription) => subscription.appInstallationId !== installationId,
    );
    if (conflictingSubscriptions.length > 0) {
      const conflictingEvents = conflictingSubscriptions
        .map((subscription) => subscription.eventName)
        .join(', ');

      throw new BadRequestException(
        `The organization already delivers these events to "${targetUrl}": ` +
          `${conflictingEvents}. Remove those webhook subscriptions before ` +
          'installing the app.',
        ERRORS.INSTALL_WEBHOOK_SUBSCRIPTION_CONFLICT,
      );
    }
    // Revives the subscriptions of this installation the delivery pipeline
    // switched off, a fresh install must never inherit a dead endpoint.
    const disabledSubscriptionIds = existingSubscriptions
      .filter((subscription) => !subscription.active)
      .map((subscription) => subscription.id);

    if (disabledSubscriptionIds.length > 0) {
      await this.webhookSubscriptionModel
        .query(trx)
        .whereIn('id', disabledSubscriptionIds)
        .patch({ active: true, consecutiveFailures: 0, disabledAt: null });
    }
    const alreadySubscribed = new Set(
      existingSubscriptions.map((subscription) => subscription.eventName),
    );
    const missingEvents = eventNames.filter(
      (eventName) => !alreadySubscribed.has(eventName),
    );
    for (const eventName of missingEvents) {
      await this.webhookSubscriptionModel.query(trx).insert({
        tenantId,
        appInstallationId: installationId,
        eventName,
        targetUrl,
        // Every subscription signs with its own secret, so a leaked one
        // cannot forge deliveries for the others.
        signingSecret: generateSigningSecret(),
        active: true,
      });
    }
  }

  /**
   * Mints the api key of the installation, and unwinds the installation when
   * the credential cannot be issued, so the tenant is never left with an
   * installed app it has no way to authenticate as.
   * @param {MarketplaceApp} app - The installed app.
   * @param {number} installationId - The app installation id.
   * @param {string[]} grantedScopes - The granted scopes.
   * @param {boolean} isFreshInstallation - Whether the installation row was inserted now.
   * @returns {Promise<{ id: number; key: string }>} The minted api key.
   */
  private async mintInstallationApiKey(
    app: MarketplaceApp,
    installationId: number,
    grantedScopes: string[],
    isFreshInstallation: boolean,
  ): Promise<{ id: number; key: string }> {
    const name = `${INSTALLATION_API_KEY_NAME_PREFIX} ${app.name}`.slice(
      0,
      255,
    );

    try {
      return await this.generateApiKey.generate(name, {
        scopes: grantedScopes,
        appInstallationId: installationId,
      });
    } catch (error) {
      await this.unwindInstallation(installationId, isFreshInstallation);
      throw error;
    }
  }

  /**
   * Revokes the credentials minted for an installation that could not be
   * completed. A failure to revoke must never mask the error that caused the
   * unwind, so it is swallowed here.
   * @param {number} installationId - The app installation id.
   * @param {number} tenantId - The tenant owning the installation.
   * @returns {Promise<void>}
   */
  private async revokeInstallationApiKeys(
    installationId: number,
    tenantId: number,
  ): Promise<void> {
    try {
      await this.generateApiKey.revokeByInstallation(installationId, tenantId);
    } catch {
      // Deleting a fresh installation cascades onto its api keys anyway, and
      // the original failure is the one worth surfacing.
    }
  }

  /**
   * Unwinds a committed installation whose credential could not be minted.
   * Deleting the row cascades onto its webhook subscriptions.
   * @param {number} installationId - The app installation id.
   * @param {boolean} isFreshInstallation - Whether the installation row was inserted now.
   * @returns {Promise<void>}
   */
  private async unwindInstallation(
    installationId: number,
    isFreshInstallation: boolean,
  ): Promise<void> {
    await this.appInstallationModel.transaction(
      async (trx: Knex.Transaction) => {
        await this.webhookSubscriptionModel
          .query(trx)
          .where({ appInstallationId: installationId })
          .delete();

        if (isFreshInstallation) {
          await this.appInstallationModel.query(trx).deleteById(installationId);
        } else {
          await this.appInstallationModel
            .query(trx)
            .patchAndFetchById(installationId, {
              status: InstallationStatus.Uninstalled,
              uninstalledAt: new Date(),
            });
        }
      },
    );
  }
}
