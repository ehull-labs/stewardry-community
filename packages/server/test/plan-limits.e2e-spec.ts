import * as request from 'supertest';
import * as crypto from 'crypto';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Knex, knex as createKnex } from 'knex';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { tenantDatabaseName } from '../src/modules/TenantDBManager/tenant-database-name';
import tenantDatabase from '../src/common/config/tenant-database';
import {
  expectFeatureRefusal,
  expectLimitRefusal,
  planTestClient,
} from './_utils/plan';

const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;

// The first request to a fresh organisation is slow while other suites run.
jest.setTimeout(60_000);

let app: INestApplication;
let org: OnboardedOrg;
let client: ReturnType<typeof planTestClient>;
let tenantDb: Knex;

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
  // A port of its own: supertest's throwaway ones get reused while other
  // suites run alongside, and a request can land on the wrong server.
  await app.listen(0, '127.0.0.1');

  org = await createOnboardedOrg(app);
  client = planTestClient(app, org, TOKEN);
  tenantDb = createKnex({
    client: 'mysql',
    connection: {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: tenantDatabaseName(
        tenantDatabase().dbNamePrefix,
        org.organizationId,
      ),
    },
  });
}, 300_000);

afterAll(async () => {
  await tenantDb?.destroy();
  await app?.close();
});

/** Moves everything created so far into last month. */
const ageRows = (table: string) =>
  tenantDb(table).update({
    CREATED_AT: tenantDb.raw('DATE_SUB(CREATED_AT, INTERVAL 1 MONTH)'),
  });

const inviteAndToken = async (roleId: number) => {
  const email = faker.internet.email().toLowerCase();
  await client.asOwner('patch', '/invite').send({ email, roleId }).expect(200);

  const { UserInvite } = await import(
    '../src/modules/UsersModule/models/InviteUser.model'
  );
  const row = await app
    .get<typeof UserInvite>(UserInvite.name, { strict: false })
    .query()
    .findOne({ email });
  return { email, token: row.token };
};

const accept = (token: string) =>
  request(app.getHttpServer())
    .post(`/invite/accept/${token}`)
    .send({ firstName: 'New', lastName: 'Member', password: 'p4ssw0rd-long' });

const memberByEmail = async (email: string) => {
  const res = await client.billing('get', '/members').expect(200);
  return res.body.members.find((member) => member.email === email);
};

describe('Plan limits: no plan record', () => {
  // Without a plan record the organisation is held to PLAN_DEFAULT_LIMITS,
  // strict when unset, and has no paid features (7ea69046b, 0a211dfc7).
  it('holds the organisation to the default limits and no paid features', async () => {
    await client.newServiceItem();
    expectLimitRefusal(
      await client
        .asOwner('post', '/accounts')
        .send(client.accountBody('bank')),
      { limit: 'bank_accounts', max: 0, used: 0 },
    );
    expectFeatureRefusal(
      await client
        .asOwner('post', '/items')
        .send(await client.inventoryItemBody()),
      'inventory',
    );
  });
});

describe('Plan limits: invoices', () => {
  it('refuses the 21st this month, keeps the rest usable, and resets next month', async () => {
    const customerId = await client.newCustomer();
    const itemId = await client.newServiceItem();
    await client.setPlan({ limits: { invoices_per_month: 20 } });

    const bodies = [];
    for (let i = 0; i < 20; i++) {
      const body = client.invoiceBody(customerId, itemId);
      const created = await client
        .asOwner('post', '/sale-invoices')
        .send(body)
        .expect(201);
      bodies.push({ id: created.body.id, body });
    }
    const refused = await client
      .asOwner('post', '/sale-invoices')
      .send(client.invoiceBody(customerId, itemId));
    expectLimitRefusal(refused, {
      limit: 'invoices_per_month',
      max: 20,
      used: 20,
    });

    // Over the limit, what already exists stays readable and editable.
    await client.setPlan({ limits: { invoices_per_month: 1 } });
    const { id, body } = bodies[0];
    await client.asOwner('get', `/sale-invoices/${id}`).expect(200);
    await client.asOwner('get', '/sale-invoices').expect(200);
    await client
      .asOwner('put', `/sale-invoices/${id}`)
      .send({ ...body, referenceNo: 'EDITED' })
      .expect(200);

    await ageRows('SALES_INVOICES');
    await client
      .asOwner('post', '/sale-invoices')
      .send(client.invoiceBody(customerId, itemId))
      .expect(201);
    expect((await client.usage()).invoices_per_month).toBe(1);
  }, 120_000);
});

describe('Plan limits: bills', () => {
  it('refuses past the limit and resets next month', async () => {
    const vendorId = await client.newVendor();
    const itemId = await client.newServiceItem();
    await client.setPlan({ limits: { bills_per_month: 2 } });

    const first = client.billBody(vendorId, itemId);
    const created = await client
      .asOwner('post', '/bills')
      .send(first)
      .expect(201);
    await client
      .asOwner('post', '/bills')
      .send(client.billBody(vendorId, itemId))
      .expect(201);
    const refused = await client
      .asOwner('post', '/bills')
      .send(client.billBody(vendorId, itemId));
    expectLimitRefusal(refused, { limit: 'bills_per_month', max: 2, used: 2 });

    await client
      .asOwner('put', `/bills/${created.body.id}`)
      .send({ ...first, referenceNo: 'EDITED' })
      .expect(200);

    await ageRows('BILLS');
    await client
      .asOwner('post', '/bills')
      .send(client.billBody(vendorId, itemId))
      .expect(201);
  });
});

describe('Plan limits: bank accounts', () => {
  it('refuses past the limit, for bank and cash accounts only', async () => {
    // The bank and cash accounts every organisation is seeded with are not
    // the customer's doing, so they don't count.
    expect((await client.usage()).bank_accounts).toBe(0);
    await client.setPlan({ limits: { bank_accounts: 2 } });

    const created = await client
      .asOwner('post', '/accounts')
      .send(client.accountBody('bank'))
      .expect(201);
    await client
      .asOwner('post', '/accounts')
      .send(client.accountBody('bank'))
      .expect(201);

    for (const type of ['bank', 'cash']) {
      const refused = await client
        .asOwner('post', '/accounts')
        .send(client.accountBody(type));
      expectLimitRefusal(refused, {
        limit: 'bank_accounts',
        max: 2,
        used: 2,
      });
    }
    await client
      .asOwner('post', '/accounts')
      .send(client.accountBody('expense'))
      .expect(201);

    await client
      .asOwner('put', `/accounts/${created.body.id}`)
      .send(client.accountBody('bank', { name: faker.string.uuid() }))
      .expect(200);
  });
});

describe('Plan limits: members', () => {
  let uncountedRoleId: number;
  const countedRoleId = 1;

  beforeAll(async () => {
    const role = await client
      .billing('post', '/roles')
      .send({
        role_name: `Uncounted ${faker.string.alphanumeric(8)}`,
        role_description: 'Does not count',
        permissions: [{ subject: 'Item', ability: 'View', value: true }],
      })
      .expect(201);
    uncountedRoleId = role.body.id;
  });

  const plan = (members: number) =>
    client.setPlan({
      limits: { members },
      uncountedRoles: [uncountedRoleId],
    });

  it('lets in a role that does not count, and refuses a second counting member', async () => {
    await plan(1);
    const { token } = await inviteAndToken(uncountedRoleId);
    await accept(token).expect(201);
    expect((await client.usage()).members).toBe(1);

    const refused = await client
      .asOwner('patch', '/invite')
      .send({ email: faker.internet.email(), roleId: countedRoleId });
    expectLimitRefusal(refused, { limit: 'members', max: 1, used: 1 });
  });

  it('holds a place for a pending invite, across single and bulk invites', async () => {
    await plan(2);
    const { token, email } = await inviteAndToken(countedRoleId);

    const refused = await client
      .asOwner('patch', '/invite')
      .send({ email: faker.internet.email(), roleId: countedRoleId });
    expectLimitRefusal(refused, { limit: 'members', max: 2, used: 2 });

    const bulkEmail = faker.internet.email().toLowerCase();
    const bulk = await client
      .asOwner('post', '/invite/bulk')
      .send({ invites: [{ email: bulkEmail, roleId: countedRoleId }] });
    expect(bulk.body.failed_invites).toHaveLength(1);
    expect(bulk.body.failed_invites[0]).toMatchObject({
      code: 'PLAN_LIMIT_REACHED',
      payload: { limit: 'members', max: 2 },
    });
    expect(await memberByEmail(bulkEmail)).toBeUndefined();

    // The limit fell after the invite went out: the place has gone.
    await plan(1);
    expectLimitRefusal(await accept(token), {
      limit: 'members',
      max: 1,
      used: 1,
    });

    await plan(2);
    await accept(token).expect(201);
    expect((await client.usage()).members).toBe(2);
    expect((await memberByEmail(email)).invite_accepted_at).toBeTruthy();
  });

  it('refuses reactivating a counting member past the limit', async () => {
    await plan(3);
    const { token, email } = await inviteAndToken(countedRoleId);
    await accept(token).expect(201);
    const member = await memberByEmail(email);

    await client.asOwner('put', `/users/${member.id}/inactivate`).expect(200);
    await plan(2);
    expectLimitRefusal(
      await client.asOwner('put', `/users/${member.id}/activate`),
      { limit: 'members', max: 2, used: 2 },
    );
  });

  it('refuses moving a member from an uncounted role to a counted one past the limit', async () => {
    await plan(2);
    const { token, email } = await inviteAndToken(uncountedRoleId);
    await accept(token).expect(201);
    const member = await memberByEmail(email);

    const refused = await client.asOwner('put', `/users/${member.id}`).send({
      firstName: 'New',
      lastName: 'Member',
      email,
      roleId: countedRoleId,
    });
    expectLimitRefusal(refused, { limit: 'members', max: 2, used: 2 });

    // Over the limit, editing a member without moving them is fine.
    await plan(1);
    await client
      .asOwner('put', `/users/${member.id}`)
      .send({
        firstName: 'Renamed',
        lastName: 'Member',
        email,
        roleId: uncountedRoleId,
      })
      .expect(200);
  });
});

describe('Feature fences', () => {
  beforeAll(() => client.setPlan({}));

  it('refuses multi-currency wherever another currency comes in', async () => {
    expectFeatureRefusal(
      await client.asOwner('post', '/currencies').send({
        currencyName: 'US Dollar',
        currencyCode: 'USD',
        currencySign: '$',
      }),
      'multi_currency',
    );
    expectFeatureRefusal(
      await client
        .asOwner('post', '/customers')
        .send(client.contactBody('USD')),
      'multi_currency',
    );
    expectFeatureRefusal(
      await client.asOwner('post', '/vendors').send(client.contactBody('USD')),
      'multi_currency',
    );
    expectFeatureRefusal(
      await client
        .asOwner('post', '/accounts')
        .send(client.accountBody('bank', { currencyCode: 'USD' })),
      'multi_currency',
    );
    // The base currency is no multi-currency at all.
    await client
      .asOwner('post', '/customers')
      .send(client.contactBody('GBP'))
      .expect(201);
  });

  it('refuses inventory items, turning an item into one, and adjustments', async () => {
    expectFeatureRefusal(
      await client
        .asOwner('post', '/items')
        .send(await client.inventoryItemBody()),
      'inventory',
    );

    const itemId = await client.newServiceItem();
    expectFeatureRefusal(
      await client
        .asOwner('put', `/items/${itemId}`)
        .send(await client.inventoryItemBody()),
      'inventory',
    );

    // Created while nothing was fenced, and adjusted now.
    await client.setPlan({ features: ['inventory'] });
    const stocked = await client
      .asOwner('post', '/items')
      .send(await client.inventoryItemBody())
      .expect(201);
    await client.setPlan({});
    expectFeatureRefusal(
      await client.asOwner('post', '/inventory-adjustments/quick').send({
        date: '2026-01-01',
        type: 'increment',
        adjustmentAccountId: await client.accountOfType('other-expense'),
        reason: 'Stock count',
        referenceNo: faker.string.alphanumeric(10),
        itemId: stocked.body.id,
        quantity: 1,
        cost: 10,
        publish: true,
      }),
      'inventory',
    );
    // Still readable and editable once the feature has gone.
    await client.asOwner('get', `/items/${stocked.body.id}`).expect(200);
  });

  it('refuses branches, activated or created', async () => {
    expectFeatureRefusal(
      await client.asOwner('post', '/branches/activate'),
      'branches',
    );
    expectFeatureRefusal(
      await client
        .asOwner('post', '/branches')
        .send({ name: 'Second', code: faker.string.alphanumeric(6) }),
      'branches',
    );
  });

  it('refuses warehouses, activated or created', async () => {
    expectFeatureRefusal(
      await client.asOwner('post', '/warehouses/activate'),
      'warehouses',
    );
    expectFeatureRefusal(
      await client
        .asOwner('post', '/warehouses')
        .send({ name: 'Second', code: faker.string.alphanumeric(6) }),
      'warehouses',
    );
  });

  it('refuses connecting a live bank feed', async () => {
    expectFeatureRefusal(
      await client.asOwner('post', '/banking/plaid/link-token'),
      'bank_feeds',
    );
    expectFeatureRefusal(
      await client
        .asOwner('post', '/banking/plaid/exchange-token')
        .send({ publicToken: 'x', institutionId: 'y' }),
      'bank_feeds',
    );
  });

  it('lets each feature through once the record includes it', async () => {
    await client.setPlan({
      features: ['multi_currency', 'branches', 'warehouses', 'inventory'],
    });
    await client
      .asOwner('post', '/currencies')
      .send({
        currencyName: 'US Dollar',
        currencyCode: 'XTS',
        currencySign: '$',
      })
      .expect(201);
    await client
      .asOwner('post', '/customers')
      .send(client.contactBody('XTS'))
      .expect(201);
    await client.asOwner('post', '/branches/activate').expect(201);
    await client.asOwner('post', '/warehouses/activate').expect(201);
    await client
      .asOwner('post', '/items')
      .send(await client.inventoryItemBody())
      .expect(201);
  });
});
