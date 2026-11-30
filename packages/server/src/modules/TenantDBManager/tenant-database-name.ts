import { sanitizeDatabaseName } from '@/utils/sanitize-database-name';

/**
 * Resolves the physical tenant database name from the configured prefix.
 *
 * Keep every tenant connection, migration command and lifecycle operation on
 * this one resolver so a custom prefix cannot create a database that runtime
 * code subsequently fails to find.
 */
export const tenantDatabaseName = (
  dbNamePrefix: string,
  organizationId: string,
): string => sanitizeDatabaseName(`${dbNamePrefix}${organizationId}`);
