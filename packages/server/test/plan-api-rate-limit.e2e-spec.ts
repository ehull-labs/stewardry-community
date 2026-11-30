import request = require('supertest');
import * as crypto from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { planTestClient } from './_utils/plan';

const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;
const LIMIT = 3;

jest.setTimeout(60_000);

let app: INestApplication;
let org: OnboardedOrg;
let client: ReturnType<typeof planTestClient>;

beforeAll(async () => {
  process.env.PLAN_ENTITLEMENTS_ENFORCED = 'true';
  process.env.BILLING_SERVICE_TOKEN = TOKEN;
  delete process.env.BILLING_SERVICE_URL;
  delete process.env.BILLING_SERVICE_SIGNING_SECRET;

  // Imported only now: config is read when the module is created.
  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.listen(0, '127.0.0.1');

  org = await createOnboardedOrg(app);
  client = planTestClient(app, org, TOKEN);
}, 300_000);

afterAll(async () => {
  await app?.close();
});

const newKey = async () =>
  (
    await client
      .asOwner('post', '/api-keys/generate')
      .send({
        name: `rate-${crypto.randomBytes(4).toString('hex')}`,
        scopes: ['items:read'],
      })
      .expect(201)
  ).body.key as string;

const withKey = (key: string) =>
  request(app.getHttpServer())
    .get('/items')
    .set('organization-id', org.organizationId)
    .set('Authorization', `Bearer ${key}`);

describe('Plan API rate limit (api_requests_per_minute)', () => {
  it("shares one budget across the organisation's plain keys, then answers 429 with Retry-After", async () => {
    await client.setPlan({
      features: ['api'],
      limits: { api_requests_per_minute: LIMIT },
    });
    const first = await newKey();
    const second = await newKey();

    await withKey(first).expect(200);
    await withKey(second).expect(200);
    await withKey(first).expect(200);

    const refused = await withKey(second);
    expect(refused.status).toBe(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  });

  it('never counts or limits the web app', async () => {
    for (let i = 0; i < LIMIT + 2; i++) {
      await client.asOwner('get', '/items').expect(200);
    }
  });
});
