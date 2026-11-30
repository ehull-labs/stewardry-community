import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Knex } from 'knex';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { GenerateApiKey } from '@/modules/Auth/commands/GenerateApiKey.service';
import { WebhookSubscription } from '@/modules/Webhooks/models/WebhookSubscription.model';
import { AppInstallation } from '../models/AppInstallation.model';
import {
  IMarketplaceAppInstallationEventPayload,
  InstallationStatus,
} from '../Marketplace.types';
import { UninstallAppResponseDto } from '../dtos/AppInstallationResponse.dto';
import { ERRORS } from '../constants';
import { DeliverInstallationKeyService } from './DeliverInstallationKey.service';

@Injectable()
export class UninstallAppService {
  /**
   * @param {TenancyContext} tenancyContext - The tenancy context.
   * @param {GenerateApiKey} generateApiKey - The api key generator.
   * @param {typeof AppInstallation} appInstallationModel - The app installation model.
   * @param {typeof WebhookSubscription} webhookSubscriptionModel - The webhook subscription model.
   */
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly generateApiKey: GenerateApiKey,
    private readonly deliverInstallationKey: DeliverInstallationKeyService,

    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,

    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Uninstalls the given app installation of the current tenant.
   *
   * The installation is looked up scoped to the tenant of the request, an id
   * belonging to another organization is simply not found.
   *
   * The credentials are revoked before anything else: should a later step
   * fail, the app is already unable to call the API and the uninstall can be
   * retried safely.
   * @param {number} installationId - The app installation id.
   * @returns {Promise<UninstallAppResponseDto>}
   */
  public async uninstall(
    installationId: number,
  ): Promise<UninstallAppResponseDto> {
    const tenant = await this.tenancyContext.getTenant();

    const installation = await this.appInstallationModel
      .query()
      .findOne({ id: installationId, tenantId: tenant.id })
      .withGraphFetched('app');

    if (!installation) {
      throw new NotFoundException(
        'The app installation not found.',
        ERRORS.INSTALLATION_NOT_FOUND,
      );
    }
    // Kills the credentials first, so a partial failure can never leave a live
    // key behind an uninstalled app.
    const revokedApiKeys = await this.generateApiKey.revokeByInstallation(
      installation.id,
      installation.tenantId,
    );
    const deletedWebhookSubscriptions =
      await this.appInstallationModel.transaction(
        async (trx: Knex.Transaction) => {
          const deletedCount = await this.webhookSubscriptionModel
            .query(trx)
            .where({ appInstallationId: installation.id })
            .delete();

          await this.appInstallationModel
            .query(trx)
            .patchAndFetchById(installation.id, {
              status: InstallationStatus.Uninstalled,
              uninstalledAt: new Date(),
            });

          return deletedCount;
        },
      );
    // Tells the app, so it drops the key it was handed. Best-effort.
    await this.deliverInstallationKey.notifyRemoved(installation.id);

    // Triggers `onMarketplaceAppUninstalled`, only when this call removed it.
    if (installation.status !== InstallationStatus.Uninstalled) {
      await this.eventEmitter.emitAsync(events.marketplace.appUninstalled, {
        tenantId: tenant.id,
        organizationId: tenant.organizationId,
        installationId: installation.id,
        appId: installation.appId,
        appSlug: (installation as any).app?.slug ?? null,
      } as IMarketplaceAppInstallationEventPayload);
    }
    return {
      id: installation.id,
      uninstalled: true,
      revokedApiKeys,
      deletedWebhookSubscriptions,
    };
  }
}
