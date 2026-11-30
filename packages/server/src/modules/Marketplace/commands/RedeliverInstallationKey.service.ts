import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { GenerateApiKey } from '@/modules/Auth/commands/GenerateApiKey.service';
import { AppInstallation } from '../models/AppInstallation.model';
import { MarketplaceApp } from '../models/MarketplaceApp.model';
import { InstallationStatus } from '../Marketplace.types';
import { ERRORS, INSTALLATION_API_KEY_NAME_PREFIX } from '../constants';
import { DeliverInstallationKeyService } from './DeliverInstallationKey.service';

export interface RedeliveryResult {
  installationId: number;
  delivered: boolean;
  apiKeyId?: number;
  revokedApiKeys?: number;
  /** Why it wasn't delivered, in words an operator can act on. */
  reason?: string;
}

/**
 * Sends an installed app a fresh key for an installation.
 *
 * For an app that was unreachable at install time, an installation made
 * before the app declared an install url, or a key that needs replacing. The
 * platform never stores a key's plaintext, so it mints a new one with the
 * installation's granted scopes, delivers it, and only once the app has
 * accepted it revokes the installation's other keys. If the app doesn't
 * accept it, the new key is revoked instead and nothing changes for the app.
 *
 * An organisation does this for its own installation. A marketplace admin
 * can do it for every active installation of an app at once, which is how
 * installations made before the app had an install url get their keys; each
 * key is minted in the installation's own organisation, as the user who
 * installed the app, exactly as the install itself would have.
 */
@Injectable()
export class RedeliverInstallationKeyService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly generateApiKey: GenerateApiKey,
    private readonly deliverInstallationKey: DeliverInstallationKeyService,
    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,
    @Inject(MarketplaceApp.name)
    private readonly marketplaceAppModel: typeof MarketplaceApp,
  ) {}

  private keyName(app: MarketplaceApp): string {
    return `${INSTALLATION_API_KEY_NAME_PREFIX} ${app.name}`.slice(0, 255);
  }

  private requireInstallUrl(app: MarketplaceApp | undefined): void {
    if (!app?.installUrl) {
      throw new BadRequestException(
        "This app doesn't declare an install url, so a key can't be sent to it.",
        ERRORS.INSTALLATION_KEY_NOT_DELIVERED,
      );
    }
  }

  /** The current organisation's own installation. */
  public async redeliver(
    installationId: number,
  ): Promise<{ delivered: true; apiKeyId: number; revokedApiKeys: number }> {
    const tenant = await this.tenancyContext.getTenant();
    const installation = await this.appInstallationModel
      .query()
      .findOne({ id: installationId, tenantId: tenant.id })
      .withGraphFetched('app');
    if (!installation || installation.status !== InstallationStatus.Active) {
      throw new NotFoundException(
        'That app is not installed here.',
        ERRORS.INSTALLATION_NOT_FOUND,
      );
    }
    const app = (installation as any).app as MarketplaceApp | undefined;
    this.requireInstallUrl(app);
    const scopes = (installation as any).scopesGranted || [];
    const fresh = await this.generateApiKey.generate(this.keyName(app), {
      scopes,
      appInstallationId: installation.id,
    });

    const result = await this.deliverInstallationKey.deliverKey(
      installation.id,
      fresh,
      scopes,
    );
    if (!result.delivered) {
      // Only the key that was never accepted; the app keeps the one it has.
      await this.generateApiKey.revoke(fresh.id).catch(() => undefined);
      throw new BadGatewayException(
        `The app didn't accept the new key, so the existing one is unchanged. ${result.reason ?? ''}`.trim(),
        ERRORS.INSTALLATION_KEY_NOT_DELIVERED,
      );
    }
    const revokedApiKeys = await this.generateApiKey.revokeByInstallationExcept(
      installation.id,
      tenant.id,
      fresh.id,
    );
    return { delivered: true, apiKeyId: fresh.id, revokedApiKeys };
  }

  /**
   * Every active installation of an app, across organisations. Marketplace
   * admins only (the route guards it). One installation failing never stops
   * the others; the report says which and why.
   */
  public async redeliverForApp(appId: number): Promise<{
    delivered: number;
    failed: number;
    installations: RedeliveryResult[];
  }> {
    const app = await this.marketplaceAppModel.query().findById(appId);
    if (!app) {
      throw new NotFoundException(
        'The marketplace app not found.',
        ERRORS.APP_NOT_FOUND,
      );
    }
    this.requireInstallUrl(app);
    const installations = await this.appInstallationModel
      .query()
      .where({ appId, status: InstallationStatus.Active })
      .orderBy('id');

    const results: RedeliveryResult[] = [];
    for (const installation of installations) {
      results.push(await this.sendFreshKey(app, installation));
    }
    const delivered = results.filter((r) => r.delivered).length;
    return {
      delivered,
      failed: results.length - delivered,
      installations: results,
    };
  }

  private async sendFreshKey(
    app: MarketplaceApp,
    installation: AppInstallation,
  ): Promise<RedeliveryResult> {
    const installationId = installation.id;
    if (!installation.installedByUserId) {
      return {
        installationId,
        delivered: false,
        reason: 'Nobody is recorded as having installed it; reinstall instead.',
      };
    }
    const scopes = (installation as any).scopesGranted || [];
    let fresh: { id: number; key: string };
    try {
      fresh = await this.generateApiKey.generateFor(
        installation.tenantId,
        installation.installedByUserId,
        this.keyName(app),
        { scopes, appInstallationId: installationId },
      );
    } catch (error) {
      return {
        installationId,
        delivered: false,
        reason: `No key could be minted: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    const result = await this.deliverInstallationKey.deliverKey(
      installationId,
      fresh,
      scopes,
    );
    if (!result.delivered) {
      await this.generateApiKey
        .revokeForTenant(fresh.id, installation.tenantId)
        .catch(() => undefined);
      return { installationId, delivered: false, reason: result.reason };
    }
    const revokedApiKeys = await this.generateApiKey.revokeByInstallationExcept(
      installationId,
      installation.tenantId,
      fresh.id,
    );
    return {
      installationId,
      delivered: true,
      apiKeyId: fresh.id,
      revokedApiKeys,
    };
  }
}
