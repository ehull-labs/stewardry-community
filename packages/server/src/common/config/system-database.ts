import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('systemDatabase', () => ({
  client: 'mysql',
  host:
    configured(process.env.SYSTEM_DB_HOST) || configured(process.env.DB_HOST),
  port:
    configured(process.env.SYSTEM_DB_PORT) ||
    configured(process.env.DB_PORT) ||
    3306,
  user:
    configured(process.env.SYSTEM_DB_USER) || configured(process.env.DB_USER),
  password:
    configured(process.env.SYSTEM_DB_PASSWORD) ||
    configured(process.env.DB_PASSWORD),
  databaseName:
    configured(process.env.SYSTEM_DB_NAME) || configured(process.env.DB_NAME),
  migrationDir:
    configured(process.env.SYSTEM_DB_MIGRATION_DIR) ||
    './src/database/system/migrations',
  seedsDir:
    configured(process.env.SYSTEM_DB_SEEDS_DIR) ||
    './src/database/system/seeds',
}));
