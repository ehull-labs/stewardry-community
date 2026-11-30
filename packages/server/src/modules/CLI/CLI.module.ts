import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { config } from '../../common/config';
import { CommandRunnerModule } from 'nest-commander';
import { SystemMigrateLatestCommand } from './commands/SystemMigrateLatest.command';
import { SystemMigrateRollbackCommand } from './commands/SystemMigrateRollback.command';
import { SystemMigrateMakeCommand } from './commands/SystemMigrateMake.command';
import { TenantsMigrateLatestCommand } from './commands/TenantsMigrateLatest.command';
import { TenantsMigrateRollbackCommand } from './commands/TenantsMigrateRollback.command';
import { TenantsMigrateMakeCommand } from './commands/TenantsMigrateMake.command';
import { TenantsListCommand } from './commands/TenantsList.command';
import { TenantsCreditBalancesCommand } from './commands/TenantsCreditBalances.command';
import { SystemSeedLatestCommand } from './commands/SystemSeedLatest.command';
import { TenantsSeedLatestCommand } from './commands/TenantsSeedLatest.command';
import { OpenApiExportCommand } from './commands/OpenApiExport.command';
import { MarketplaceAppListSyncCommand } from './commands/MarketplaceAppListSync.command';
import { MarketplaceAppsImportCommand } from './commands/MarketplaceAppsImport.command';
import { MarketplaceDeliverKeysCommand } from './commands/MarketplaceDeliverKeys.command';
import {
  SubscriptionsAssignCommand,
  SubscriptionsPlansCommand,
} from './commands/SubscriptionsAssign.command';
import {
  OrganizationsArchiveCommand,
  OrganizationsRestoreCommand,
} from './commands/OrganizationsArchive.command';
import {
  UsersDuplicatesCommand,
  UsersMergeDuplicateCommand,
} from './commands/UsersDuplicates.command';

@Module({
  imports: [
    ConfigModule.forRoot({
      load: config,
      isGlobal: true,
    }),
    CommandRunnerModule,
  ],
  providers: [
    SystemMigrateLatestCommand,
    SystemMigrateRollbackCommand,
    SystemMigrateMakeCommand,
    TenantsMigrateLatestCommand,
    TenantsMigrateRollbackCommand,
    TenantsMigrateMakeCommand,
    TenantsListCommand,
    TenantsCreditBalancesCommand,
    SystemSeedLatestCommand,
    TenantsSeedLatestCommand,
    OpenApiExportCommand,
    MarketplaceAppListSyncCommand,
    MarketplaceAppsImportCommand,
    MarketplaceDeliverKeysCommand,
    SubscriptionsAssignCommand,
    SubscriptionsPlansCommand,
    OrganizationsArchiveCommand,
    OrganizationsRestoreCommand,
    UsersDuplicatesCommand,
    UsersMergeDuplicateCommand,
  ],
})
export class CLIModule {}
