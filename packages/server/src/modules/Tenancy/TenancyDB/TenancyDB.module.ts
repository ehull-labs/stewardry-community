import knex, { Knex } from 'knex';
import * as LRUCache from 'lru-cache';
import { Global, Module, OnApplicationShutdown } from '@nestjs/common';
import { knexSnakeCaseMappers } from 'objection';
import { ClsModule, ClsService } from 'nestjs-cls';
import { ConfigService } from '@nestjs/config';
import { TENANCY_DB_CONNECTION } from './TenancyDB.constants';
import { UnitOfWork } from './UnitOfWork.service';
import { tenantDatabaseName } from '@/modules/TenantDBManager/tenant-database-name';

const lruCache = new LRUCache();

const tenantConnectionCacheKey = (organizationId: string): string =>
  organizationId;

/**
 * Forgets an organisation's connection pool, for when its database is about
 * to go away or has just come back. Connections in use finish first, so the
 * closing isn't waited for.
 */
export const evictTenantConnection = (organizationId: string): void => {
  const cacheKey = tenantConnectionCacheKey(organizationId);
  const instance = lruCache.get(cacheKey) as Knex | undefined;

  if (instance) {
    lruCache.del(cacheKey);
    instance.destroy().catch(() => undefined);
  }
};

/**
 * Closes every cached organisation pool. Called when the app shuts down, so
 * a closed app (each e2e spec file builds one) leaves no idle connections
 * holding the database's connection limit.
 */
export const destroyTenantConnections = async (): Promise<void> => {
  const instances = lruCache.values() as Knex[];
  lruCache.reset();
  await Promise.all(
    instances.map((instance) => instance.destroy().catch(() => undefined)),
  );
};

/**
 * Tenant migrations are written in TypeScript and normally run compiled from
 * dist/. When this file itself is running from source (jest e2e, ts-node),
 * the migrations beside it are still .ts, and asking for .js finds none: an
 * organisation built that way gets an empty database.
 */
const TENANT_MIGRATION_EXTENSIONS = __filename.endsWith('.ts')
  ? ['.ts']
  : ['.js'];

export const TenancyDatabaseProxyProvider = ClsModule.forFeatureAsync({
  provide: TENANCY_DB_CONNECTION,
  global: true,
  strict: true,
  inject: [ConfigService, ClsService],
  useFactory: async (configService: ConfigService, cls: ClsService) => () => {
    const organizationId = cls.get<string>('organizationId');
    const database = tenantDatabaseName(
      configService.get<string>('tenantDatabase.dbNamePrefix') ||
        'bigcapital_tenant_',
      organizationId,
    );
    const cacheKey = tenantConnectionCacheKey(organizationId);
    const cachedInstance = lruCache.get(cacheKey);

    if (cachedInstance) {
      return cachedInstance;
    }
    const knexInstance = knex({
      client: configService.get('tenantDatabase.client'),
      connection: {
        host: configService.get('tenantDatabase.host'),
        port: configService.get('tenantDatabase.port'),
        user: configService.get('tenantDatabase.user'),
        password: configService.get('tenantDatabase.password'),
        database,
        charset: 'utf8',
      },
      migrations: {
        directory: configService.get('tenantDatabase.migrationsDir'),
        loadExtensions: TENANT_MIGRATION_EXTENSIONS,
      },
      seeds: {
        directory: configService.get('tenantDatabase.seedsDir'),
      },
      pool: { min: 0, max: 7 },
      compileSqlOnError: false,
      ...knexSnakeCaseMappers({ upperCase: true }),
    });
    lruCache.set(cacheKey, knexInstance);

    return knexInstance;
  },
  type: 'function',
});

@Global()
@Module({
  imports: [TenancyDatabaseProxyProvider],
  providers: [UnitOfWork],
  exports: [UnitOfWork],
})
export class TenancyDatabaseModule implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await destroyTenantConnections();
  }
}
