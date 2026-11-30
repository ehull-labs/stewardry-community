import { Module } from '@nestjs/common';
import { AuthModule } from '../Auth/Auth.module';
import { TenancyModule } from '../Tenancy/Tenancy.module';
import { WebhooksModule } from '../Webhooks/Webhooks.module';
import { InjectSystemModel } from '../System/SystemModels/SystemModels.module';
import { MarketplaceApp } from './models/MarketplaceApp.model';
import { AppInstallation } from './models/AppInstallation.model';
import { MarketplaceController } from './Marketplace.controller';
import { MarketplaceApplication } from './Marketplace.application';
import { FirstPartySessionGuard } from './FirstPartySession.guard';
import { GetMarketplaceAppsService } from './queries/GetMarketplaceApps.service';
import { GetMarketplaceAppService } from './queries/GetMarketplaceApp.service';
import { GetInstallationsService } from './queries/GetInstallations.service';
import { SignLaunchService } from './commands/SignLaunch.service';
import { AppEntitlementModule } from './AppEntitlement.module';
import { InstallAppService } from './commands/InstallApp.service';
import { DeliverInstallationKeyService } from './commands/DeliverInstallationKey.service';
import { RedeliverInstallationKeyService } from './commands/RedeliverInstallationKey.service';
import { ApproveInstallationScopesService } from './commands/ApproveInstallationScopes.service';
import { ReportAppBuildService } from './commands/ReportAppBuild.service';
import { UninstallAppService } from './commands/UninstallApp.service';
import { CleanupTenantInstallationsService } from './commands/CleanupTenantInstallations.service';
import { ContainAppInstallationsService } from './commands/ContainAppInstallations.service';
import { SyncAppListService } from './appList/SyncAppList.service';
import { SyncAppListJob } from './appList/SyncAppList.job';

const models = [
  InjectSystemModel(MarketplaceApp),
  InjectSystemModel(AppInstallation),
];

@Module({
  imports: [TenancyModule, AuthModule, WebhooksModule, AppEntitlementModule],
  controllers: [MarketplaceController],
  providers: [
    ...models,
    MarketplaceApplication,
    FirstPartySessionGuard,
    GetMarketplaceAppsService,
    GetMarketplaceAppService,
    GetInstallationsService,
    InstallAppService,
    DeliverInstallationKeyService,
    RedeliverInstallationKeyService,
    ApproveInstallationScopesService,
    ReportAppBuildService,
    SignLaunchService,
    UninstallAppService,
    CleanupTenantInstallationsService,
    ContainAppInstallationsService,
    SyncAppListService,
    SyncAppListJob,
  ],
  exports: [
    ...models,
    MarketplaceApplication,
    // Exposed so the workspace deletion path can tear down the installations
    // of a workspace that is going away.
    CleanupTenantInstallationsService,
    SyncAppListService,
  ],
})
export class MarketplaceModule {}
