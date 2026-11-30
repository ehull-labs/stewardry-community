import { CLS_REQ, ClsService } from 'nestjs-cls';
import {
  ApiScope,
  CLS_API_KEY_ID,
  CLS_API_KEY_SCOPES,
  scopesSatisfy,
} from '@/common/types/Scopes';
import { getAuthApiKey } from '../Auth.utils';

/**
 * The organisation metadata fields only the tax identifiers scope reaches.
 * Responses that carry organisation metadata leave them out for a caller
 * holding a scope such as `organization:read` but not this one.
 */
export const TaxIdentifierFields = [
  'utr',
  'vatNumber',
  'companyNumber',
  'taxNumber',
] as const;

/**
 * Whether an API key's granted scopes let it read the tax identifiers.
 * A null list marks a key that was never scoped (legacy and full access
 * keys), which stays unrestricted as it is on every other route.
 * @param {string[] | null | undefined} grantedScopes
 * @returns {boolean}
 */
export function scopesMayReadTaxIdentifiers(
  grantedScopes: string[] | null | undefined,
): boolean {
  if (grantedScopes === null || grantedScopes === undefined) {
    return true;
  }
  return scopesSatisfy(grantedScopes, ApiScope.CompanyTaxIdentifiersRead);
}

/**
 * Whether the caller of the current request may see the tax identifiers.
 *
 * "API key or webapp" is decided as `ScopeGuard` decides it, from the
 * Authorization header, never from whether authentication happened to fill
 * the API key context. The signed-in webapp carries no API key, so it always
 * may. An API key (an app's or a plain one) may only when its scopes include
 * the tax identifiers scope, or it was never scoped; a key whose scopes are
 * unknown here may not.
 *
 * A key speaks for one organisation, and its scopes only govern that one: an
 * API key never sees the tax identifiers of any other organisation its user
 * belongs to, whatever it was granted.
 * @param {ClsService} cls - The request context `AuthApiKeyAuthorization` fills.
 * @param {string} organizationId - The organisation whose identifiers would be
 *   shown; the key's own when left out.
 * @returns {boolean}
 */
export function callerMayReadTaxIdentifiers(
  cls: ClsService,
  organizationId?: string,
): boolean {
  const request = cls.get(CLS_REQ);
  const apiKey = getAuthApiKey(request?.headers?.authorization || '');

  if (!apiKey) {
    return true;
  }
  if (!cls.get(CLS_API_KEY_ID)) {
    return false;
  }
  if (
    organizationId !== undefined &&
    organizationId !== cls.get<string>('organizationId')
  ) {
    return false;
  }
  return scopesMayReadTaxIdentifiers(
    cls.get<string[] | null>(CLS_API_KEY_SCOPES),
  );
}
