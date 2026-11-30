import type {
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import { transformToCamelCase } from '@/utils';

type Post = (path: string, body: unknown) => Promise<{ data: any }>;

/**
 * The API snake_cases every response key, WebAuthn options included, and
 * Safari refuses creation options without `pubKeyCredParams` or
 * `user.displayName`. Only keys are renamed; base64url values pass through.
 */
async function ceremonyOptions<Options>(
  post: Post,
  path: string,
  body: unknown,
) {
  const response = await post(path, body);
  return transformToCamelCase(response.data) as {
    challengeId: string;
    options: Options;
  };
}

/**
 * A starting name for a new passkey, so a list of them says which device each
 * belongs to. iPadOS Safari reports itself as a Mac; touch points give it away.
 */
export function passkeyName({
  userAgent,
  maxTouchPoints = 0,
}: {
  userAgent: string;
  maxTouchPoints?: number;
}) {
  if (/iPhone/.test(userAgent)) return 'iPhone';
  if (/iPad/.test(userAgent)) return 'iPad';
  if (/Macintosh/.test(userAgent)) return maxTouchPoints > 1 ? 'iPad' : 'Mac';
  if (/Android/.test(userAgent))
    return /Mobile/.test(userAgent) ? 'Android phone' : 'Android tablet';
  if (/Windows/.test(userAgent)) return 'Windows PC';
  if (/CrOS/.test(userAgent)) return 'Chromebook';
  if (/Linux/.test(userAgent)) return 'Linux computer';
  return 'Passkey';
}

export async function registerPasskey(
  post: Post,
  start: typeof startRegistration,
  reauthToken: string,
  name = 'Passkey',
) {
  const { challengeId, options } = await ceremonyOptions<
    Parameters<typeof startRegistration>[0]
  >(post, 'auth/security/passkeys/registration/options', { reauthToken });
  const response = await start(options);
  await post('auth/security/passkeys/registration/verify', {
    reauthToken,
    challengeId,
    response,
    name,
  });
}

export async function authenticateWithPasskey(
  post: Post,
  start: typeof startAuthentication,
) {
  const { challengeId, options } = await ceremonyOptions<
    Parameters<typeof startAuthentication>[0]
  >(post, 'auth/passkeys/authentication/options', {});
  const response = await start(options);
  const verified = await post('auth/passkeys/authentication/verify', {
    challengeId,
    response,
  });
  return verified.data;
}
