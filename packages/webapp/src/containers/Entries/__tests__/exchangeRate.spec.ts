import { describe, expect, it } from 'vitest';
import {
  getCustomerExchangeRateCurrency,
  getFetchedExchangeRate,
} from '../exchangeRate';

describe('getCustomerExchangeRateCurrency', () => {
  it('needs no rate for a customer in the base currency', () => {
    expect(
      getCustomerExchangeRateCurrency({ currencyCode: 'GBP' }, 'GBP'),
    ).toBe(null);
  });

  it("fetches the rate of a foreign customer's currency", () => {
    expect(
      getCustomerExchangeRateCurrency({ currencyCode: 'EUR' }, 'GBP'),
    ).toBe('EUR');
  });

  it('needs no rate for a customer without a currency', () => {
    expect(getCustomerExchangeRateCurrency({}, 'GBP')).toBe(null);
    expect(getCustomerExchangeRateCurrency(undefined, 'GBP')).toBe(null);
  });
});

describe('getFetchedExchangeRate', () => {
  it('uses the fetched rate', () => {
    expect(getFetchedExchangeRate({ exchangeRate: 1.17 })).toBe(1.17);
  });

  it('falls back to 1 when no rate came back', () => {
    expect(getFetchedExchangeRate(undefined)).toBe(1);
    expect(getFetchedExchangeRate({ exchangeRate: 0 })).toBe(1);
  });
});
