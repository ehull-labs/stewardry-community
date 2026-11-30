/**
 * The secret every session token is signed with. The server refuses to start
 * without one, and in production refuses the old sample value and anything
 * too short to resist guessing, so a missing or copied-in secret can never
 * let someone forge a session.
 */
export const MIN_PRODUCTION_JWT_SECRET_LENGTH = 32;

const KNOWN_WEAK_SECRETS = new Set(['123123']);

export function assertJwtSecret(
  secret: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string {
  if (!secret) {
    throw new Error(
      'APP_JWT_SECRET is not configured. Generate one with `openssl rand -base64 48` and set it in the environment.',
    );
  }
  if (
    nodeEnv === 'production' &&
    (KNOWN_WEAK_SECRETS.has(secret) ||
      secret.length < MIN_PRODUCTION_JWT_SECRET_LENGTH)
  ) {
    throw new Error(
      `APP_JWT_SECRET is too weak for production: use at least ${MIN_PRODUCTION_JWT_SECRET_LENGTH} random characters (\`openssl rand -base64 48\`).`,
    );
  }
  return secret;
}
