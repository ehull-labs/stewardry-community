import billingServiceConfig from './billing-service';

const LAUNCH_ENV = [
  'BILLING_SERVICE_LAUNCH_URL',
  'BILLING_LAUNCH_SECRET',
  'MARKETPLACE_LAUNCH_SECRET',
];

describe('billing launch configuration', () => {
  const original = { ...process.env };

  beforeEach(() => {
    LAUNCH_ENV.forEach((name) => delete process.env[name]);
  });

  afterAll(() => {
    process.env = original;
  });

  it('is available with a url and its own secret', () => {
    process.env.BILLING_SERVICE_LAUNCH_URL = 'https://billing.example.test/';
    process.env.BILLING_LAUNCH_SECRET = 'billing-secret';
    process.env.MARKETPLACE_LAUNCH_SECRET = 'apps-secret';

    expect(billingServiceConfig()).toMatchObject({
      launchUrl: 'https://billing.example.test/',
      launchSecret: 'billing-secret',
      launchAvailable: true,
    });
  });

  it.each([
    ['a blank url', '  ', 'billing-secret'],
    ['a blank secret', 'https://billing.example.test/', ' '],
  ])('is unavailable with %s', (_, url, secret) => {
    process.env.BILLING_SERVICE_LAUNCH_URL = url;
    process.env.BILLING_LAUNCH_SECRET = secret;

    expect(billingServiceConfig().launchAvailable).toBe(false);
  });

  it('never falls back to the app launch secret', () => {
    process.env.BILLING_SERVICE_LAUNCH_URL = 'https://billing.example.test/';
    process.env.MARKETPLACE_LAUNCH_SECRET = 'apps-secret';

    expect(billingServiceConfig().launchAvailable).toBe(false);
  });

  it('refuses the app launch secret, which would let an app launch pass as a billing login', () => {
    process.env.BILLING_SERVICE_LAUNCH_URL = 'https://billing.example.test/';
    process.env.BILLING_LAUNCH_SECRET = 'shared-secret';
    process.env.MARKETPLACE_LAUNCH_SECRET = ' shared-secret ';

    expect(billingServiceConfig()).toMatchObject({
      launchSecret: undefined,
      launchAvailable: false,
    });
  });
});
