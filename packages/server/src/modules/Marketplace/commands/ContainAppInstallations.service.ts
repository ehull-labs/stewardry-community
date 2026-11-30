import { Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { GenerateApiKey } from '@/modules/Auth/commands/GenerateApiKey.service';
import { WebhookSubscription } from '@/modules/Webhooks/models/WebhookSubscription.model';
import { AppInstallation } from '../models/AppInstallation.model';
import { InstallationStatus } from '../Marketplace.types';
import { DeliverInstallationKeyService } from './DeliverInstallationKey.service';

/**
 * Cuts off every active installation of an app: used by a local suspension
 * with `revokeInstallations`, and by the app list when it marks an app
 * suspended.
 */
@Injectable()
export class ContainAppInstallationsService {
  constructor(
    private readonly deliverInstallationKey: DeliverInstallationKeyService,
    private readonly generateApiKey: GenerateApiKey,

    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,

    @Inject(WebhookSubscription.name)
    private readonly webhookSubscriptionModel: typeof WebhookSubscription,
  ) {}

  /**
   * Revokes each active installation's API keys first (so a partial failure
   * can never leave a live key behind), tells the app, then removes its
   * webhook subscriptions and marks the installation suspended. Safe to run
   * again: only active installations are touched.
   * @param {number} appId - The app id.
   * @returns {Promise<number>} The number of installations contained.
   */
  public async containActiveInstallations(appId: number): Promise<number> {
    const installations = await this.appInstallationModel
      .query()
      .where({ appId, status: InstallationStatus.Active });

    for (const installation of installations) {
      await this.generateApiKey.revokeByInstallation(
        installation.id,
        installation.tenantId,
      );
      await this.deliverInstallationKey.notifyRemoved(installation.id);
      await this.appInstallationModel.transaction(
        async (trx: Knex.Transaction) => {
          await this.webhookSubscriptionModel
            .query(trx)
            .where({ appInstallationId: installation.id })
            .delete();

          await this.appInstallationModel
            .query(trx)
            .patchAndFetchById(installation.id, {
              status: InstallationStatus.Suspended,
            });
        },
      );
    }
    return installations.length;
  }
}
