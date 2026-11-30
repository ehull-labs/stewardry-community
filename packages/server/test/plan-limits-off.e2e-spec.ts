import * as crypto from 'crypto';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { planTestClient } from './_utils/plan';

/** With enforcement off, a record that allows nothing refuses nothing. */
const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;

// The first request to a fresh organisation is slow while other suites run.
jest.setTimeout(60_000);

let app: INestApplication;
let org: OnboardedOrg;
let client: ReturnType<typeof planTestClient>;

beforeAll(async () => {
  process.env.PLAN_ENTITLEMENTS_ENFORCED = 'false';
  process.env.BILLING_SERVICE_TOKEN = TOKEN;
  delete process.env.BILLING_SERVICE_URL;
  delete process.env.BILLING_SERVICE_SIGNING_SECRET;

  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  // A port of its own: supertest's throwaway ones get reused while other
  // suites run alongside, and a request can land on the wrong server.
  await app.listen(0, '127.0.0.1');

  org = await createOnboardedOrg(app);
  client = planTestClient(app, org, TOKEN);
  await client.setPlan({
    limits: {
      invoices_per_month: 0,
      bills_per_month: 0,
      bank_accounts: 0,
      members: 0,
    },
  });
}, 300_000);

afterAll(async () => {
  await app?.close();
});

describe('Plan limits: enforcement off', () => {
  it('refuses no limit', async () => {
    const itemId = await client.newServiceItem();
    await client
      .asOwner('post', '/sale-invoices')
      .send(client.invoiceBody(await client.newCustomer(), itemId))
      .expect(201);
    await client
      .asOwner('post', '/bills')
      .send(client.billBody(await client.newVendor(), itemId))
      .expect(201);
    await client
      .asOwner('post', '/accounts')
      .send(client.accountBody('bank'))
      .expect(201);
    await client
      .asOwner('patch', '/invite')
      .send({ email: faker.internet.email(), roleId: 1 })
      .expect(200);
  });

  it('refuses no feature', async () => {
    await client
      .asOwner('post', '/currencies')
      .send({
        currencyName: 'US Dollar',
        currencyCode: 'XTS',
        currencySign: '$',
      })
      .expect(201);
    await client
      .asOwner('post', '/items')
      .send(await client.inventoryItemBody())
      .expect(201);
    await client.asOwner('post', '/branches/activate').expect(201);
    await client.asOwner('post', '/warehouses/activate').expect(201);

    const plaid = await client.asOwner('post', '/banking/plaid/link-token');
    expect(plaid.status).not.toBe(403);
  });
});
