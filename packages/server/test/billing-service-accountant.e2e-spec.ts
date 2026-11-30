import * as request from 'supertest';
import * as crypto from 'crypto';
import { Knex } from 'knex';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FakeBillingService } from './_utils/fake-billing-service';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import {
  installApp,
  launchApp,
  publishApp,
  PublishedApp,
} from './_utils/marketplace';
import {
  ACCOUNTANT_PERMISSIONS,
  REVIEW_PERMISSIONS,
  REPORT_ABILITIES,
} from './_utils/accountant-roles';

// Several suites build organisations at once on a shared machine.
jest.setTimeout(120_000);

const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;
const SECRET = `secret-${crypto.randomBytes(16).toString('hex')}`;

type Method = 'get' | 'put' | 'post' | 'patch' | 'delete';

let app: INestApplication;
let fake: FakeBillingService;
let org: OnboardedOrg;
let systemKnex: Knex;
let dispatched: jest.SpyInstance;
let checkout: jest.SpyInstance;

const base = () => `/billing-service/organizations/${org.organizationId}`;

const billing = (method: Method, path: string) =>
  request(app.getHttpServer())
    [method](`${base()}${path}`)
    .set('Authorization', `Bearer ${TOKEN}`);

const asOwner = (method: Method, path: string) =>
  request(app.getHttpServer())
    [method](path)
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId);

interface Member {
  id: number;
  email: string;
  password: string;
  authorization: string;
  userId: number;
  org: OnboardedOrg;
}

const as = (
  member: Pick<Member, 'authorization'>,
  method: Method,
  path: string,
) =>
  request(app.getHttpServer())
    [method](path)
    .set('Authorization', member.authorization)
    .set('organization-id', org.organizationId);

const inviteToken = async (email: string): Promise<string> => {
  const row = await systemKnex('user_invites').where({ email }).first();
  return row.token;
};

const createRole = async (permissions: unknown[]) => {
  const res = await billing('post', '/roles').send({
    role_name: `Role ${faker.string.alphanumeric(10)}`,
    role_description: 'A role made by the billing service',
    permissions,
  });
  expect(res.status).toBe(201);
  return res.body.id as number;
};

const signIn = async (email: string, password: string) => {
  const res = await request(app.getHttpServer())
    .post('/auth/signin')
    .send({ email, password });
  expect(res.status).toBeLessThan(300);
  return res.body;
};

/** Invites through the service token, then accepts as the person would. */
const addMember = async (roleId: number): Promise<Member> => {
  const email = faker.internet.email().toLowerCase();
  const password = faker.internet.password({ length: 16 });
  const invited = await billing('post', '/members').send({
    email,
    role_id: roleId,
  });
  expect(invited.status).toBe(201);

  await request(app.getHttpServer())
    .post(`/invite/accept/${await inviteToken(email)}`)
    .send({ first_name: 'Ada', last_name: 'Byron', password })
    .expect(201);

  const session = await signIn(email, password);
  return {
    id: invited.body.id,
    email,
    password,
    userId: session.user_id,
    authorization: `Bearer ${session.access_token}`,
    org,
  };
};

/**
 * Finds an event as the core dispatched it. Other suites share this Redis, so
 * their workers can take a job off the queue before ours does: delivery is
 * covered by billing-service.e2e-spec.ts, and this reads what was dispatched.
 */
const eventWhere = async (
  type: string,
  predicate: (data: any, organizationId: string) => boolean,
) => {
  const find = () =>
    dispatched.mock.calls.find(
      ([eventType, organizationId, data]) =>
        eventType === type && predicate(data, organizationId),
    );
  for (let tries = 0; tries < 100 && !find(); tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  expect(find()).toBeDefined();
  return find()[2] as any;
};

const memberById = async (id: number) => {
  const res = await billing('get', '/members').expect(200);
  return res.body.members.find((m) => m.id === id);
};

beforeAll(async () => {
  fake = new FakeBillingService(SECRET);
  process.env.BILLING_SERVICE_URL = await fake.start();
  process.env.BILLING_SERVICE_TOKEN = TOKEN;
  process.env.BILLING_SERVICE_SIGNING_SECRET = SECRET;
  process.env.MARKETPLACE_LAUNCH_SECRET = 'launch-secret-for-tests';

  const { AppModule } = await import('../src/modules/App/App.module');
  const { DispatchBillingEventService } = await import(
    '../src/modules/BillingService/commands/DispatchBillingEvent.service'
  );
  const { SystemKnexConnection } = await import(
    '../src/modules/System/SystemDB/SystemDB.constants'
  );
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();
  systemKnex = app.get(SystemKnexConnection, { strict: false });
  dispatched = jest.spyOn(
    app.get(DispatchBillingEventService, { strict: false }),
    'dispatch',
  );

  // Nothing here should reach the real payment provider.
  const { GetLemonSqueezyCheckoutService } = await import(
    '../src/modules/Subscription/queries/GetLemonSqueezyCheckout.service'
  );
  checkout = jest
    .spyOn(
      app.get(GetLemonSqueezyCheckoutService, { strict: false }),
      'getCheckout',
    )
    .mockResolvedValue({} as any);

  org = await createOnboardedOrg(app, {
    build: { name: 'Hargreaves Joinery Ltd' },
  });
  // Only an address on this list may publish the app the tests install.
}, 300_000);

afterAll(async () => {
  await app?.close();
  await fake?.stop();
});

describe('New routes are service-token only', () => {
  const routes: Array<[Method, string]> = [
    ['get', '/roles'],
    ['post', '/members'],
    ['delete', '/members/1'],
    ['put', '/members/1/deactivate'],
    ['put', '/members/1/activate'],
  ];

  it.each(routes)('%s %s refuses other callers', async (method, path) => {
    await request(app.getHttpServer())[method](`${base()}${path}`).expect(401);
    await request(app.getHttpServer())
      [method](`${base()}${path}`)
      .set('Authorization', 'Bearer wrong-token')
      .expect(401);
    await asOwner(method, `${base()}${path}`).expect(401);
  });

  it('refuses other callers on the organisation list', async () => {
    const path = '/billing-service/organizations';
    await request(app.getHttpServer()).get(path).expect(401);
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer wrong-token')
      .expect(401);
    await asOwner('get', path).expect(401);
  });

  it('answers 404 for an unknown organisation', async () => {
    await request(app.getHttpServer())
      .get('/billing-service/organizations/no-such-org/roles')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(404);
  });
});

describe('Roles', () => {
  it('lists the predefined roles and any it created, so a retry can find one', async () => {
    const name = `Retry ${faker.string.alphanumeric(10)}`;
    const created = await billing('post', '/roles').send({
      role_name: name,
      role_description: 'First attempt',
      permissions: REVIEW_PERMISSIONS,
    });
    expect(created.status).toBe(201);

    const res = await billing('get', '/roles').expect(200);
    const found = res.body.roles.filter((role) => role.name === name);

    expect(found).toHaveLength(1);
    expect(found[0].id).toBe(created.body.id);
    expect(found[0].predefined).toBe(false);
    expect(found[0].permissions).toEqual(
      expect.arrayContaining([
        { subject: 'Account', ability: 'View', value: true },
      ]),
    );
    expect(res.body.roles.map((role) => role.slug)).toEqual(
      expect.arrayContaining(['admin', 'staff']),
    );
  });

  it('accepts every documented ability and refuses a misspelt one', async () => {
    await createRole(ACCOUNTANT_PERMISSIONS);
    await createRole(REVIEW_PERMISSIONS);

    const res = await billing('post', '/roles').send({
      role_name: 'Misspelt',
      role_description: '',
      permissions: [{ subject: 'CreditNode', ability: 'View', value: true }],
    });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].type).toBe('INVALIDATE_PERMISSIONS');
  });

  it('offers a custom role to the invite screen', async () => {
    const roleId = await createRole(REVIEW_PERMISSIONS);
    const roles = await asOwner('get', '/roles').expect(200);

    expect(roles.body.map((role) => role.id)).toContain(roleId);

    const email = faker.internet.email().toLowerCase();
    await asOwner('patch', '/invite')
      .send({ email, role_id: roleId })
      .expect(200);

    const members = await billing('get', '/members').expect(200);
    const invited = members.body.members.find((m) => m.email === email);
    expect(invited.role.id).toBe(roleId);
  });
});

describe('Inviting a member', () => {
  it('invites by email with the chosen role and counts nobody until they accept', async () => {
    const roleId = await createRole(REVIEW_PERMISSIONS);
    const before = await billing('get', '/usage').expect(200);
    const email = faker.internet.email().toLowerCase();

    const res = await billing('post', '/members').send({
      email,
      role_id: roleId,
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email, role_id: roleId });
    expect(res.body.system_user_id).toEqual(expect.any(Number));
    expect(res.body.invited_at).toBeDefined();

    const member = await memberById(res.body.id);
    expect(member.role.id).toBe(roleId);
    expect(member.invite_accepted_at).toBeNull();

    const after = await billing('get', '/usage').expect(200);
    expect(after.body.counters.members).toBe(before.body.counters.members);
  });

  it('refuses an unknown role', async () => {
    const res = await billing('post', '/members').send({
      email: faker.internet.email().toLowerCase(),
      role_id: 999999,
    });
    expect(res.status).toBe(404);
  });

  it('refuses a malformed email', async () => {
    const roleId = await createRole(REVIEW_PERMISSIONS);
    await billing('post', '/members')
      .send({ email: 'not-an-email', role_id: roleId })
      .expect(400);
  });

  it('refuses the same email twice, leaving one member', async () => {
    const roleId = await createRole(REVIEW_PERMISSIONS);
    const email = faker.internet.email().toLowerCase();
    await billing('post', '/members')
      .send({ email, role_id: roleId })
      .expect(201);

    const again = await billing('post', '/members').send({
      email,
      role_id: roleId,
    });
    expect(again.status).toBe(400);
    expect(again.body.errors[0].type).toBe('EMAIL_EXISTS');

    const members = await billing('get', '/members').expect(200);
    expect(members.body.members.filter((m) => m.email === email)).toHaveLength(
      1,
    );
  });

  it('invites someone who already has an account elsewhere, keeping it', async () => {
    const other = await createOnboardedOrg(app);
    const roleId = await createRole(REVIEW_PERMISSIONS);

    const res = await billing('post', '/members').send({
      email: other.email,
      role_id: roleId,
    });
    expect(res.status).toBe(201);
    expect(res.body.system_user_id).toBe(other.userId);

    const session = await signIn(other.email, other.password);
    expect(session.organization_id).toBe(other.organizationId);
  }, 300_000);
});

describe('Removing and deactivating a member', () => {
  it('removes a pending invite, whose link then stops working', async () => {
    const roleId = await createRole(REVIEW_PERMISSIONS);
    const email = faker.internet.email().toLowerCase();
    const invited = await billing('post', '/members')
      .send({ email, role_id: roleId })
      .expect(201);
    const token = await inviteToken(email);

    await billing('delete', `/members/${invited.body.id}`).expect(200);

    expect(await memberById(invited.body.id)).toBeUndefined();
    const accept = await request(app.getHttpServer())
      .post(`/invite/accept/${token}`)
      .send({ first_name: 'A', last_name: 'B', password: 'long-enough-1' });
    expect(accept.status).toBeGreaterThanOrEqual(400);
  });

  it('removes a member who joined: they lose access and member.left goes out', async () => {
    const member = await addMember(await createRole(REVIEW_PERMISSIONS));
    await as(member, 'get', '/accounts').expect(200);

    await billing('delete', `/members/${member.id}`).expect(200);

    await as(member, 'get', '/accounts').expect(401);
    const event = await eventWhere(
      'member.left',
      (data) => data.member_id === member.id,
    );
    expect(event).toMatchObject({
      user_id: member.userId,
      reason: 'deleted',
    });
  });

  it('deactivates and reactivates a member', async () => {
    const member = await addMember(await createRole(REVIEW_PERMISSIONS));

    await billing('put', `/members/${member.id}/deactivate`).expect(200);
    expect((await memberById(member.id)).active).toBe(false);
    await as(member, 'get', '/accounts').expect(401);
    await request(app.getHttpServer())
      .post('/auth/signin')
      .send({ email: member.email, password: member.password })
      .expect(401);

    await billing('put', `/members/${member.id}/activate`).expect(200);
    expect((await memberById(member.id)).active).toBe(true);
    await signIn(member.email, member.password);
  });

  it('refuses to remove or deactivate the owner', async () => {
    const members = await billing('get', '/members').expect(200);
    const owner = members.body.members.find(
      (m) => m.system_user_id === org.userId,
    );
    const removed = await billing('delete', `/members/${owner.id}`);
    expect(removed.status).toBe(400);
    expect(removed.body.errors[0].type).toBe('CANNOT_REMOVE_OWNER');

    const deactivated = await billing('put', `/members/${owner.id}/deactivate`);
    expect(deactivated.status).toBe(400);
    expect(deactivated.body.errors[0].type).toBe('CANNOT_REMOVE_OWNER');
  });

  it('answers 404 for an unknown member', async () => {
    await billing('delete', '/members/999999').expect(404);
    await billing('put', '/members/999999/deactivate').expect(404);
    await billing('put', '/members/999999/activate').expect(404);
  });
});

describe('Organisation names', () => {
  it('gives the name on company-profile, even with no register record', async () => {
    const res = await billing('get', '/company-profile').expect(200);
    expect(res.body).toMatchObject({
      organization_name: 'Hargreaves Joinery Ltd',
      found: false,
    });
  });

  it('lists organisations a page at a time', async () => {
    const first = await request(app.getHttpServer())
      .get('/billing-service/organizations?page=1&page_size=1')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(200);
    expect(first.body.organizations).toHaveLength(1);
    expect(first.body.pagination).toMatchObject({ page: 1, page_size: 1 });

    const total = first.body.pagination.total;
    const last = await request(app.getHttpServer())
      .get(`/billing-service/organizations?page=${total}&page_size=1`)
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(200);
    expect(last.body.organizations).toHaveLength(1);

    const mine = await request(app.getHttpServer())
      .get(`/billing-service/organizations?page=${total}&page_size=1`)
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(200);
    expect(mine.body.organizations[0]).toEqual(
      expect.objectContaining({
        organization_id: expect.any(String),
        tenant_id: expect.any(Number),
      }),
    );
  });

  it('finds this organisation with its name and owner on the last page', async () => {
    const list = (page: number) =>
      request(app.getHttpServer())
        .get(`/billing-service/organizations?page=${page}&page_size=200`)
        .set('Authorization', `Bearer ${TOKEN}`)
        .expect(200);
    const first = await list(1);
    const res = await list(Math.ceil(first.body.pagination.total / 200));
    const mine = res.body.organizations.find(
      (o) => o.organization_id === org.organizationId,
    );
    expect(mine).toMatchObject({
      tenant_id: org.tenantId,
      name: 'Hargreaves Joinery Ltd',
      owner_user_id: org.userId,
    });
    expect(mine.created_at).toBeDefined();
  });

  it('refuses a page size that is too big', async () => {
    await request(app.getHttpServer())
      .get('/billing-service/organizations?page_size=100000')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(400);
  });
});

describe('User ids', () => {
  it('uses the one account id on the owner, members and events', async () => {
    const created = await eventWhere(
      'organization.created',
      (_data, organizationId) => organizationId === org.organizationId,
    );
    expect(created.owner.user_id).toBe(org.userId);

    const member = await addMember(await createRole(REVIEW_PERMISSIONS));
    const joined = await eventWhere(
      'member.joined',
      (data) => data.member_id === member.id,
    );
    expect(joined.user_id).toBe(member.userId);
    expect((await memberById(member.id)).system_user_id).toBe(member.userId);
    expect(member.id).not.toBe(member.userId);
  });
});

describe('The accountant roles', () => {
  const LOCK = {
    module: 'all',
    lock_to_date: '2020-01-31',
    reason: 'Year end',
  };
  let full: Member;
  let review: Member;
  let published: PublishedApp;
  let installationId: number;
  let cashAccountId: number;
  let equityAccountId: number;

  beforeAll(async () => {
    full = await addMember(await createRole(ACCOUNTANT_PERMISSIONS));
    review = await addMember(await createRole(REVIEW_PERMISSIONS));

    published = await publishApp(app);
    const installed = await installApp(app, org, published.slug);
    expect(installed.status).toBeLessThan(300);
    installationId = installed.body.installation.id;

    const accounts = await asOwner('get', '/accounts').expect(200);
    const list = accounts.body.accounts ?? accounts.body;
    cashAccountId = list.find((a) => a.account_type === 'cash').id;
    equityAccountId = list.find((a) => a.account_type === 'equity').id;
  }, 120_000);

  describe('Routes that spend or change the organisation', () => {
    const routes: [string, Record<string, unknown>][] = [
      ['/billing/launch', {}],
      ['/subscription/lemon/checkout_url', { variant_id: 1 }],
      ['/organization/company-profile/verify', { company_number: '13766118' }],
    ];

    let admin: Member;

    beforeAll(async () => {
      const roles = await billing('get', '/roles').expect(200);
      const role = roles.body.roles.find((r) => r.slug === 'admin');
      admin = await addMember(role.id);
    }, 60_000);

    it.each(routes)(
      'refuses a review-only member on %s',
      async (path, body) => {
        await as(review, 'post', path).send(body).expect(403);
      },
    );

    it.each(routes)(
      'lets the owner past the role check on %s',
      async (path, body) => {
        const res = await asOwner('post', path).send(body);
        expect(res.status).not.toBe(403);
      },
    );

    it.each(routes)(
      'lets an admin past the role check on %s',
      async (path, body) => {
        const res = await as(admin, 'post', path).send(body);
        expect(res.status).not.toBe(403);
      },
    );

    it('keeps checkout open during setup, before there is a database to hold roles', async () => {
      const newcomer = await createOnboardedOrg(app, { skipBuild: true });
      const callsBefore = checkout.mock.calls.length;
      const res = await request(app.getHttpServer())
        .post('/subscription/lemon/checkout_url')
        .set('Authorization', newcomer.authorization)
        .set('organization-id', newcomer.organizationId)
        .send({ variant_id: 1 });

      expect(res.status).toBe(200);
      expect(checkout).toHaveBeenCalledTimes(callsBefore + 1);
    });
  });

  const journal = () => ({
    date: '2026-06-01',
    journal_number: `J-${faker.string.alphanumeric(8)}`,
    entries: [
      { index: 1, credit: 100, debit: 0, account_id: equityAccountId },
      { index: 2, credit: 0, debit: 100, account_id: cashAccountId },
    ],
  });

  const cashTransaction = () => ({
    date: '2026-06-01',
    transaction_type: 'owner_contribution',
    amount: 50,
    cashflow_account_id: cashAccountId,
    credit_account_id: equityAccountId,
    publish: true,
    transaction_number: `C-${faker.string.alphanumeric(8)}`,
    description: 'Owner paid in',
  });

  describe('Accountant', () => {
    it('creates, edits and deletes a manual journal', async () => {
      const made = await as(full, 'post', '/manual-journals').send(journal());
      expect(made.status).toBeLessThan(300);
      const { id } = made.body;

      await as(full, 'put', `/manual-journals/${id}`)
        .send({ ...journal(), memo: 'Corrected' })
        .expect(200);
      await as(full, 'delete', `/manual-journals/${id}`).expect(200);
    });

    it('records and deletes a cash transaction', async () => {
      const made = await as(full, 'post', '/banking/transactions').send(
        cashTransaction(),
      );
      expect(made.status).toBeLessThan(300);
      await as(full, 'delete', `/banking/transactions/${made.body.id}`).expect(
        200,
      );
    });

    it('locks and unlocks a period', async () => {
      await as(full, 'put', '/transactions-locking/lock')
        .send(LOCK)
        .expect(200);
      await as(full, 'put', '/transactions-locking/cancel-lock')
        .send({ module: 'all', reason: 'Reopened' })
        .expect(200);
    });

    it('opens an installed app', async () => {
      const res = await launchApp(
        app,
        { ...org, authorization: full.authorization },
        installationId,
      );
      expect(res.status).toBe(200);
      expect(res.body.url).toContain('sig=');
    });

    it('cannot change who has access or add to the sales ledger', async () => {
      await as(full, 'patch', '/invite')
        .send({ email: faker.internet.email(), role_id: 1 })
        .expect(403);
      await as(full, 'post', '/sale-invoices').send({}).expect(403);
      await as(full, 'put', '/settings').send({ options: [] }).expect(403);
    });
  });

  describe('Accountant (review only)', () => {
    const READS = [
      '/accounts',
      '/manual-journals',
      '/banking/transactions?account_id=1',
      '/items',
      '/inventory-adjustments',
      '/customers',
      '/vendors',
      '/sale-estimates',
      '/sale-invoices',
      '/sale-receipts',
      '/credit-notes',
      '/payments-received',
      '/bills',
      '/vendor-credits',
      '/bill-payments',
      '/expenses',
      '/tax-rates',
      '/transactions-locking',
    ];

    it.each(READS)('reads %s', async (path) => {
      await as(review, 'get', path).expect(200);
    });

    const REPORTS = [
      '/reports/balance-sheet',
      '/reports/trial-balance-sheet',
      '/reports/profit-loss-sheet',
      '/reports/journal',
      '/reports/general-ledger',
      '/reports/cashflow-statement',
      '/reports/receivable-aging-summary',
      '/reports/payable-aging-summary',
      '/reports/purchases-by-items?none_transactions=false&only_active=false',
      '/reports/sales-by-items',
      '/reports/transactions-by-customers',
      '/reports/transactions-by-vendors',
      '/reports/customer-balance-summary',
      '/reports/vendor-balance-summary',
      '/reports/inventory-valuation',
      '/reports/inventory-item-details',
      '/reports/sales-tax-liability-summary?basis=accrual',
      '/reports/vat-return?from_date=2026-01-01&to_date=2026-03-31',
    ];

    it.each(REPORTS)('reads %s', async (path) => {
      const res = await as(review, 'get', path).set(
        'Accept',
        'application/json',
      );
      expect(res.status).toBe(200);
    });

    it('covers every report ability', () => {
      expect(REPORT_ABILITIES).toHaveLength(18);
    });

    const WRITES: Array<[Method, string]> = [
      ['post', '/manual-journals'],
      ['put', '/manual-journals/1'],
      ['delete', '/manual-journals/1'],
      ['put', '/transactions-locking/lock'],
      ['put', '/transactions-locking/cancel-lock'],
      ['put', '/transactions-locking/unlock-partial'],
      ['put', '/transactions-locking/cancel-unlock-partial'],
      ['post', '/banking/transactions'],
      ['delete', '/banking/transactions/1'],
      ['post', '/banking/categorize'],
      ['delete', '/banking/categorize/1'],
      ['delete', '/banking/categorize/bulk'],
      ['post', '/banking/matching/match'],
      ['patch', '/banking/matching/unmatch/1'],
      ['post', '/banking/rules'],
      ['put', '/banking/rules/1'],
      ['delete', '/banking/rules/1'],
      ['post', '/banking/accounts/1/disconnect'],
      ['post', '/banking/accounts/1/refresh'],
      ['post', '/banking/accounts/1/pause'],
      ['post', '/banking/accounts/1/resume'],
      ['put', '/banking/exclude/1'],
      ['delete', '/banking/exclude/1'],
      ['put', '/banking/exclude/bulk'],
      ['delete', '/banking/exclude/bulk'],
      ['post', '/banking/plaid/link-token'],
      ['post', '/banking/plaid/exchange-token'],
      ['post', '/sale-receipts'],
      ['put', '/sale-receipts/1'],
      ['delete', '/sale-receipts/1'],
      ['post', '/sale-receipts/1/close'],
      ['post', '/sale-receipts/1/mail'],
      ['post', '/sale-receipts/bulk-delete'],
      ['post', '/sale-invoices/1/mail'],
      ['post', '/payments-received/1/mail'],
      ['post', '/item-categories'],
      ['put', '/item-categories/1'],
      ['delete', '/item-categories/1'],
      ['post', '/item-categories/bulk-delete'],
      ['patch', '/contacts/1/activate'],
      ['patch', '/contacts/1/inactivate'],
      ['post', '/landed-cost/bills/1/allocate'],
      ['delete', '/landed-cost/1'],
      ['post', '/branches'],
      ['put', '/branches/1'],
      ['delete', '/branches/1'],
      ['post', '/branches/activate'],
      ['put', '/branches/1/mark-as-primary'],
      ['post', '/warehouses'],
      ['put', '/warehouses/1'],
      ['delete', '/warehouses/1'],
      ['post', '/warehouses/activate'],
      ['put', '/warehouses/1/mark-primary'],
      ['post', '/currencies'],
      ['put', '/currencies/1'],
      ['delete', '/currencies/USD'],
      ['post', '/import/file'],
      ['post', '/import/1/mapping'],
      ['post', '/import/1/import'],
      ['put', '/organization'],
      ['post', '/payment-services/1'],
      ['delete', '/payment-services/1'],
      ['post', '/stripe/connect'],
      ['post', '/stripe/refresh'],
      ['post', '/subscription/cancel'],
      ['post', '/subscription/resume'],
      ['post', '/subscription/change'],
      ['put', '/users/1'],
      ['delete', '/users/1'],
      ['put', '/users/1/activate'],
      ['put', '/users/1/inactivate'],
      ['patch', '/invite'],
      ['post', '/invite/bulk'],
      ['post', '/invite/users/1/resend'],
      ['post', '/roles'],
      ['post', '/marketplace/apps/any-app/install'],
      ['delete', '/marketplace/installations/1'],
      ['post', '/marketplace/installations/1/deliver-key'],
      ['post', '/marketplace/installations/1/launch'],
    ];

    it.each(WRITES)('is refused %s %s', async (method, path) => {
      const res = await as(review, method, path).send({});
      expect(res.status).toBe(403);
    });

    it('cannot open an installed app', async () => {
      const res = await launchApp(
        app,
        { ...org, authorization: review.authorization },
        installationId,
      );
      expect(res.status).toBe(403);
    });
  });
});
