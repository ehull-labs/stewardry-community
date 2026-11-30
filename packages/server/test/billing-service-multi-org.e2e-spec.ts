import request = require('supertest');
import * as crypto from 'crypto';
import { Knex } from 'knex';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FakeBillingService } from './_utils/fake-billing-service';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

// Several suites build organisations at once on a shared machine.
jest.setTimeout(120_000);

const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;
const SECRET = `secret-${crypto.randomBytes(16).toString('hex')}`;

type Method = 'get' | 'put' | 'post' | 'delete';

let app: INestApplication;
let fake: FakeBillingService;
let systemKnex: Knex;
let dispatched: jest.SpyInstance;
/** `person` owns their own organisation and is invited into `client`. */
let person: OnboardedOrg;
let client: OnboardedOrg;
let memberId: number;

const billing = (org: OnboardedOrg, method: Method, path: string) =>
  request(app.getHttpServer())
    [method](`/billing-service/organizations/${org.organizationId}${path}`)
    .set('Authorization', `Bearer ${TOKEN}`);

const member = async (org: OnboardedOrg, id: number) => {
  const res = await billing(org, 'get', '/members').expect(200);
  return res.body.members.find((m) => m.id === id);
};

const staffRole = async (org: OnboardedOrg) => {
  const res = await billing(org, 'get', '/roles').expect(200);
  return res.body.roles.find((role) => role.slug === 'staff').id as number;
};

const eventsOf = (type: string) =>
  dispatched.mock.calls
    .filter(([eventType]) => eventType === type)
    .map(([, organizationId, data]) => ({ organizationId, ...data }));

const eventually = async (check: () => void) => {
  for (let tries = 0; tries < 50; tries += 1) {
    try {
      return check();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  check();
};

beforeAll(async () => {
  fake = new FakeBillingService(SECRET);
  process.env.BILLING_SERVICE_URL = await fake.start();
  process.env.BILLING_SERVICE_TOKEN = TOKEN;
  process.env.BILLING_SERVICE_SIGNING_SECRET = SECRET;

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
  person = await createOnboardedOrg(app);
  client = await createOnboardedOrg(app);
}, 300_000);

afterAll(async () => {
  await app?.close();
  await fake?.stop();
});

describe('An existing account joining a second organisation', () => {
  it('invites them under their one account id', async () => {
    const res = await billing(client, 'post', '/members').send({
      email: person.email,
      role_id: await staffRole(client),
    });

    expect(res.status).toBe(201);
    expect(res.body.system_user_id).toBe(person.userId);
    memberId = res.body.id;
    expect(
      await systemKnex('users').where({ email: person.email }),
    ).toHaveLength(1);
  });

  it('still refuses the same email twice in one organisation', async () => {
    const res = await billing(client, 'post', '/members').send({
      email: person.email,
      role_id: await staffRole(client),
    });

    expect(res.status).toBe(400);
    expect(res.body.errors[0].type).toBe('EMAIL_EXISTS');
  });

  it('counts them only once they join, and only where they joined', async () => {
    const before = await billing(client, 'get', '/usage').expect(200);
    const home = await billing(person, 'get', '/usage').expect(200);
    const invite = await systemKnex('user_invites')
      .where({ email: person.email, tenant_id: client.tenantId })
      .first();

    await request(app.getHttpServer())
      .post(`/invite/accept/${invite.token}/existing`)
      .set('Authorization', person.authorization)
      .expect(201);

    await eventually(() => {
      expect(eventsOf('member.joined')).toEqual([
        expect.objectContaining({
          organizationId: client.organizationId,
          member_id: memberId,
          user_id: person.userId,
          email: person.email,
          reason: 'invite_accepted',
        }),
      ]);
    });
    const after = await billing(client, 'get', '/usage').expect(200);
    expect(after.body.counters.members).toBe(before.body.counters.members + 1);
    expect((await billing(person, 'get', '/usage')).body.counters.members).toBe(
      home.body.counters.members,
    );
  });

  it('sends the role change for that organisation only', async () => {
    const roles = await billing(client, 'get', '/roles').expect(200);
    const admin = roles.body.roles.find((role) => role.slug === 'admin');

    await billing(client, 'put', `/members/${memberId}/role`)
      .send({ role_id: admin.id })
      .expect(200);

    await eventually(() => {
      expect(eventsOf('member.role_changed')).toEqual([
        expect.objectContaining({
          organizationId: client.organizationId,
          member_id: memberId,
          role_id: admin.id,
        }),
      ]);
    });
  });

  it('deactivates and reactivates in that organisation only', async () => {
    await billing(client, 'put', `/members/${memberId}/deactivate`).expect(200);

    await eventually(() => {
      expect(eventsOf('member.left')).toEqual([
        expect.objectContaining({
          organizationId: client.organizationId,
          user_id: person.userId,
          reason: 'inactivated',
        }),
      ]);
    });
    await billing(client, 'put', `/members/${memberId}/activate`).expect(200);
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', person.authorization)
      .set('organization-id', client.organizationId)
      .expect(200);
  });

  it('removes them from that organisation, not from their own', async () => {
    await billing(client, 'delete', `/members/${memberId}`).expect(200);

    expect(await member(client, memberId)).toBeUndefined();
    await eventually(() => {
      expect(eventsOf('member.left').map((e) => e.reason)).toContain('deleted');
    });
    await request(app.getHttpServer())
      .post('/auth/signin')
      .send({ email: person.email, password: person.password })
      .expect(201);
    for (const event of [...eventsOf('member.left')]) {
      expect(event.organizationId).toBe(client.organizationId);
    }
  });
});
