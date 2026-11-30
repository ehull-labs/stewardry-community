import request = require('supertest');
import * as crypto from 'crypto';
import { Knex } from 'knex';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FakeBillingService } from './_utils/fake-billing-service';
import { installApp, launchApp, publishApp } from './_utils/marketplace';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { ACCOUNTANT_PERMISSIONS } from './_utils/accountant-roles';

jest.setTimeout(120_000);

const LAUNCH_SECRET = `launch-${crypto.randomBytes(16).toString('hex')}`;
const SIGNING_SECRET = `signing-${crypto.randomBytes(16).toString('hex')}`;
const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;

let app: INestApplication;
let fake: FakeBillingService;
let org: OnboardedOrg;
let systemKnex: Knex;

/** The HMAC an app computes for itself, from the values it was handed. */
const hmac = (...fields: string[]) =>
  crypto
    .createHmac('sha256', LAUNCH_SECRET)
    .update(fields.join('\n'))
    .digest('hex');

const asOwner = (method: 'get' | 'post' | 'put' | 'delete', path: string) =>
  request(app.getHttpServer())
    [method](path)
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId);

interface Member {
  authorization: string;
  userId: number;
}

const billing = (method: 'get' | 'post', path: string) =>
  request(app.getHttpServer())
    [method](`/billing-service/organizations/${org.organizationId}${path}`)
    .set('Authorization', `Bearer ${TOKEN}`);

/** A member of the owner's organisation holding a role made of these permissions. */
const addMember = async (permissions: unknown[]): Promise<Member> => {
  const role = await billing('post', '/roles').send({
    role_name: `Role ${faker.string.alphanumeric(10)}`,
    role_description: 'A role made for the manage launch tests',
    permissions,
  });
  expect(role.status).toBe(201);

  const email = faker.internet.email().toLowerCase();
  const password = faker.internet.password({ length: 16 });
  const invited = await billing('post', '/members').send({
    email,
    role_id: role.body.id,
  });
  expect(invited.status).toBe(201);
  const { token } = await systemKnex('user_invites').where({ email }).first();
  await request(app.getHttpServer())
    .post(`/invite/accept/${token}`)
    .send({ first_name: 'Ada', last_name: 'Byron', password })
    .expect(201);

  const session = await request(app.getHttpServer())
    .post('/auth/signin')
    .send({ email, password });
  expect(session.status).toBeLessThan(300);
  return {
    authorization: `Bearer ${session.body.access_token}`,
    userId: session.body.user_id,
  };
};

const launchAs = (member: Member, installationId: number) =>
  request(app.getHttpServer())
    .post(`/marketplace/installations/${installationId}/launch`)
    .set('Authorization', member.authorization)
    .set('organization-id', org.organizationId);

/** Publishes and installs an app with the given flags, returning the installation. */
const installNewApp = async ({
  includesUser = false,
  includesManage = false,
}: {
  includesUser?: boolean;
  includesManage?: boolean;
}) => {
  const { id, slug } = await publishApp(app, {
    launchIncludesUser: includesUser,
    launchIncludesManage: includesManage,
  });
  const installed = await installApp(app, org, slug).expect(201);
  return { appId: id, installationId: installed.body.installation.id };
};

const ownerLaunch = async (installationId: number) => {
  const launched = await launchApp(app, org, installationId).expect(200);
  return new URL(launched.body.url);
};

let accountant: Member;
let manager: Member;

beforeAll(async () => {
  fake = new FakeBillingService(SIGNING_SECRET);
  process.env.BILLING_SERVICE_URL = await fake.start();
  process.env.BILLING_SERVICE_TOKEN = TOKEN;
  process.env.BILLING_SERVICE_SIGNING_SECRET = SIGNING_SECRET;
  process.env.MARKETPLACE_LAUNCH_SECRET = LAUNCH_SECRET;

  // Imported only now: config is read when the module is created.
  const { AppModule } = await import('../src/modules/App/App.module');
  const { SystemKnexConnection } = await import(
    '../src/modules/System/SystemDB/SystemDB.constants'
  );
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();
  systemKnex = app.get(SystemKnexConnection, { strict: false });

  org = await createOnboardedOrg(app);

  // The billing service's Accountant: may open apps, may not remove them.
  accountant = await addMember(ACCOUNTANT_PERMISSIONS);
  manager = await addMember([
    { subject: 'InstalledApp', ability: 'Launch', value: true },
    { subject: 'Preferences', ability: 'Mutate', value: true },
  ]);
}, 300_000);

afterAll(async () => {
  await app?.close();
  await fake?.stop();
});

describe('App launch manage: the flag is off', () => {
  it('is the existing format, byte for byte', async () => {
    const { installationId } = await installNewApp({});
    const url = await ownerLaunch(installationId);
    const p = url.searchParams;
    const [o, i, e, a] = ['org', 'inst', 'exp', 'app'].map((k) => p.get(k));

    expect(url.toString()).toBe(
      `https://app.example.test/open?org=${o}&inst=${i}&exp=${e}&app=${a}` +
        `&sig=${hmac(o, i, e, a)}`,
    );
  });

  it('carries no manage for anyone', async () => {
    const { installationId } = await installNewApp({});
    const launched = await launchAs(accountant, installationId).expect(200);

    expect(new URL(launched.body.url).searchParams.has('manage')).toBe(false);
  });
});

describe('App launch manage: the flag is on', () => {
  it('says manage=1 for the owner, signed over org, inst, exp, manage, app', async () => {
    const { installationId } = await installNewApp({ includesManage: true });
    const p = (await ownerLaunch(installationId)).searchParams;

    expect([...p.keys()]).toEqual([
      'org',
      'inst',
      'exp',
      'app',
      'manage',
      'sig',
    ]);
    expect(p.get('manage')).toBe('1');
    expect(p.get('sig')).toBe(
      hmac(p.get('org'), p.get('inst'), p.get('exp'), '1', p.get('app')),
    );
  });

  it('says manage=1 for a role holding Preferences:Mutate', async () => {
    const { installationId } = await installNewApp({ includesManage: true });
    const launched = await launchAs(manager, installationId).expect(200);

    expect(new URL(launched.body.url).searchParams.get('manage')).toBe('1');
  });

  it('says manage=0 for the Accountant, who may not remove the app either', async () => {
    const { installationId } = await installNewApp({ includesManage: true });
    const launched = await launchAs(accountant, installationId).expect(200);
    const p = new URL(launched.body.url).searchParams;

    expect(p.get('manage')).toBe('0');
    expect(p.get('sig')).toBe(
      hmac(p.get('org'), p.get('inst'), p.get('exp'), '0', p.get('app')),
    );
    await request(app.getHttpServer())
      .delete(`/marketplace/installations/${installationId}`)
      .set('Authorization', accountant.authorization)
      .set('organization-id', org.organizationId)
      .expect(403);
  });

  it('does not verify with manage stripped or flipped', async () => {
    const { installationId } = await installNewApp({ includesManage: true });
    const launched = await launchAs(accountant, installationId).expect(200);
    const p = new URL(launched.body.url).searchParams;
    const [o, i, e, a] = ['org', 'inst', 'exp', 'app'].map((k) => p.get(k));

    expect(p.get('sig')).not.toBe(hmac(o, i, e, a));
    expect(p.get('sig')).not.toBe(hmac(o, i, e, '1', a));
  });

  it('carries uid then manage with both flags on', async () => {
    const { installationId } = await installNewApp({
      includesUser: true,
      includesManage: true,
    });
    const launched = await launchAs(accountant, installationId).expect(200);
    const p = new URL(launched.body.url).searchParams;
    const [o, i, e, a] = ['org', 'inst', 'exp', 'app'].map((k) => p.get(k));

    expect([...p.keys()]).toEqual([
      'org',
      'inst',
      'exp',
      'app',
      'uid',
      'manage',
      'sig',
    ]);
    expect(p.get('uid')).toBe(String(accountant.userId));
    expect(p.get('manage')).toBe('0');
    expect(p.get('sig')).toBe(hmac(o, i, e, p.get('uid'), '0', a));
    expect(p.get('sig')).not.toBe(hmac(o, i, e, p.get('uid'), a));
    expect(p.get('sig')).not.toBe(hmac(o, i, e, '0', a));
  });
});
