import request = require('supertest');
import * as crypto from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { expectFeatureRefusal, planTestClient } from './_utils/plan';

const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;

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

const generateKey = () =>
  client.asOwner('post', '/api-keys/generate').send({
    name: `plan-api-${crypto.randomBytes(4).toString('hex')}`,
    scopes: ['items:read'],
  });

const withKey = (key: string) =>
  request(app.getHttpServer())
    .get('/items')
    .set('organization-id', org.organizationId)
    .set('Authorization', `Bearer ${key}`);

describe('Plan feature api: plain API keys', () => {
  it('refuses creating a plain key on a plan without api', async () => {
    await client.setPlan({ features: [] });
    expectFeatureRefusal(await generateKey(), 'api');
  });

  it('stops an existing key after a downgrade and starts it again after an upgrade', async () => {
    await client.setPlan({ features: ['api'] });
    const created = await generateKey().expect(201);
    const key = created.body.key as string;

    await withKey(key).expect(200);

    await client.setPlan({ features: [] });
    expectFeatureRefusal(await withKey(key), 'api');

    await client.setPlan({ features: ['api'] });
    await withKey(key).expect(200);
  });

  it('leaves the web app alone on a plan without api', async () => {
    await client.setPlan({ features: [] });
    await client.asOwner('get', '/items').expect(200);
  });
});

describe('Plan feature api: webhooks', () => {
  it('refuses creating a webhook subscription on a plan without api', async () => {
    await client.setPlan({ features: [] });
    const res = await client.asOwner('post', '/webhooks/subscriptions').send({
      eventName: 'onSaleInvoiceCreated',
      targetUrl: 'https://example.com/hooks/stewardry',
    });
    expectFeatureRefusal(res, 'api');
  });
});
