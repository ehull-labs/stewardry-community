/**
 * The exchange rate of a document in the organisation's base currency.
 */
export const DEFAULT_EXCHANGE_RATE = 1;

/**
 * Retrieves the currency whose latest exchange rate a document needs once the
 * given customer is picked, or null when the customer trades in the base
 * currency (or has no currency) and the rate is simply 1.
 * @param {{ currencyCode?: string | null }} customer - The camelCased customer.
 * @param {string} baseCurrency - The organisation's base currency.
 * @returns {string | null}
 */
export function getCustomerExchangeRateCurrency(
  customer: { currencyCode?: string | null } | null | undefined,
  baseCurrency: string | undefined,
): string | null {
  const currencyCode = customer?.currencyCode;

  if (!currencyCode || currencyCode === baseCurrency) {
    return null;
  }
  return currencyCode;
}

/**
 * Retrieves the rate to put on the document from the latest exchange rate
 * response, falling back to 1 when the rate service is not configured or
 * failed.
 * @param {{ exchangeRate?: number | null }} latest - The camelCased response.
 * @returns {number}
 */
export function getFetchedExchangeRate(
  latest: { exchangeRate?: number | null } | null | undefined,
): number {
  return latest?.exchangeRate || DEFAULT_EXCHANGE_RATE;
}
