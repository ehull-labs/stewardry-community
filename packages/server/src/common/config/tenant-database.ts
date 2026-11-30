import * as path from 'path';
import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('tenantDatabase', () => ({
  client: 'mysql',
  host:
    configured(process.env.TENANT_DB_HOST) || configured(process.env.DB_HOST),
  port:
    configured(process.env.TENANT_DB_PORT) ||
    configured(process.env.DB_PORT) ||
    3306,
  user:
    configured(process.env.TENANT_DB_USER) || configured(process.env.DB_USER),
  password:
    configured(process.env.TENANT_DB_PASSWORD) ||
    configured(process.env.DB_PASSWORD),
  dbNamePrefix:
    configured(process.env.TENANT_DB_NAME_PREFIX) ||
    // Keep the historical misspelling as a compatibility alias while allowing
    // new deployments to use the correctly named setting.
    configured(process.env.TENANT_DB_NAME_PERFIX) ||
    'bigcapital_tenant_',
  migrationsDir: path.join(__dirname, '../../database/tenant/migrations'),
  seedsDir: path.join(__dirname, '../../database/tenant/seeds/core'),
}));
