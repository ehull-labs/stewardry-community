import { configured } from './configured';
import throttle from './throttle';
import auth from './auth';
import s3 from './s3';
import plaid from './plaid';
import stripePayment from './stripe-payment';
import systemDatabase from './system-database';
import tenantDatabase from './tenant-database';

/**
 * That a blank environment variable reads as unset, everywhere.
 *
 * Compose substitutes an unset host variable as an empty string, so every
 * `FOO=${FOO}` in the compose file reaches the container as `FOO=`. This is
 * the shape that already broke the Companies House lookup; these pin the rest
 * of the config layer against it.
 */
describe('a blank environment variable', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  describe('the helper itself', () => {
    it.each([
      ['', undefined],
      ['   ', undefined],
      ['\t\n', undefined],
      [undefined, undefined],
      ['value', 'value'],
      ['  padded  ', 'padded'],
    ])('reads %p as %p', (input, expected) => {
      expect(configured(input as string | undefined)).toBe(expected);
    });

    it('keeps "0", which a truthiness check would have thrown away', () => {
      // The reason this is not `value || undefined`: a legitimate zero — a
      // throttle limit, a port — must survive.
      expect(configured('0')).toBe('0');
    });
  });

  describe('throttle limits', () => {
    it('falls back to the default rather than NaN', () => {
      process.env.THROTTLE_GLOBAL_TTL = '';
      process.env.THROTTLE_AUTH_LIMIT = '';

      const config = throttle();

      // `'' ?? '60000'` is '', and parseInt('') is NaN. A NaN limit reaches
      // the throttler and fails on every request it is asked to count.
      expect(config.global.ttl).toBe(60000);
      expect(config.auth.limit).toBe(30);
    });

    it('still honours a real value, zero included', () => {
      process.env.THROTTLE_AUTH_LIMIT = '0';

      expect(throttle().auth.limit).toBe(0);
    });
  });

  it('does not turn a blank reset window into NaN', () => {
    process.env.RESET_PASSWORD_SECONDS = '';

    expect(auth().resetPasswordSeconds).toBe(3600);
  });

  it('treats a blank TOTP encryption key as unconfigured', () => {
    process.env.TOTP_ENCRYPTION_KEY = '  ';

    expect(auth().totpEncryptionKey).toBeUndefined();
  });

  it('leaves S3 unconfigured rather than configured-with-nothing', () => {
    process.env.S3_ENDPOINT = '';
    process.env.S3_BUCKET = '';
    process.env.S3_ACCESS_KEY_ID = '';

    const config = s3();

    // An empty endpoint is the same shape as the empty axios baseURL: the SDK
    // treats it as a value and resolves it against nothing.
    expect(config.endpoint).toBeUndefined();
    expect(config.bucket).toBeUndefined();
    expect(config.accessKeyId).toBeUndefined();
  });

  it('leaves the payment and bank-feed credentials unset', () => {
    process.env.PLAID_CLIENT_ID = '';
    process.env.PLAID_LINK_WEBHOOK = '';
    process.env.STRIPE_PAYMENT_SECRET_KEY = '';

    expect(plaid().clientId).toBeUndefined();
    expect(plaid().linkWebhook).toBeUndefined();
    expect(stripePayment().secretKey).toBeUndefined();
  });

  it('falls through a blank specific database setting to the general one', () => {
    process.env.SYSTEM_DB_USER = '';
    process.env.DB_USER = 'bigcapital';
    process.env.SYSTEM_DB_NAME = '';
    process.env.DB_NAME = '';

    const config = systemDatabase();

    expect(config.user).toBe('bigcapital');
    // Both blank is not "a database named nothing"; it is no database named.
    expect(config.databaseName).toBeUndefined();
  });

  it('keeps a default that a blank value would otherwise replace', () => {
    process.env.S3_REGION = '';
    process.env.PLAID_ENV = '';

    expect(s3().region).toBe('US');
    expect(plaid().env).toBe('sandbox');
  });

  it('uses the correctly spelled tenant database prefix first', () => {
    process.env.TENANT_DB_NAME_PREFIX = 'stewardry_tenant_';
    process.env.TENANT_DB_NAME_PERFIX = 'legacy_tenant_';

    expect(tenantDatabase().dbNamePrefix).toBe('stewardry_tenant_');
  });

  it('keeps the legacy tenant database prefix as a compatibility alias', () => {
    process.env.TENANT_DB_NAME_PREFIX = '';
    process.env.TENANT_DB_NAME_PERFIX = 'legacy_tenant_';

    expect(tenantDatabase().dbNamePrefix).toBe('legacy_tenant_');
  });

  it('falls back to the established tenant database prefix', () => {
    process.env.TENANT_DB_NAME_PREFIX = '';
    process.env.TENANT_DB_NAME_PERFIX = '';

    expect(tenantDatabase().dbNamePrefix).toBe('bigcapital_tenant_');
  });
});
