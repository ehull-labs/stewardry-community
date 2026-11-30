import request = require('supertest');
import * as crypto from 'crypto';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FakeBillingService } from './_utils/fake-billing-service';
import {
  createOnboardedOrg,
  OnboardedOrg,
  waitForOrganizationBuild,
} from './_utils/org';

const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;
const SECRET = `secret-${crypto.randomBytes(16).toString('hex')}`;

let app: INestApplication;
let fake: FakeBillingService;
let org: OnboardedOrg;

const billing = (method: 'get' | 'put' | 'post', path: string) =>
  request(app.getHttpServer())
    [method](`/billing-service/organizations/${org.organizationId}${path}`)
    .set('Authorization', `Bearer ${TOKEN}`);

const asOwner = (
  method: 'get' | 'put' | 'post' | 'patch' | 'delete',
  path: string,
) =>
  request(app.getHttpServer())
    [method](path)
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId);

beforeAll(async () => {
  fake = new FakeBillingService(SECRET);
  process.env.BILLING_SERVICE_URL = await fake.start();
  process.env.BILLING_SERVICE_TOKEN = TOKEN;
  process.env.BILLING_SERVICE_SIGNING_SECRET = SECRET;

  // Imported only now: config is read when the module is created.
  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();

  org = await createOnboardedOrg(app, {
    signup: { referralCode: 'friend-42' },
  });
}, 300_000);

afterAll(async () => {
  await app?.close();
  await fake?.stop();
});

describe('Billing service: the service token', () => {
  it('refuses a missing or wrong token with 401', async () => {
    await request(app.getHttpServer())
      .get(`/billing-service/organizations/${org.organizationId}/plan`)
      .expect(401);
    await request(app.getHttpServer())
      .get(`/billing-service/organizations/${org.organizationId}/plan`)
      .set('Authorization', `Bearer ${TOKEN}x`)
      .expect(401);
    // A user's own session is not the service token either.
    await request(app.getHttpServer())
      .get(`/billing-service/organizations/${org.organizationId}/plan`)
      .set('Authorization', org.authorization)
      .expect(401);
  });

  it('is refused on every route outside the billing-service set', async () => {
    for (const path of [
      '/sale-invoices',
      '/roles',
      '/users',
      '/organization/current',
    ]) {
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${TOKEN}`)
        .set('organization-id', org.organizationId)
        .expect(401);
    }
  });

  it('answers 404 for an organisation that does not exist', async () => {
    await request(app.getHttpServer())
      .get('/billing-service/organizations/no-such-org/plan')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(404);
  });
});

describe('Billing service: the plan record', () => {
  it('sets and reads back an organisation plan record', async () => {
    await billing('put', '/plan')
      .send({
        plan_code: 'tier-b',
        features: ['desktop', 'branches'],
        limits: { invoices_per_month: 20, members: 3 },
        uncounted_roles: [1, 'accountant'],
      })
      .expect(200);

    const res = await billing('get', '/plan').expect(200);
    expect(res.body).toMatchObject({
      plan_code: 'tier-b',
      features: ['desktop', 'branches'],
      limits: { invoices_per_month: 20, members: 3 },
      uncounted_roles: [1, 'accountant'],
    });
  });

  it('replaces the record whole on the next write', async () => {
    await billing('put', '/plan')
      .send({ plan_code: 'tier-a', features: [], limits: {} })
      .expect(200);
    const res = await billing('get', '/plan').expect(200);
    expect(res.body).toMatchObject({
      plan_code: 'tier-a',
      features: [],
      limits: {},
      uncounted_roles: [],
    });
  });

  it('rejects a malformed record', async () => {
    await billing('put', '/plan')
      .send({ plan_code: 'x', features: 'desktop', limits: { members: -1 } })
      .expect(400);
    await billing('put', '/plan')
      .send({ plan_code: 'x', features: [], limits: { members: 'three' } })
      .expect(400);
  });

  it('answers 404 for an organisation without a record', async () => {
    const other = await createOnboardedOrg(app, { skipBuild: true });
    await request(app.getHttpServer())
      .get(`/billing-service/organizations/${other.organizationId}/plan`)
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(404);
  });
});

describe('Billing service: reading the organisation', () => {
  it('reads the usage counters', async () => {
    const res = await billing('get', '/usage').expect(200);
    expect(res.body.counters).toEqual({
      members: 1,
      invoices_per_month: 0,
      bills_per_month: 0,
      bank_accounts: expect.any(Number),
    });
    expect(res.body.period_start).toBeTruthy();
    expect(res.body.period_end).toBeTruthy();
  });

  it('lists the members with their roles', async () => {
    const res = await billing('get', '/members').expect(200);
    expect(res.body.members).toHaveLength(1);
    expect(res.body.members[0]).toMatchObject({
      email: org.email,
      active: true,
      role: { id: expect.any(Number) },
    });
  });

  it('reads the company profile dates, saying when there are none', async () => {
    const res = await billing('get', '/company-profile').expect(200);
    expect(res.body).toEqual({
      organization_name: expect.any(String),
      found: false,
    });
  });
});

describe('Billing service: roles and members', () => {
  let roleId: number;
  let memberId: number;

  it('creates a role through the existing role service', async () => {
    const res = await billing('post', '/roles')
      .send({
        role_name: `Reviewer ${faker.string.alphanumeric(6)}`,
        role_description: 'Reads, never writes.',
        permissions: [{ subject: 'Item', ability: 'View', value: true }],
      })
      .expect(201);
    roleId = res.body.id;
    expect(roleId).toEqual(expect.any(Number));
  });

  it('assigns the role to a member, and the member joins and changes role', async () => {
    const email = faker.internet.email().toLowerCase();
    const invite = await asOwner('patch', '/invite')
      .send({ email, roleId: 1 })
      .expect(200);
    expect(invite.status).toBe(200);

    const { UserInvite } = await import(
      '../src/modules/UsersModule/models/InviteUser.model'
    );
    const inviteRow = await app
      .get<typeof UserInvite>(UserInvite.name, { strict: false })
      .query()
      .findOne({ email });
    await request(app.getHttpServer())
      .post(`/invite/accept/${inviteRow.token}`)
      .send({ firstName: 'New', lastName: 'Member', password: 'p4ssw0rd-long' })
      .expect(201);

    await fake.waitFor(
      () => fake.eventsOf('member.joined', org.organizationId).length === 1,
    );
    const joined = fake.eventsOf('member.joined', org.organizationId)[0];
    memberId = joined.body.data.member_id;
    expect(joined.body.data).toMatchObject({ email, role_id: 1 });

    await billing('put', `/members/${memberId}/role`)
      .send({ role_id: roleId })
      .expect(200);

    const members = await billing('get', '/members').expect(200);
    expect(
      members.body.members.find((member) => member.id === memberId),
    ).toMatchObject({ role: { id: roleId } });

    await fake.waitFor(
      () =>
        fake.eventsOf('member.role_changed', org.organizationId).length === 1,
    );
    expect(
      fake.eventsOf('member.role_changed', org.organizationId)[0].body.data,
    ).toMatchObject({
      member_id: memberId,
      previous_role_id: 1,
      role_id: roleId,
    });
  });

  it('sends member.left when a member is inactivated, and again when deleted', async () => {
    await asOwner('put', `/users/${memberId}/inactivate`).expect(200);
    await fake.waitFor(
      () => fake.eventsOf('member.left', org.organizationId).length === 1,
    );
    expect(
      fake.eventsOf('member.left', org.organizationId)[0].body.data,
    ).toMatchObject({ member_id: memberId, reason: 'inactivated' });

    await asOwner('put', `/users/${memberId}/activate`).expect(200);
    await fake.waitFor(
      () => fake.eventsOf('member.joined', org.organizationId).length === 2,
    );
    expect(
      fake.eventsOf('member.joined', org.organizationId)[1].body.data,
    ).toMatchObject({ member_id: memberId, reason: 'activated' });

    await asOwner('delete', `/users/${memberId}`).expect(200);
    await fake.waitFor(
      () => fake.eventsOf('member.left', org.organizationId).length === 2,
    );
    expect(
      fake.eventsOf('member.left', org.organizationId)[1].body.data,
    ).toMatchObject({ member_id: memberId, reason: 'deleted' });
  });
});

describe('Billing service: signed system events', () => {
  it('sends organization.created with the referral code from sign-up', async () => {
    await fake.waitFor(
      () =>
        fake.eventsOf('organization.created', org.organizationId).length === 1,
    );
    const [created] = fake.eventsOf('organization.created', org.organizationId);
    expect(created.signatureValid).toBe(true);
    expect(created.headers['x-billing-event']).toBe('organization.created');
    expect(created.headers['x-billing-organization']).toBe(org.organizationId);
    expect(created.headers['x-billing-delivery']).toBe(created.body.id);
    expect(created.body).toMatchObject({
      type: 'organization.created',
      organization_id: org.organizationId,
      data: {
        tenant_id: org.tenantId,
        referral_code: 'friend-42',
        owner: { user_id: org.userId, email: org.email },
      },
    });
    expect(created.body.occurred_at).toBeTruthy();
  });

  it('sends company_profile.changed when the organisation is edited', async () => {
    await asOwner('put', '/organization')
      .send({
        name: 'Renamed Ltd',
        baseCurrency: 'GBP',
        location: 'GB',
        language: 'en',
        fiscalYear: 'april',
        timezone: 'Europe/London',
      })
      .expect(200);
    await fake.waitFor(
      () =>
        fake.eventsOf('company_profile.changed', org.organizationId).length ===
        1,
    );
    expect(
      fake.eventsOf('company_profile.changed', org.organizationId)[0].body.data,
    ).toEqual({ source: 'organization' });
  });

  it('sends app.installed and app.uninstalled, retrying a failed delivery', async () => {
    const { MarketplaceApp } = await import(
      '../src/modules/Marketplace/models/MarketplaceApp.model'
    );
    const slug = `test-app-${faker.string.alphanumeric(10).toLowerCase()}`;
    await app
      .get<typeof MarketplaceApp>(MarketplaceApp.name, { strict: false })
      .query()
      .insert({
        slug,
        name: 'Test app',
        publisherName: 'Test publisher',
        scopesRequested: ['items:read'],
        status: 'published',
        publishedAt: new Date(),
      } as any);

    // The first delivery of app.installed fails; the retry must land.
    fake.failNext((body) => body?.type === 'app.installed');

    const installed = await asOwner('post', `/marketplace/apps/${slug}/install`)
      .send({ scopes: ['items:read'] })
      .expect(201);
    const installationId = installed.body.installation.id;

    await fake.waitFor(
      () =>
        fake
          .eventsOf('app.installed', org.organizationId)
          .some((event) => event.answeredWith === 200),
      30_000,
    );
    const attempts = fake.eventsOf('app.installed', org.organizationId);
    expect(attempts.map((event) => event.answeredWith)).toEqual([500, 200]);
    // A retry is the same event: same id, so the receiver can de-duplicate.
    expect(attempts[0].body.id).toBe(attempts[1].body.id);
    expect(attempts[1].signatureValid).toBe(true);
    expect(attempts[1].body.data).toEqual({
      app_slug: slug,
      installation_id: installationId,
    });

    await asOwner(
      'delete',
      `/marketplace/installations/${installationId}`,
    ).expect(200);
    await fake.waitFor(
      () => fake.eventsOf('app.uninstalled', org.organizationId).length === 1,
    );
    expect(
      fake.eventsOf('app.uninstalled', org.organizationId)[0].body.data,
    ).toEqual({ app_slug: slug, installation_id: installationId });
  }, 60_000);

  it('sends organization.created and organization.deleted for a workspace', async () => {
    const created = await asOwner('post', '/workspaces')
      .send({
        name: faker.company.name(),
        baseCurrency: 'GBP',
        location: 'GB',
        language: 'en',
        fiscalYear: 'april',
        timezone: 'Europe/London',
        businessType: 'limited_company',
      })
      .expect(200);
    const workspaceId = created.body.organization_id;
    // Deleting mid-build would race the build job's database creation.
    await waitForOrganizationBuild(app, org, created.body.job_id, {
      path: '/workspaces/build',
    });

    await fake.waitFor(
      () => fake.eventsOf('organization.created', workspaceId).length === 1,
    );
    expect(
      fake.eventsOf('organization.created', workspaceId)[0].body.data,
    ).toMatchObject({ owner: { user_id: org.userId }, referral_code: null });

    await asOwner('delete', `/workspaces/${workspaceId}`).expect(200);
    await fake.waitFor(
      () => fake.eventsOf('organization.deleted', workspaceId).length === 1,
      60_000,
    );
    expect(
      fake.eventsOf('organization.deleted', workspaceId)[0].signatureValid,
    ).toBe(true);
  }, 90_000);

  it('sends each event exactly once', () => {
    const delivered = fake.received.filter(
      (event) => event.answeredWith === 200,
    );
    const ids = delivered.map((event) => event.body.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
