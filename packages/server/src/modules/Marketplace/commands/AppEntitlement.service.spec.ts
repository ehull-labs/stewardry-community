import axios from 'axios';
import { signWebhookPayload } from '@/modules/Webhooks/utils';
import { ServiceError } from '@/modules/Items/ServiceError';
import { AppEntitlementService } from './AppEntitlement.service';

jest.mock('axios');
const get = axios.get as jest.MockedFunction<typeof axios.get>;

const URL = 'https://billing.example.test/entitlements';
const SECRET = 'signing-secret';
const ORG = 'org-1';
const OPEN_APP = { slug: 'open-app', requiresEntitlement: false };
const GATED_APP = { slug: 'gated-app', requiresEntitlement: true };

const configured = () =>
  new AppEntitlementService({
    get: (key: string) =>
      ({
        'billingService.entitlementsUrl': URL,
        'billingService.signingSecret': SECRET,
      })[key],
  } as any);

const answers = (allowed: unknown) =>
  get.mockResolvedValue({ status: 200, data: { allowed } } as any);

const refusal = (promise: Promise<void>) =>
  promise.then(
    () => {
      throw new Error('Expected a refusal.');
    },
    (error) => error as ServiceError,
  );

describe('AppEntitlementService', () => {
  let now: jest.SpyInstance;
  let clock: number;

  beforeEach(() => {
    get.mockReset();
    clock = 1_700_000_000_000;
    now = jest.spyOn(Date, 'now').mockImplementation(() => clock);
  });
  afterEach(() => now.mockRestore());

  describe('with no billing service', () => {
    it.each([
      ['nothing set', {}],
      ['no entitlement url', { 'billingService.signingSecret': SECRET }],
      ['no signing secret', { 'billingService.entitlementsUrl': URL }],
    ])('allows every app and asks nobody: %s', async (_, values) => {
      const service = new AppEntitlementService({
        get: (key: string) => values[key],
      } as any);

      await service.assertAllowed(ORG, GATED_APP);

      expect(get).not.toHaveBeenCalled();
    });
  });

  describe('asking the billing service', () => {
    it('allows when it says yes', async () => {
      answers(true);
      await expect(
        configured().assertAllowed(ORG, GATED_APP),
      ).resolves.toBeUndefined();
    });

    it('refuses with APP_NOT_ENTITLED and the app when it says no', async () => {
      answers(false);
      const error = await refusal(configured().assertAllowed(ORG, GATED_APP));

      expect(error).toBeInstanceOf(ServiceError);
      expect(error.errorType).toBe('APP_NOT_ENTITLED');
      expect(error.getStatus()).toBe(403);
      expect(error.payload).toEqual({ app: 'gated-app' });
    });

    it('asks about an app that needs no entitlement too, and honours a no', async () => {
      answers(false);
      const error = await refusal(configured().assertAllowed(ORG, OPEN_APP));

      expect(error.errorType).toBe('APP_NOT_ENTITLED');
    });

    it('sends the organisation and app, signed, with a short timeout', async () => {
      answers(true);
      await configured().assertAllowed(ORG, GATED_APP);

      const [url, options] = get.mock.calls[0];
      const timestamp = Math.floor(clock / 1000);

      expect(url).toBe(URL);
      expect(options.params).toEqual({ org: ORG, app: 'gated-app' });
      expect(options.timeout).toBe(3000);
      expect(options.headers).toMatchObject({
        'X-Billing-Organization': ORG,
        'X-Billing-Timestamp': String(timestamp),
        'X-Billing-Signature': `sha256=${signWebhookPayload(
          SECRET,
          timestamp,
          'org-1\ngated-app',
        )}`,
      });
    });
  });

  describe('caching', () => {
    it('reuses an answer for 60 seconds, per organisation and app', async () => {
      answers(true);
      const service = configured();

      await service.assertAllowed(ORG, GATED_APP);
      clock += 59_999;
      await service.assertAllowed(ORG, GATED_APP);
      expect(get).toHaveBeenCalledTimes(1);

      await service.assertAllowed('org-2', GATED_APP);
      await service.assertAllowed(ORG, OPEN_APP);
      expect(get).toHaveBeenCalledTimes(3);
    });

    it('caches a no as well', async () => {
      answers(false);
      const service = configured();

      await refusal(service.assertAllowed(ORG, GATED_APP));
      await refusal(service.assertAllowed(ORG, GATED_APP));

      expect(get).toHaveBeenCalledTimes(1);
    });

    it('asks again after 60 seconds and takes the new answer', async () => {
      answers(true);
      const service = configured();
      await service.assertAllowed(ORG, GATED_APP);

      clock += 60_000;
      answers(false);

      const error = await refusal(service.assertAllowed(ORG, GATED_APP));
      expect(error.errorType).toBe('APP_NOT_ENTITLED');
      expect(get).toHaveBeenCalledTimes(2);
    });
  });

  describe('when the billing service cannot answer', () => {
    const FAILURES: Array<[string, () => void]> = [
      ['a network error', () => get.mockRejectedValue(new Error('refused'))],
      ['a 500', () => get.mockResolvedValue({ status: 500, data: {} } as any)],
      ['a 404', () => get.mockResolvedValue({ status: 404, data: {} } as any)],
      ['a redirect', () => get.mockResolvedValue({ status: 302 } as any)],
      ['no verdict in the body', () => answers(undefined)],
      ['a verdict that is not a boolean', () => answers('true')],
    ];

    it.each(FAILURES)(
      'uses a yes up to a day old after %s',
      async (_, fail) => {
        answers(true);
        const service = configured();
        await service.assertAllowed(ORG, GATED_APP);

        clock += 24 * 3_600_000 - 1;
        fail();

        await expect(
          service.assertAllowed(ORG, GATED_APP),
        ).resolves.toBeUndefined();
      },
    );

    it.each(FAILURES)(
      'refuses an app needing entitlement once its last yes is a day old, after %s',
      async (_, fail) => {
        answers(true);
        const service = configured();
        await service.assertAllowed(ORG, GATED_APP);

        clock += 24 * 3_600_000;
        fail();

        const error = await refusal(service.assertAllowed(ORG, GATED_APP));
        expect(error.errorType).toBe('APP_NOT_ENTITLED');
      },
    );

    it('falls back to the flag, not a day-old no, on an app needing no entitlement', async () => {
      answers(false);
      const service = configured();
      await refusal(service.assertAllowed(ORG, OPEN_APP));

      clock += 24 * 3_600_000;
      get.mockRejectedValue(new Error('refused'));

      await expect(
        service.assertAllowed(ORG, OPEN_APP),
      ).resolves.toBeUndefined();
    });

    it('uses an expired no on an app that needs no entitlement', async () => {
      answers(false);
      const service = configured();
      await refusal(service.assertAllowed(ORG, OPEN_APP));

      clock += 3_600_000;
      get.mockRejectedValue(new Error('refused'));

      const error = await refusal(service.assertAllowed(ORG, OPEN_APP));
      expect(error.errorType).toBe('APP_NOT_ENTITLED');
    });

    it('tries again on the next check rather than caching the failure', async () => {
      get.mockRejectedValue(new Error('refused'));
      const service = configured();
      await refusal(service.assertAllowed(ORG, GATED_APP));

      answers(true);

      await expect(
        service.assertAllowed(ORG, GATED_APP),
      ).resolves.toBeUndefined();
    });

    it.each(FAILURES)(
      'with no answer at all, refuses an app needing entitlement after %s',
      async (_, fail) => {
        fail();
        const error = await refusal(configured().assertAllowed(ORG, GATED_APP));

        expect(error.errorType).toBe('APP_NOT_ENTITLED');
      },
    );

    it('with no answer at all, allows an app needing no entitlement', async () => {
      get.mockRejectedValue(new Error('refused'));

      await expect(
        configured().assertAllowed(ORG, OPEN_APP),
      ).resolves.toBeUndefined();
    });
  });

  describe('forgetting', () => {
    it('asks again about every app of an organisation once told to forget it', async () => {
      answers(true);
      const service = configured();
      await service.assertAllowed(ORG, GATED_APP);
      await service.assertAllowed('org-2', GATED_APP);

      service.forgetOrganization(ORG);
      await service.assertAllowed(ORG, GATED_APP);
      await service.assertAllowed('org-2', GATED_APP);

      expect(get).toHaveBeenCalledTimes(3);
    });

    it('tells the other processes, and forgets when they say so', async () => {
      const handlers: Record<string, (message: string) => void> = {};
      const bus = {
        on: (topic: string, handler: (message: string) => void) => {
          handlers[topic] = handler;
        },
        publish: jest.fn(),
      };
      answers(true);
      const service = new AppEntitlementService(
        {
          get: (key: string) =>
            ({
              'billingService.entitlementsUrl': URL,
              'billingService.signingSecret': SECRET,
            })[key],
        } as any,
        bus as any,
      );
      await service.assertAllowed(ORG, GATED_APP);

      service.forgetOrganization(ORG);
      expect(bus.publish).toHaveBeenCalledWith('app-entitlements', ORG);

      await service.assertAllowed(ORG, GATED_APP);
      handlers['app-entitlements'](ORG);
      await service.assertAllowed(ORG, GATED_APP);
      expect(get).toHaveBeenCalledTimes(3);
    });
  });
});
