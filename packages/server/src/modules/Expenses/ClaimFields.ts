/**
 * Whether a claim field (a mileage line's or a use of home claim's) holds a
 * value: blank strings count as unset, as a form sends them.
 * @param {unknown} value
 * @returns {boolean}
 */
export const isClaimFieldSet = (value: unknown): boolean =>
  value !== undefined && value !== null && value !== '';
