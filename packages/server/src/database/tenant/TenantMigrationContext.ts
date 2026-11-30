/*
 * What a tenant migration may know about the organisation whose database it
 * runs in, handed to it by the code that runs it: the organisation build and
 * an archive restore (TenantDBManager) and the tenants:migrate CLI. A
 * migration receives it as its second argument, `up(knex, context)`, so it
 * never has to reach into the system database for it.
 *
 * Kept outside the migrations folder: every file in there is a migration.
 */
import type { Knex } from 'knex';
import type { BusinessType } from '@/modules/Organization/BusinessType';

export interface TenantMigrationContext {
  /** The organisation's business type; null when it has none. */
  businessType: BusinessType | null;
}

/** A tenant migration: knex's, with the context as a second argument. */
interface TenantMigration {
  up: (knex: Knex, context: TenantMigrationContext) => Promise<unknown>;
  down?: (knex: Knex, context: TenantMigrationContext) => Promise<unknown>;
  config?: Knex.MigratorConfig;
}

/**
 * The context for an organisation, from its tenant metadata.
 * @param {{ businessType?: BusinessType | null } | null | undefined} metadata
 * @returns {TenantMigrationContext}
 */
export const tenantMigrationContext = (
  metadata: { businessType?: BusinessType | null } | null | undefined,
): TenantMigrationContext => ({
  businessType: metadata?.businessType ?? null,
});

/**
 * The connection's own migration source (its configured directory and
 * extensions), with each migration given the context. Knex merges the
 * connection's migrations config into the migrator, so its source is read
 * from there rather than built again.
 * @param {Knex} knex - The tenant database connection.
 * @param {TenantMigrationContext} context
 * @returns {Knex.MigratorConfig}
 */
const withContext = (
  knex: Knex,
  context: TenantMigrationContext,
): Knex.MigratorConfig => {
  const source = (
    knex.migrate as unknown as {
      config: { migrationSource: Knex.MigrationSource<unknown> };
    }
  ).config.migrationSource;

  return {
    migrationSource: {
      getMigrations: (loadExtensions) => source.getMigrations(loadExtensions),
      getMigrationName: (migration) => source.getMigrationName(migration),
      getMigration: async (migration) => {
        const loaded = (await source.getMigration(
          migration,
        )) as unknown as TenantMigration;

        return {
          ...loaded,
          up: (db: Knex) => loaded.up(db, context),
          down: loaded.down
            ? (db: Knex) => loaded.down(db, context)
            : undefined,
        };
      },
    },
  };
};

/**
 * Migrates a tenant database to the latest version.
 * @param {Knex} knex - The tenant database connection.
 * @param {TenantMigrationContext} context
 * @returns {Promise<[number, string[]]>} The batch number and the migrations run.
 */
export const migrateTenantToLatest = (
  knex: Knex,
  context: TenantMigrationContext,
): Promise<[number, string[]]> =>
  knex.migrate.latest(withContext(knex, context));

/**
 * Rolls back a tenant database's last batch of migrations.
 * @param {Knex} knex - The tenant database connection.
 * @param {TenantMigrationContext} context
 * @returns {Promise<[number, string[]]>} The batch number and the migrations rolled back.
 */
export const rollbackTenantMigrations = (
  knex: Knex,
  context: TenantMigrationContext,
): Promise<[number, string[]]> =>
  knex.migrate.rollback(withContext(knex, context));
