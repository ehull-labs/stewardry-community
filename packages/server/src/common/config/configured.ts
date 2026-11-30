/**
 * A variable that is present but empty is not configuration.
 *
 * Docker Compose substitutes an unset host variable as a blank string rather
 * than omitting it, so `FOO=${FOO}` in a compose file always reaches the
 * container as `FOO=`. Every one of these config files then passed that on as
 * a value, and downstream code that asks `x ?? default` or `if (x === undefined)`
 * cannot tell it apart from a deliberate setting — because `''` is neither
 * null nor undefined.
 *
 * This already cost us once. `COMPANIES_HOUSE_BASE_URL=` reached axios as
 * `baseURL: ''`, which resolves a relative path against no base at all, so the
 * register lookup asked localhost and failed with ECONNREFUSED 127.0.0.1:80 —
 * reporting a connection problem for what was a configuration one. Every other
 * blank variable on the production host is the same shape waiting to happen.
 *
 * Normalising at the config layer means the distinction is made once, where
 * the environment is read, rather than at each of the places that consume it.
 * "Unset" then means what it says everywhere downstream.
 *
 * Note this returns a string, never a number: it is for the raw environment
 * value, so `parseInt(configured(X) ?? '60', 10)` keeps working — and keeps
 * working for a legitimate "0", which `X || '60'` would silently discard.
 *
 * @param {string | undefined} value - The raw environment value.
 * @returns {string | undefined} The trimmed value, or undefined if there is none.
 */
export const configured = (value: string | undefined): string | undefined =>
  value && value.trim() ? value.trim() : undefined;
