import * as request from 'supertest';
import { Knex } from 'knex';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/modules/App/App.module';
import { SystemKnexConnection } from '../src/modules/System/SystemDB/SystemDB.constants';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

// Several suites build organisations at once on a shared machine.
jest.setTimeout(120_000);

type Method = 'get' | 'put' | 'post' | 'patch' | 'delete';
type Session = { authorization: string };

let app: INestApplication;
let systemKnex: Knex;
/** The person under test owns `home` and gets invited elsewhere. */
let home: OnboardedOrg;
let other: OnboardedOrg;

const http = () => request(app.getHttpServer());

/**
 * A request as the session. Whether someone can reach an organisation is
 * probed with GET /currencies, which every role may read (GET /users needs
 * Mutate Preferences since #80).
 */
const as = (session: Session, method: Method, path: string, org?: string) => {
  const req = http()[method](path).set('Authorization', session.authorization);
  return org ? req.set('organization-id', org) : req;
};

const inOrg = (org: OnboardedOrg, method: Method, path: string) =>
  as(org, method, path, org.organizationId);

const signIn = async (email: string, password: string): Promise<Session> => {
  const res = await http().post('/auth/signin').send({ email, password });
  expect(res.status).toBe(201);
  return { authorization: `Bearer ${res.body.access_token}` };
};

const accountRows = (email: string) => systemKnex('users').where({ email });

const inviteTokenFor = async (email: string, org: OnboardedOrg) => {
  const invite = await systemKnex('user_invites')
    .where({ email, tenant_id: org.tenantId })
    .orderBy('id', 'desc')
    .first();
  return invite?.token as string | undefined;
};

const roleId = async (org: OnboardedOrg, slug: string) => {
  const res = await inOrg(org, 'get', '/roles').expect(200);
  return res.body.find((role) => role.slug === slug).id as number;
};

const invite = (org: OnboardedOrg, email: string, role: number) =>
  inOrg(org, 'patch', '/invite').send({ email, role_id: role }).expect(200);

/** A fresh organisation whose invite for `home`'s owner is waiting. */
const invitedOrg = async (role = 'staff') => {
  const org = await createOnboardedOrg(app);
  await invite(org, home.email, await roleId(org, role));
  return { org, token: await inviteTokenFor(home.email, org) };
};

const memberIn = async (org: OnboardedOrg, email: string) => {
  const res = await inOrg(org, 'get', '/users').expect(200);
  const rows = Array.isArray(res.body) ? res.body : res.body.users;
  return rows.find((user) => user.email === email);
};

/** A new API key for the person, in the given organisation. */
const apiKeyIn = async (org: OnboardedOrg, session: Session) => {
  const res = await as(
    session,
    'post',
    '/api-keys/generate',
    org.organizationId,
  ).send({ name: `key-${faker.string.alphanumeric(8)}`, full_access: true });
  expect(res.status).toBeLessThan(300);
  return res.body.key as string;
};

const join = async (token: string, session: Session) =>
  as(session, 'post', `/invite/accept/${token}/existing`).expect(201);

beforeAll(async () => {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();
  systemKnex = app.get(SystemKnexConnection);

  home = await createOnboardedOrg(app);
  other = await createOnboardedOrg(app);
}, 300_000);

afterAll(async () => {
  await app.close();
});

describe('Inviting someone who already has an account', () => {
  let token: string;

  beforeAll(async () => {
    await invite(other, home.email, await roleId(other, 'staff'));
    token = await inviteTokenFor(home.email, other);
  });

  it('keeps one account for the email', async () => {
    expect(token).toBeDefined();
    expect(await accountRows(home.email)).toHaveLength(1);
  });

  it('tells the link holder to sign in instead of choosing a password', async () => {
    const res = await http().get(`/invite/check/${token}`).expect(200);
    expect(res.body.existing_account).toBe(true);
  });

  it('refuses the anonymous accept: nobody sets a password through an invite', async () => {
    const before = await accountRows(home.email).first();
    const res = await http()
      .post(`/invite/accept/${token}`)
      .send({
        first_name: 'Mal',
        last_name: 'Lory',
        password: 'picked-by-link',
      })
      .expect(400);

    expect(res.body.errors[0].type).toBe('INVITE_REQUIRES_SIGN_IN');
    expect(await accountRows(home.email)).toEqual([before]);
    await http()
      .post('/auth/signin')
      .send({ email: home.email, password: 'picked-by-link' })
      .expect(401);
  });

  it('needs a session: the link alone joins nobody', async () => {
    await http().post(`/invite/accept/${token}/existing`).expect(401);
  });

  it('refuses a session of a different account, and the invite survives', async () => {
    const res = await as(other, 'post', `/invite/accept/${token}/existing`);

    expect(res.status).toBe(403);
    expect(res.body.errors[0].type).toBe('INVITE_NOT_FOR_THIS_ACCOUNT');
    await http().get(`/invite/check/${token}`).expect(200);
  });

  it('joins with the existing sign-in, leaving the password alone', async () => {
    const before = await accountRows(home.email).first();
    const session = await signIn(home.email, home.password);

    await join(token, session);

    expect(await accountRows(home.email)).toEqual([before]);
    await signIn(home.email, home.password);
    await as(session, 'get', '/currencies', other.organizationId).expect(200);
    await as(session, 'get', '/currencies', home.organizationId).expect(200);
    await http().get(`/invite/check/${token}`).expect(400);
  });

  it('lists both organisations and switches between them', async () => {
    const session = await signIn(home.email, home.password);
    const workspaces = await as(session, 'get', '/workspaces').expect(200);
    const ids = workspaces.body.map((w) => w.organization_id);

    expect(ids).toEqual(
      expect.arrayContaining([home.organizationId, other.organizationId]),
    );
    await as(session, 'put', '/workspaces/default')
      .send({ organization_id: other.organizationId })
      .expect(200);

    const res = await http()
      .post('/auth/signin')
      .send({ email: home.email, password: home.password });
    expect(res.body.organization_id).toBe(other.organizationId);

    await as(session, 'put', '/workspaces/default')
      .send({ organization_id: home.organizationId })
      .expect(200);
  });
});

describe('Inviting someone with no account', () => {
  it('creates the account from the invite, as ever', async () => {
    const email = faker.internet.email().toLowerCase();
    const password = faker.internet.password({ length: 16 });

    await invite(other, email, await roleId(other, 'staff'));
    const token = await inviteTokenFor(email, other);
    const check = await http().get(`/invite/check/${token}`).expect(200);
    expect(check.body.existing_account).toBe(false);

    await http()
      .post(`/invite/accept/${token}`)
      .send({ first_name: 'Ada', last_name: 'Byron', password })
      .expect(201);

    expect(await accountRows(email)).toHaveLength(1);
    const session = await signIn(email, password);
    await as(session, 'get', '/currencies', other.organizationId).expect(200);
  });

  it('shares one account between two invites before either is accepted', async () => {
    const email = faker.internet.email().toLowerCase();
    const password = faker.internet.password({ length: 16 });

    await invite(other, email, await roleId(other, 'staff'));
    await invite(home, email, await roleId(home, 'staff'));
    expect(await accountRows(email)).toHaveLength(1);

    // The first creates the account; the second then needs that sign-in.
    await http()
      .post(`/invite/accept/${await inviteTokenFor(email, other)}`)
      .send({ first_name: 'Ada', last_name: 'Byron', password })
      .expect(201);

    const second = await inviteTokenFor(email, home);
    await http()
      .post(`/invite/accept/${second}`)
      .send({ first_name: 'Mal', last_name: 'Lory', password: 'not-theirs-1' })
      .expect(400);

    const session = await signIn(email, password);
    await join(second, session);
    await as(session, 'get', '/currencies', home.organizationId).expect(200);
    await as(session, 'get', '/currencies', other.organizationId).expect(200);
  });
});

describe('A different role in each organisation', () => {
  it('holds each role where it was given, whichever is used first', async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg('staff');
    await join(token, session);

    // Admin at home, then staff here, then admin again: no carry-over.
    await as(session, 'get', '/accounts', home.organizationId).expect(200);
    await as(session, 'get', '/accounts', org.organizationId).expect(403);
    await as(session, 'get', '/accounts', home.organizationId).expect(200);
    await as(session, 'patch', '/invite', org.organizationId)
      .send({ email: faker.internet.email(), role_id: 1 })
      .expect(403);
  });

  it("never carries an API key's admin rights into a session elsewhere", async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg('staff');
    await join(token, session);
    const key = await apiKeyIn(home, session);

    await as({ authorization: `Bearer ${key}` }, 'get', '/accounts').expect(
      200,
    );
    await as(session, 'get', '/accounts', org.organizationId).expect(403);
  });

  it('applies a role change only where it was made', async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg('staff');
    await join(token, session);
    await as(session, 'get', '/accounts', org.organizationId).expect(403);

    const member = await memberIn(org, home.email);
    await inOrg(org, 'put', `/users/${member.id}`)
      .send({
        first_name: 'Sam',
        last_name: 'Vimes',
        email: home.email,
        role_id: await roleId(org, 'admin'),
      })
      .expect(200);

    await as(session, 'get', '/accounts', org.organizationId).expect(200);
    await as(session, 'get', '/accounts', home.organizationId).expect(200);
  });
});

describe('Leaving one organisation', () => {
  it('deactivating touches that organisation only, and reactivating restores it', async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg();
    await join(token, session);
    const member = await memberIn(org, home.email);

    await inOrg(org, 'put', `/users/${member.id}/inactivate`).expect(200);

    await as(session, 'get', '/currencies', org.organizationId).expect(401);
    await as(session, 'get', '/currencies', home.organizationId).expect(200);
    await signIn(home.email, home.password);

    const workspaces = await as(session, 'get', '/workspaces').expect(200);
    expect(workspaces.body.map((w) => w.organization_id)).not.toContain(
      org.organizationId,
    );
    await as(session, 'put', '/workspaces/default')
      .send({ organization_id: org.organizationId })
      .expect(404);

    await inOrg(org, 'put', `/users/${member.id}/activate`).expect(200);
    await as(session, 'get', '/currencies', org.organizationId).expect(200);
  });

  it('removing leaves the account, its password and other memberships', async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg();
    await join(token, session);
    const member = await memberIn(org, home.email);
    const key = await apiKeyIn(org, session);

    await inOrg(org, 'delete', `/users/${member.id}`).expect(200);

    expect(await accountRows(home.email)).toHaveLength(1);
    await as(session, 'get', '/currencies', org.organizationId).expect(401);
    await as(session, 'get', '/currencies', home.organizationId).expect(200);
    await signIn(home.email, home.password);
    await as({ authorization: `Bearer ${key}` }, 'get', '/currencies').expect(
      401,
    );
  });

  it('an API key stops in the organisation that deactivated its owner, and only there', async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg();
    await join(token, session);
    const member = await memberIn(org, home.email);
    const here = await apiKeyIn(org, session);
    const atHome = await apiKeyIn(home, session);

    await as({ authorization: `Bearer ${here}` }, 'get', '/currencies').expect(
      200,
    );
    await inOrg(org, 'put', `/users/${member.id}/inactivate`).expect(200);

    await as({ authorization: `Bearer ${here}` }, 'get', '/currencies').expect(
      401,
    );
    await as(
      { authorization: `Bearer ${atHome}` },
      'get',
      '/currencies',
    ).expect(200);
  });

  it('withdrawing a pending invite never deletes the account behind it', async () => {
    const { org } = await invitedOrg();
    const member = await memberIn(org, home.email);

    await inOrg(org, 'delete', `/users/${member.id}`).expect(200);

    expect(await accountRows(home.email)).toHaveLength(1);
    await signIn(home.email, home.password);
    expect(await inviteTokenFor(home.email, org)).toBeUndefined();
  });

  it('withdrawing one invite keeps the account another invite is waiting on', async () => {
    const email = faker.internet.email().toLowerCase();
    await invite(other, email, await roleId(other, 'staff'));
    await invite(home, email, await roleId(home, 'staff'));

    const member = await memberIn(other, email);
    await inOrg(other, 'delete', `/users/${member.id}`).expect(200);

    expect(await accountRows(email)).toHaveLength(1);
    const token = await inviteTokenFor(email, home);
    await http()
      .post(`/invite/accept/${token}`)
      .send({
        first_name: 'Ada',
        last_name: 'Byron',
        password: faker.internet.password({ length: 16 }),
      })
      .expect(201);
  });

  it('still deletes an invited account when its only organisation removes it', async () => {
    const email = faker.internet.email().toLowerCase();
    const password = faker.internet.password({ length: 16 });
    await invite(other, email, await roleId(other, 'staff'));
    await http()
      .post(`/invite/accept/${await inviteTokenFor(email, other)}`)
      .send({ first_name: 'Ada', last_name: 'Byron', password })
      .expect(201);

    const member = await memberIn(other, email);
    await inOrg(other, 'delete', `/users/${member.id}`).expect(200);

    expect(await accountRows(email)).toHaveLength(0);
  });
});

describe('What an inviter can reach', () => {
  it('answers alike for an email with an account and one without', async () => {
    const staff = await roleId(other, 'staff');
    const known = await createOnboardedOrg(app);
    const send = (email: string) => invite(other, email, staff);

    const withAccount = await send(known.email);
    const without = await send(faker.internet.email().toLowerCase());

    expect(Object.keys(withAccount.body.invited_user).sort()).toEqual(
      Object.keys(without.body.invited_user).sort(),
    );
    const member = await memberIn(other, known.email);
    expect(member.first_name ?? null).toBeNull();
    expect(member.last_name ?? null).toBeNull();
  });

  it('cannot move a shared account onto another email', async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg();
    await join(token, session);
    const member = await memberIn(org, home.email);

    const res = await inOrg(org, 'put', `/users/${member.id}`).send({
      first_name: 'Mal',
      last_name: 'Lory',
      email: faker.internet.email().toLowerCase(),
      role_id: member.role_id,
    });

    expect(res.status).toBe(400);
    expect(res.body.errors[0].type).toBe('EMAIL_BELONGS_TO_ACCOUNT');
    expect(await accountRows(home.email)).toHaveLength(1);
    await signIn(home.email, home.password);
  });

  it('renames someone on its own books only', async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg();
    await join(token, session);
    const before = await accountRows(home.email).first();
    const member = await memberIn(org, home.email);

    await inOrg(org, 'put', `/users/${member.id}`)
      .send({
        first_name: 'Local',
        last_name: 'Name',
        email: home.email,
        role_id: member.role_id,
      })
      .expect(200);

    expect((await memberIn(org, home.email)).first_name).toBe('Local');
    expect(await accountRows(home.email).first()).toEqual(before);
  });

  it('cannot put a member on an email another account uses', async () => {
    const email = faker.internet.email().toLowerCase();
    await invite(other, email, await roleId(other, 'staff'));
    const member = await memberIn(other, email);

    const res = await inOrg(other, 'put', `/users/${member.id}`).send({
      first_name: 'Ada',
      last_name: 'Byron',
      email: home.email,
      role_id: member.role_id,
    });

    expect(res.status).toBe(400);
    expect(res.body.errors[0].type).toBe('EMAIL_ALREADY_EXISTS');
    expect(await accountRows(home.email)).toHaveLength(1);
  });

  it('does not turn an unverified account on by accepting for it', async () => {
    const person = await createOnboardedOrg(app);
    await invite(other, person.email, await roleId(other, 'staff'));
    const token = await inviteTokenFor(person.email, other);
    await accountRows(person.email).update({ verified: false });

    await as(person, 'post', `/invite/accept/${token}/existing`).expect(401);

    const account = await accountRows(person.email).first();
    expect(!!account.verified).toBe(false);
    await http().get(`/invite/check/${token}`).expect(200);
  });

  it('keeps someone deactivated while pending out after they accept', async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg();
    const member = await memberIn(org, home.email);
    await inOrg(org, 'put', `/users/${member.id}/inactivate`).expect(200);

    await join(token, session);

    await as(session, 'get', '/currencies', org.organizationId).expect(401);
    await as(session, 'get', '/currencies', home.organizationId).expect(200);
  });

  it("sends a member's invites from the organisation they are in", async () => {
    const session = await signIn(home.email, home.password);
    const { org, token } = await invitedOrg('admin');
    await join(token, session);
    const email = faker.internet.email().toLowerCase();

    await as(session, 'patch', '/invite', org.organizationId)
      .send({ email, role_id: await roleId(org, 'staff') })
      .expect(200);

    expect(await inviteTokenFor(email, org)).toBeDefined();
    expect(await inviteTokenFor(email, home)).toBeUndefined();
  });
});
