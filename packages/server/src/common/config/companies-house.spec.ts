import companiesHouse from './companies-house';

/**
 * That a blank environment variable reads as unset.
 *
 * This is the boundary the production failure came through: the compose file
 * passes `COMPANIES_HOUSE_BASE_URL=${COMPANIES_HOUSE_BASE_URL}`, Compose
 * substitutes an unset host variable as an empty string, and an empty string
 * is not null, so every downstream `??` treated it as a deliberate value.
 */
describe('Companies House configuration', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('reads a blank base URL as unset', () => {
    process.env.COMPANIES_HOUSE_BASE_URL = '';

    expect(companiesHouse().baseUrl).toBeUndefined();
  });

  it('reads a whitespace-only base URL as unset', () => {
    process.env.COMPANIES_HOUSE_BASE_URL = '   ';

    expect(companiesHouse().baseUrl).toBeUndefined();
  });

  it('reads a blank key as unset, so the feature reports itself off', () => {
    process.env.COMPANIES_HOUSE_API_KEY = '';

    // The guard is `if (!apiKey)`, which already caught this — but a config
    // value that says "set to nothing" is a lie whatever reads it next.
    expect(companiesHouse().apiKey).toBeUndefined();
  });

  it('passes a real value through, trimmed', () => {
    process.env.COMPANIES_HOUSE_API_KEY = ' abc-123 ';
    process.env.COMPANIES_HOUSE_BASE_URL = 'http://127.0.0.1:9999';

    expect(companiesHouse()).toEqual(
      expect.objectContaining({
        apiKey: 'abc-123',
        baseUrl: 'http://127.0.0.1:9999',
      }),
    );
  });
});
