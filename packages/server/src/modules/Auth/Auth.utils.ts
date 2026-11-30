import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import {
  AuthApiKeyLookupPrefixLength,
  AuthApiKeyPrefix,
} from './Auth.constants';

/**
 * Matches the `Bearer ` scheme regardless of its casing, so only the scheme is
 * stripped and the credential keeps its original case.
 */
const AuthBearerSchemeRegex = /^bearer\s+/i;

export const hashPassword = (password: string): Promise<string> =>
  new Promise((resolve) => {
    bcrypt.genSalt(10, (error, salt) => {
      bcrypt.hash(password, salt, (err, hash: string) => {
        resolve(hash);
      });
    });
  });

/**
 * Extracts and validates an API key from the Authorization header.
 * The `Bearer ` scheme is matched case-insensitively, the key itself is never
 * case-folded as API keys are case-sensitive credentials.
 * @param {string} authorization - Full authorization header content.
 * @returns {string} The API key, or an empty string when the credential is not an API key.
 */
export const getAuthApiKey = (authorization: string): string => {
  const apiKey = (authorization || '')
    .replace(AuthBearerSchemeRegex, '')
    .trim();

  return apiKey.startsWith(AuthApiKeyPrefix) ? apiKey : '';
};

/**
 * Hashes the given plaintext API key for storage and lookup.
 * Used by both key generation and key authorization, so they can never drift.
 * @param {string} key - The plaintext API key.
 * @returns {string} Hex-encoded sha256 digest of the given key.
 */
export const hashApiKey = (key: string): string =>
  crypto.createHash('sha256').update(key, 'utf8').digest('hex');

/**
 * Derives the non-secret lookup handle of the given plaintext API key, used to
 * narrow the candidate rows before the constant-time hash comparison.
 * @param {string} key - The plaintext API key.
 * @returns {string} The leading characters of the key, the `bc_` prefix included.
 */
export const getApiKeyLookupPrefix = (key: string): string =>
  (key || '').substring(0, AuthApiKeyLookupPrefixLength);

/** True for a row turned off; a row with no flag set counts as on. */
export const isDeactivated = (row: { active?: boolean | number | null }) =>
  row.active === false || row.active === 0;
