import { findUnknownScopes, USER_ONLY_SCOPES } from '@/common/types/Scopes';

/**
 * The listing's scopes an installation here can hold: known to this instance
 * and not reserved for a person's own keys.
 * @param {string[]} requested - The listing's `scopesRequested`.
 * @returns {string[]}
 */
export const grantableScopes = (requested: string[]): string[] => {
  const unknown = new Set(findUnknownScopes(requested));
  return requested.filter(
    (scope) =>
      !unknown.has(scope) && !(USER_ONLY_SCOPES as string[]).includes(scope),
  );
};

/**
 * What the listing asks for that was never put to the organisation: beyond
 * what it was offered when it last consented, and not already granted. A
 * scope declined at install was offered, so it never shows here.
 * @param {string[]} requested - The listing's `scopesRequested`.
 * @param {string[]} granted - The installation's `scopesGranted`.
 * @param {string[] | null | undefined} offered - Its `scopesOffered`; a row
 *   from before that was recorded counts its grant as what it was offered.
 * @returns {string[]}
 */
export const pendingScopes = (
  requested: string[],
  granted: string[],
  offered?: string[] | null,
): string[] => {
  const considered = new Set([...(offered ?? granted), ...granted]);
  return grantableScopes(requested).filter((scope) => !considered.has(scope));
};
