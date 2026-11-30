import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { SignBillingLaunchService } from './SignBillingLaunch.service';

const NOW_SECONDS = 1_800_000_000;
const TTL_SECONDS = 120;

const serviceWith = (
  billingService: Record<string, string | undefined>,
  session = { organizationId: 'org-abc', userId: 42 },
) => {
  const config = {
    get: (key: string) => billingService[key.replace('billingService.', '')],
  } as unknown as ConfigService;
  const tenancy = {
    getTenantJobPayload: async () => session,
  } as unknown as TenancyContext;

  return new SignBillingLaunchService(config, tenancy);
};

const configured = {
  launchUrl: 'https://billing.example.test/launch',
  launchSecret: 'launch-secret',
};

describe('SignBillingLaunchService', () => {
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW_SECONDS * 1000);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('signs org, user and exp as the billing service verifies them', async () => {
    const { url, expiresAt } = await serviceWith(configured).signLaunch();
    const launch = new URL(url);

    expect(launch.origin + launch.pathname).toBe(configured.launchUrl);
    expect(Object.fromEntries(launch.searchParams)).toEqual({
      org: 'org-abc',
      user: '42',
      exp: String(NOW_SECONDS + TTL_SECONDS),
      sig: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(expiresAt).toBe(
      new Date((NOW_SECONDS + TTL_SECONDS) * 1000).toISOString(),
    );
  });

  it('matches a signature worked out outside this codebase', () => {
    // printf 'org-abc\n42\n1800000000' | openssl dgst -sha256 -hmac launch-secret
    expect(
      SignBillingLaunchService.sign(
        'launch-secret',
        'org-abc',
        '42',
        '1800000000',
      ),
    ).toBe('f33c46093bc06ac13e6af2ee1e90ad5bfe5bca58c2fe6b9677ebdc79fe3d4639');
  });

  it('keeps the query string of the configured url, but not its launch fields', async () => {
    const { url } = await serviceWith({
      ...configured,
      launchUrl: 'https://billing.example.test/launch?from=core&user=9',
    }).signLaunch();
    const params = new URL(url).searchParams;

    expect(params.get('from')).toBe('core');
    expect(params.getAll('user')).toEqual(['42']);
  });

  it.each([
    ['url', { launchSecret: 'launch-secret' }],
    ['secret', { launchUrl: 'https://billing.example.test/launch' }],
  ])('is not found without a %s', async (_, partial) => {
    await expect(serviceWith(partial).signLaunch()).rejects.toThrow(
      NotFoundException,
    );
  });

  it('refuses to sign a value holding a newline', async () => {
    await expect(
      serviceWith(configured, {
        organizationId: 'org\n42',
        userId: 42,
      }).signLaunch(),
    ).rejects.toThrow('newline');
  });
});
