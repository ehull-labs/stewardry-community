import * as crypto from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { FakeBillingService } from './_utils/fake-billing-service';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

/**
 * The signed launch into the billing service, verified the way the billing
 * service does it: from the query string alone, with the shared secret.
 */

const LAUNCH_URL = 'https://billing.example.test/launch';
const LAUNCH_SECRET = crypto.randomBytes(16).toString('hex');
const APP_LAUNCH_SECRET = crypto.randomBytes(16).toString('hex');

let app: INestApplication;
let fake: FakeBillingService;
let org: OnboardedOrg;

const launch = (organizationId = org.organizationId) =>
  request(app.getHttpServer())
    .post('/billing/launch')
    .set('organization-id', organizationId)
    .set('Authorization', org.authorization);

const signatureOver = (secret: string, params: URLSearchParams) =>
  crypto
    .createHmac('sha256', secret)
    .update(`${params.get('org')}\n${params.get('user')}\n${params.get('exp')}`)
    .digest('hex');

beforeAll(async () => {
  const signingSecret = crypto.randomBytes(16).toString('hex');
  fake = new FakeBillingService(signingSecret);
  const fakeUrl = await fake.start();

  process.env.BILLING_SERVICE_URL = fakeUrl;
  process.env.BILLING_SERVICE_SIGNING_SECRET = signingSecret;
  process.env.BILLING_SERVICE_LAUNCH_URL = LAUNCH_URL;
  process.env.BILLING_LAUNCH_SECRET = LAUNCH_SECRET;
  process.env.MARKETPLACE_LAUNCH_SECRET = APP_LAUNCH_SECRET;

  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();

  org = await createOnboardedOrg(app);
}, 300_000);

afterAll(async () => {
  await app?.close();
  await fake?.stop();
});

describe('Billing launch', () => {
  it('signs a launch the billing service can verify, for two minutes', async () => {
    const before = Math.floor(Date.now() / 1000);
    const res = await launch().expect(200);
    const url = new URL(res.body.url);
    const params = url.searchParams;

    expect(`${url.origin}${url.pathname}`).toBe(LAUNCH_URL);
    expect([...params.keys()].sort()).toEqual(['exp', 'org', 'sig', 'user']);
    expect(params.get('org')).toBe(org.organizationId);
    expect(params.get('sig')).toBe(signatureOver(LAUNCH_SECRET, params));
    expect(params.get('sig')).not.toBe(
      signatureOver(APP_LAUNCH_SECRET, params),
    );

    const exp = Number(params.get('exp'));
    expect(exp).toBeGreaterThanOrEqual(before + 120);
    expect(exp).toBeLessThanOrEqual(before + 122);
    expect(res.body.expires_at).toBe(new Date(exp * 1000).toISOString());
  });

  it('signs the same user id the billing events carry', async () => {
    await fake.waitFor(
      () =>
        fake.eventsOf('organization.created', org.organizationId).length > 0,
    );
    const [created] = fake.eventsOf('organization.created', org.organizationId);

    const res = await launch().expect(200);

    expect(new URL(res.body.url).searchParams.get('user')).toBe(
      String(created.body.data.owner.user_id),
    );
  });

  it('refuses an organisation the user is not a member of', async () => {
    const stranger = await createOnboardedOrg(app, { skipBuild: true });

    const res = await launch(stranger.organizationId);

    expect([401, 403]).toContain(res.status);
  });

  it('tells the webapp a launch is available', async () => {
    const res = await request(app.getHttpServer())
      .get('/organization/current')
      .set('organization-id', org.organizationId)
      .set('Authorization', org.authorization)
      .expect(200);

    expect(res.body.billing_launch_available).toBe(true);
  });

  it('needs a session', async () => {
    await request(app.getHttpServer())
      .post('/billing/launch')
      .set('organization-id', org.organizationId)
      .expect(401);
  });

  it('refuses an API key', async () => {
    const key = await request(app.getHttpServer())
      .post('/api-keys/generate')
      .set('organization-id', org.organizationId)
      .set('Authorization', org.authorization)
      .send({ name: 'billing-launch', scopes: ['items:read'] })
      .expect(201);

    await request(app.getHttpServer())
      .post('/billing/launch')
      .set('organization-id', org.organizationId)
      .set('Authorization', `Bearer ${key.body.key}`)
      .expect(403);
  });
});
