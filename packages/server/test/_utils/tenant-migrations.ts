import Knex, { Knex as KnexType } from 'knex';
import { knexSnakeCaseMappers } from 'objection';
import { INestApplication } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { TenantDBManager } from '../../src/modules/TenantDBManager/TenantDBManager';
import { tenantDatabaseName } from '../../src/modules/TenantDBManager/tenant-database-name';
import tenantDatabase from '../../src/common/config/tenant-database';

/**
 * Runs work against an organisation's tenant database on a connection of its
 * own, for setting up states the API cannot reach.
 * @param {string} organizationId
 * @param {(knex: KnexType) => Promise<T>} work
 * @returns {Promise<T>}
 */
export const inTenantDatabase = async <T>(
  organizationId: string,
  work: (knex: KnexType) => Promise<T>,
): Promise<T> => {
  const knex = Knex({
    client: 'mysql2',
    connection: {
      host: process.env.DB_HOST ?? '127.0.0.1',
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: tenantDatabaseName(
        tenantDatabase().dbNamePrefix,
        organizationId,
      ),
      charset: 'utf8',
    },
    pool: { min: 0, max: 2 },
    ...knexSnakeCaseMappers({ upperCase: true }),
  });
  try {
    return await work(knex);
  } finally {
    await knex.destroy();
  }
};

/**
 * Runs one tenant migration again on an organisation's database, the way the
 * organisation build and an archive restore run them (TenantDBManager): its
 * record of having run is removed and the tenant is migrated to the latest
 * version, so only that migration runs, told the organisation's business
 * type by the runner.
 * @param {INestApplication} app
 * @param {string} organizationId
 * @param {string} migration - The migration's file name without extension.
 */
export const rerunTenantMigration = async (
  app: INestApplication,
  organizationId: string,
  migration: string,
): Promise<void> => {
  // Raw: the connection's mapper would upper-case the table name, and knex
  // creates its own table without the mapper.
  await inTenantDatabase(organizationId, (knex) =>
    knex.raw('DELETE FROM knex_migrations WHERE name LIKE ?', [
      `${migration}.%`,
    ]),
  );
  const cls = app.get(ClsService);
  const manager = app.get(TenantDBManager, { strict: false });

  await cls.run(async () => {
    cls.set('organizationId', organizationId);
    await cls.resolveProxyProviders();
    await manager.migrate();
  });
};
