/** The longest referral code the server accepts. */
const MAX_REFERRAL_CODE_LENGTH = 64;

/**
 * The referral code a sign-up link carries as `?ref=…`, if any. It is passed
 * on with the sign-up and never shown or stored by the webapp.
 * @param {string} search - `location.search`.
 * @returns {string | undefined}
 */
export function referralCodeFromSearch(search: string): string | undefined {
  const value = new URLSearchParams(search).get('ref')?.trim();
  return value ? value.slice(0, MAX_REFERRAL_CODE_LENGTH) : undefined;
}
