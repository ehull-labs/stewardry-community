import { registerAs } from '@nestjs/config';
import { configured } from './configured';

/**
 * Companies House register access.
 *
 * Optional: with no key the lookup is switched off and the company profile
 * falls back to what a person types, which is a smaller feature rather than
 * a broken one.
 */
export default registerAs('companiesHouse', () => ({
  apiKey: configured(process.env.COMPANIES_HOUSE_API_KEY),

  /*
   * The register's address. Only ever set away from the default in tests, so
   * the whole path — fetch, map, store, serve — can be exercised against a
   * stand-in without a key and without touching the real register.
   */
  baseUrl: configured(process.env.COMPANIES_HOUSE_BASE_URL),
}));
