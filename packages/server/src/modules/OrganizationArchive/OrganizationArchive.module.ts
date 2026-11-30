import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import { PlanEntitlementsModule } from '@/modules/PlanEntitlements/PlanEntitlements.module';
import { S3_CLIENT, S3Module } from '@/modules/S3/S3.module';
import { TenantDBManagerModule } from '@/modules/TenantDBManager/TenantDBManager.module';
import { TenantDatabaseDumpService } from './dump/TenantDatabaseDump.service';
import { OrganizationArchiveService } from './OrganizationArchive.service';
import { ORGANIZATION_ARCHIVE_STORE } from './OrganizationArchive.constants';
import { FilesystemArchiveStore } from './store/FilesystemArchiveStore';
import { S3ArchiveStore } from './store/S3ArchiveStore';
import { UnconfiguredArchiveStore } from './store/UnconfiguredArchiveStore';

/**
 * Archiving and restoring an organisation. Nothing here decides when: an
 * operator's command or the billing service asks.
 */
@Module({
  imports: [TenantDBManagerModule, PlanEntitlementsModule, S3Module],
  providers: [
    OrganizationArchiveService,
    TenantDatabaseDumpService,
    {
      provide: ORGANIZATION_ARCHIVE_STORE,
      inject: [ConfigService, S3_CLIENT],
      useFactory: (config: ConfigService, s3Client: S3Client) => {
        const directory = config.get<string>('organizationArchive.dir');
        const bucket = config.get<string>('s3.bucket');

        if (directory) return new FilesystemArchiveStore(directory);
        if (bucket) return new S3ArchiveStore(s3Client, bucket);
        return new UnconfiguredArchiveStore();
      },
    },
  ],
  exports: [OrganizationArchiveService],
})
export class OrganizationArchiveModule {}
