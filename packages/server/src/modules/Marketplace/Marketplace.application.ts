import { Injectable } from '@nestjs/common';
import { AnyAbility } from '@casl/ability';
import { GetMarketplaceAppsService } from './queries/GetMarketplaceApps.service';
import { GetMarketplaceAppService } from './queries/GetMarketplaceApp.service';
import { GetInstallationsService } from './queries/GetInstallations.service';
import { SignLaunchService } from './commands/SignLaunch.service';
import { InstallAppService } from './commands/InstallApp.service';
import { UninstallAppService } from './commands/UninstallApp.service';
import { ReportAppBuildService } from './commands/ReportAppBuild.service';
import { ReportAppBuildDto } from './dtos/ReportAppBuild.dto';
import { RedeliverInstallationKeyService } from './commands/RedeliverInstallationKey.service';
import { ApproveInstallationScopesService } from './commands/ApproveInstallationScopes.service';
import { GetMarketplaceAppsQueryDto } from './dtos/GetMarketplaceAppsQuery.dto';
import { IInstallAppResult } from './Marketplace.types';
import { UninstallAppResponseDto } from './dtos/AppInstallationResponse.dto';

@Injectable()
export class MarketplaceApplication {
  constructor(
    private readonly getMarketplaceAppsService: GetMarketplaceAppsService,
    private readonly getMarketplaceAppService: GetMarketplaceAppService,
    private readonly getInstallationsService: GetInstallationsService,
    private readonly installAppService: InstallAppService,
    private readonly reportAppBuildService: ReportAppBuildService,
    private readonly signLaunchService: SignLaunchService,
    private readonly uninstallAppService: UninstallAppService,
    private readonly redeliverInstallationKeyService: RedeliverInstallationKeyService,
    private readonly approveInstallationScopesService: ApproveInstallationScopesService,
  ) {}

  /**
   * Retrieves the published marketplace apps directory.
   * @param {GetMarketplaceAppsQueryDto} query - The directory filter.
   * @returns {Promise<{ data: Record<string, any>[]; pagination: Record<string, any> }>}
   */
  public getMarketplaceApps(query: GetMarketplaceAppsQueryDto) {
    return this.getMarketplaceAppsService.getMarketplaceApps(query);
  }

  /**
   * Retrieves the given published marketplace app by its slug.
   * @param {string} slug - The app unique slug.
   * @returns {Promise<Record<string, any>>}
   */
  public getMarketplaceApp(slug: string) {
    return this.getMarketplaceAppService.getMarketplaceApp(slug);
  }

  /**
   * Retrieves the app installations of the current tenant.
   * @returns {Promise<Record<string, any>>}
   */
  public getInstallations() {
    return this.getInstallationsService.getInstallations();
  }

  /**
   * Installs the given app into the current tenant.
   * @param {string} slug - The app unique slug.
   * @param {string[]} scopes - The scopes the user consented to.
   * @returns {Promise<IInstallAppResult>}
   */
  public installApp(
    slug: string,
    scopes: string[],
  ): Promise<IInstallAppResult> {
    return this.installAppService.install(slug, scopes);
  }

  /**
   * Records the build the calling app says it is running.
   * @param {ReportAppBuildDto} build - What the app reported about itself.
   * @returns {Promise<void>}
   */
  public reportAppBuild(build: ReportAppBuildDto): Promise<void> {
    return this.reportAppBuildService.report(build);
  }

  /**
   * Uninstalls the given app installation of the current tenant.
   * @param {number} installationId - The app installation id.
   * @returns {Promise<UninstallAppResponseDto>}
   */
  public uninstallApp(
    installationId: number,
  ): Promise<UninstallAppResponseDto> {
    return this.uninstallAppService.uninstall(installationId);
  }

  /**
   * Builds a signed, short-lived URL into an installed app's own interface.
   * @param {number} installationId - The installation to launch.
   * @param {AnyAbility} [ability] - The launching person's role ability.
   * @returns {Promise<{ url: string; expiresAt: string }>}
   */
  public signLaunch(installationId: number, ability?: AnyAbility) {
    return this.signLaunchService.signLaunch(installationId, ability);
  }

  /**
   * Sends the app a fresh key for the current organisation's installation.
   * @param {number} installationId - The app installation id.
   */
  public deliverInstallationKey(installationId: number) {
    return this.redeliverInstallationKeyService.redeliver(installationId);
  }

  /**
   * Widens the current organisation's installation to its listing's scopes.
   * @param {number} installationId - The app installation id.
   */
  public approveInstallationScopes(installationId: number) {
    return this.approveInstallationScopesService.approve(installationId);
  }
}
