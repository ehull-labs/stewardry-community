import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Knex } from 'knex';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { GenerateApiKey } from '@/modules/Auth/commands/GenerateApiKey.service';
import { AppInstallation } from '../models/AppInstallation.model';
import { MarketplaceApp } from '../models/MarketplaceApp.model';
import { AppStatus, InstallationStatus } from '../Marketplace.types';
import { ERRORS } from '../constants';
import { AppInstallationTransformer } from '../queries/AppInstallation.transformer';
import { grantableScopes, pendingScopes } from '../queries/pendingScopes';

/**
 * Gives an installation the access its listing has since started asking for.
 *
 * A listing that asks for more never widens a grant by itself: the app list
 * only ever narrows, and an install keeps what was consented to then. This is
 * the consent for what was never put to the organisation. A scope someone
 * declined at install was offered, so it stays declined; everything the
 * listing has added since is granted, and the whole listing is recorded as
 * offered. The installation's current keys take the new grant, so the app's
 * existing key gains the access with nothing re-sent.
 *
 * The installation and app rows are locked while this runs, so an app list
 * sync narrowing the listing can't interleave and leave the grant wider than
 * the listing.
 */
@Injectable()
export class ApproveInstallationScopesService {
  private readonly logger = new Logger(ApproveInstallationScopesService.name);

  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly transformer: TransformerInjectable,
    private readonly generateApiKey: GenerateApiKey,
    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,
    @Inject(MarketplaceApp.name)
    private readonly marketplaceAppModel: typeof MarketplaceApp,
  ) {}

  /**
   * @param {number} installationId - The current organisation's installation.
   * @returns {Promise<Record<string, any>>} The installation as now granted.
   */
  public async approve(installationId: number) {
    const tenant = await this.tenancyContext.getTenant();
    const user = await this.tenancyContext.getSystemUser();

    const added = await this.appInstallationModel.transaction(
      async (trx: Knex.Transaction) => {
        const installation = await this.appInstallationModel
          .query(trx)
          .findOne({ id: installationId, tenantId: tenant.id })
          .forUpdate();

        if (
          !installation ||
          installation.status !== InstallationStatus.Active
        ) {
          throw new NotFoundException(
            'That app is not installed here.',
            ERRORS.INSTALLATION_NOT_FOUND,
          );
        }
        const app = await this.marketplaceAppModel
          .query(trx)
          .findById(installation.appId)
          .forUpdate();

        if (!app || app.status !== AppStatus.Published) {
          throw new BadRequestException(
            "This app isn't available any more, so it can't be given more access.",
            ERRORS.APP_NOT_PUBLISHED,
          );
        }
        const listing = grantableScopes(app.scopesRequested || []);
        const granted = installation.scopesGranted || [];
        const pending = pendingScopes(
          app.scopesRequested || [],
          granted,
          installation.scopesOffered,
        );
        if (pending.length === 0) return [];

        const next = listing.filter(
          (scope) => granted.includes(scope) || pending.includes(scope),
        );
        await this.appInstallationModel
          .query(trx)
          .patch({
            scopesGranted: next,
            scopesOffered: app.scopesRequested || [],
          } as any)
          .where('id', installation.id);
        await this.generateApiKey.setScopesByInstallation(
          installation.id,
          tenant.id,
          next,
          trx,
        );
        return pending;
      },
    );
    if (added.length > 0) {
      this.logger.log(
        `Installation ${installationId} of tenant ${tenant.id}: user ` +
          `${user?.id ?? 'unknown'} approved ${added.join(', ')}.`,
      );
    }
    const updated = await this.appInstallationModel
      .query()
      .findById(installationId)
      .withGraphFetched('app');

    return this.transformer.transform(
      updated,
      new AppInstallationTransformer(),
    );
  }
}
