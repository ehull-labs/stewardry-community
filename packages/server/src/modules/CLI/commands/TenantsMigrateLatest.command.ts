import { Command, Option } from 'nest-commander';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PromisePool } from '@supercharge/promise-pool';
import { BaseCommand } from './BaseCommand';
import { migrateTenantToLatest } from '../../../database/tenant/TenantMigrationContext';

interface TenantsMigrateLatestOptions {
  tenant_id?: string;
}

@Injectable()
@Command({
  name: 'tenants:migrate:latest',
  description: 'Migrate all tenants or the given tenant id.',
})
export class TenantsMigrateLatestCommand extends BaseCommand {
  private readonly MIGRATION_CONCURRENCY = 10;

  constructor(configService: ConfigService) {
    super(configService);
  }

  @Option({
    flags: '-t, --tenant_id [tenant_id]',
    description: 'Which organization id do you migrate.',
  })
  parseTenantId(val: string): string {
    return val;
  }

  async run(
    passedParams: string[],
    options: TenantsMigrateLatestOptions,
  ): Promise<void> {
    try {
      const sysKnex = this.initSystemKnex();
      const tenants = await this.getAllInitializedTenants(sysKnex);
      const tenantsOrgsIds = tenants.map(
        (tenant: any) => tenant.organizationId,
      );

      if (
        options.tenant_id &&
        tenantsOrgsIds.indexOf(options.tenant_id) === -1
      ) {
        this.exit(`The given tenant id ${options.tenant_id} does not exist.`);
      }

      const migrateTenant = async (tenant: any) => {
        const organizationId = tenant.organizationId;
        try {
          const tenantKnex = this.initTenantKnex(organizationId);
          const context = await this.getTenantMigrationContext(
            sysKnex,
            tenant.id,
          );
          const [batchNo, _log] = await migrateTenantToLatest(
            tenantKnex,
            context,
          );
          const tenantDb = this.getTenantDatabaseName(organizationId);

          if (_log.length === 0) {
            this.log('Already up to date');
          }

          this.log(
            `Tenant ${tenantDb} > Batch ${batchNo} run: ${_log.length} migrations`,
          );
          this.log('-------------------');
        } catch (error) {
          this.exit(error);
        }
      };

      if (!options.tenant_id) {
        await PromisePool.withConcurrency(this.MIGRATION_CONCURRENCY)
          .for(tenants)
          .process((tenant: any) => {
            return migrateTenant(tenant);
          });
        this.success('All tenants are migrated.');
      } else {
        await migrateTenant(
          tenants.find(
            (tenant: any) => tenant.organizationId === options.tenant_id,
          ),
        );
      }
    } catch (error) {
      this.exit(error);
    }
  }
}
