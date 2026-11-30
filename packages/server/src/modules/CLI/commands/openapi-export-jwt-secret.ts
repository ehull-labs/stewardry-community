import { randomBytes } from 'crypto';

/**
 * The OpenAPI export builds the whole app only to read its route metadata: it
 * never signs or checks a session token. The JWT guard still refuses to build
 * the app without a secret, so when none is set the export gets a random one
 * that lives and dies with the process. A secret that is already set is kept.
 */
export function ensureExportJwtSecret(
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (!env.APP_JWT_SECRET) {
    env.APP_JWT_SECRET = randomBytes(48).toString('base64');
  }
}
