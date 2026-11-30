import { Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { GenerateApiKey } from '@/modules/Auth/commands/GenerateApiKey.service';
import { WebhookSubscription } from '@/modules/Webhooks/models/WebhookSubscription.model';
import { AppInstallation } from '../models/AppInstallation.model';
import { InstallationStatus } from '../Marketplace.types';
import { DeliverInstallationKeyService } from './DeliverInstallationKey.service';

@Injectable()
export class CleanupTenantInstallationsService {
  /**
   * @param {GenerateApiKey} generateApiKey - The api key generator.
   * @param {typeof AppInstallation} appInstallationModel - The app installation model.
   * @param {typeof WebhookSubscription} webhookSubscriptionModel - The webhook subscription model.
   */
  constructor(
    private readonly deliverInstallationKey: DeliverInstallationKeyService,
    private readonly generateApiKey: GenerateApiKey,

    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,

    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,
  ) {}

  /**
   * Tears down every app installation of the given tenant: revokes the keys
   * the apps authenticate with, drops their webhook subscriptions and marks
   * the installations uninstalled.
   *
   * Meant for the workspace deletion path, so it takes the tenant id
   * explicitly rather than reading the request context, which is gone by the
   * time a workspace is torn down.
   * @param {number} tenantId - The tenant whose installations are torn down.
   * @returns {Promise<{ installations: number; revokedApiKeys: number; deletedWebhookSubscriptions: number }>}
   */
  public async cleanupForTenant(tenantId: number): Promise<{
    installations: number;
    revokedApiKeys: number;
    deletedWebhookSubscriptions: number;
  }> {
    const installations = await this.appInstallationModel
      .query()
      .where({ tenantId });

    // Revokes the credentials first, a later failure then cannot leave a live
    // key pointing at a workspace that is going away.
    let revokedApiKeys = 0;

    for (const installation of installations) {
      revokedApiKeys += await this.generateApiKey.revokeByInstallation(
        installation.id,
        installation.tenantId,
      );
      await this.deliverInstallationKey.notifyRemoved(installation.id);
    }
    const installationIds = installations.map(
      (installation) => installation.id,
    );
    return this.appInstallationModel.transaction(
      async (trx: Knex.Transaction) => {
        // Only the subscriptions the installs created, the tenant own
        // subscriptions are none of this command business.
        const deletedWebhookSubscriptions = installationIds.length
          ? await this.webhookSubscriptionModel
              .query(trx)
              .whereIn('appInstallationId', installationIds)
              .delete()
          : 0;

        const uninstalledAt = new Date();
        const uninstalledCount = await this.appInstallationModel
          .query(trx)
          .where({ tenantId })
          .whereNot('status', InstallationStatus.Uninstalled)
          .patch({
            status: InstallationStatus.Uninstalled,
            uninstalledAt,
          });

        return {
          installations: uninstalledCount,
          revokedApiKeys,
          deletedWebhookSubscriptions,
        };
      },
    );
  }
}
