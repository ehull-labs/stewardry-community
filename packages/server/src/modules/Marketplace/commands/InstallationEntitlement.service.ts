import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { AppInstallation } from '../models/AppInstallation.model';
import { InstallationStatus } from '../Marketplace.types';
import { AppEntitlementService } from './AppEntitlement.service';

/**
 * Whether an installation may still act for its organisation: it is active,
 * and the organisation may use its app. Asked on every request an
 * installation's own key makes and before an event is sent to it, so an app
 * the organisation stops paying for stops working at once rather than only
 * losing its launch button.
 *
 * The entitlement answer itself is cached by `AppEntitlementService`.
 */
@Injectable()
export class InstallationEntitlementService {
  constructor(
    private readonly appEntitlement: AppEntitlementService,
    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,
  ) {}

  /**
   * @throws {UnauthorizedException} when the installation is gone or not active.
   * @throws {ServiceError} APP_NOT_ENTITLED when the organisation may not use the app.
   */
  public async assertAllowed(
    organizationId: string,
    tenantId: number,
    installationId: number,
  ): Promise<void> {
    const installation = await this.findActive(tenantId, installationId);

    if (!installation) {
      throw new UnauthorizedException(
        'The app installation of the given API key is no longer active.',
      );
    }
    await this.appEntitlement.assertAllowed(organizationId, installation.app);
  }

  /**
   * Only that the installation is still active, without asking whether the
   * plan covers its app. For the few routes an unpaid app may still call.
   * @throws {UnauthorizedException} when the installation is gone or not active.
   */
  public async assertActive(
    tenantId: number,
    installationId: number,
  ): Promise<void> {
    if (!(await this.findActive(tenantId, installationId))) {
      throw new UnauthorizedException(
        'The app installation of the given API key is no longer active.',
      );
    }
  }

  /** The same decision as `assertAllowed`, as a boolean. Never throws. */
  public async isAllowed(
    organizationId: string,
    tenantId: number,
    installationId: number,
  ): Promise<boolean> {
    try {
      const installation = await this.findActive(tenantId, installationId);
      return (
        !!installation &&
        (await this.appEntitlement.isAllowed(organizationId, installation.app))
      );
    } catch {
      return false;
    }
  }

  private async findActive(
    tenantId: number,
    installationId: number,
  ): Promise<AppInstallation | null> {
    const installation = await this.appInstallationModel
      .query()
      .findById(installationId)
      .withGraphFetched('app');

    if (
      !installation?.app ||
      installation.tenantId !== tenantId ||
      installation.status !== InstallationStatus.Active
    ) {
      return null;
    }
    return installation;
  }
}
