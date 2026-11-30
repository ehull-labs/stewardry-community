import request = require('supertest');
import { Knex } from 'knex';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/modules/App/App.module';
import { SystemKnexConnection } from '../src/modules/System/SystemDB/SystemDB.constants';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

let app: INestApplication;
let systemKnex: Knex;
let first: OnboardedOrg;
let second: OnboardedOrg;
let firstRole: number;
let secondRole: number;

const http = () => request(app.getHttpServer());

const inOrg = (
  org: OnboardedOrg,
  method: 'get' | 'patch' | 'post',
  path: string,
) =>
  http()
    [method](path)
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId);

const staffRole = async (org: OnboardedOrg) => {
  const res = await inOrg(org, 'get', '/roles').expect(200);
  return res.body.find((role) => role.slug === 'staff').id as number;
};

const invite = (org: OnboardedOrg, email: string, roleId: number) =>
  inOrg(org, 'patch', '/invite').send({ email, role_id: roleId });

const newEmail = () =>
  `t21-${faker.string.alphanumeric(12)}@example.com`.toLowerCase();

const invitesTo = (email: string) =>
  systemKnex('user_invites').where({ email });

/** The shape of the tokens sent before they became random bytes. */
const legacyStyleToken = () =>
  faker.string.alphanumeric({ length: 18, casing: 'lower' });

const tenantDb = (org: OnboardedOrg) =>
  `bigcapital_tenant_${org.organizationId}`;

const accountsFor = (email: string) => systemKnex('users').where({ email });

beforeAll(async () => {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();
  systemKnex = app.get(SystemKnexConnection);
  first = await createOnboardedOrg(app);
  second = await createOnboardedOrg(app);
  firstRole = await staffRole(first);
  secondRole = await staffRole(second);
}, 300_000);

afterAll(async () => {
  await app.close();
});

describe('invite tokens', () => {
  it('sends a token of at least 32 random bytes', async () => {
    const email = newEmail();
    await invite(first, email, firstRole).expect(200);

    const [row] = await invitesTo(email);

    expect(row.token).toMatch(/^[0-9a-f]{64}$/);
  });

  it('gives each invite a token of its own', async () => {
    const [one, other] = [newEmail(), newEmail()];
    await invite(first, one, firstRole).expect(200);
    await invite(first, other, firstRole).expect(200);

    const [[a], [b]] = await Promise.all([invitesTo(one), invitesTo(other)]);

    expect(a.token).not.toEqual(b.token);
  });

  it('sends a new random token when an invite is sent again', async () => {
    const email = newEmail();
    const invited = await invite(first, email, firstRole).expect(200);
    const [{ token: firstToken }] = await invitesTo(email);
    await systemKnex.raw(
      `UPDATE ${tenantDb(first)}.USERS SET INVITED_AT = ? WHERE EMAIL = ?`,
      [new Date(Date.now() - 60 * 60 * 1000), email],
    );

    await inOrg(
      first,
      'post',
      `/invite/users/${invited.body.invited_user.id}/resend`,
    ).expect(201);

    const [row] = await invitesTo(email);
    expect(row.token).not.toEqual(firstToken);
    expect(row.token).toMatch(/^[0-9a-f]{64}$/);
  });

  it('still honours a token sent before this change', async () => {
    const email = newEmail();
    await invite(first, email, firstRole).expect(200);
    const legacyToken = legacyStyleToken();
    await invitesTo(email).update({ token: legacyToken });

    const res = await http().get(`/invite/check/${legacyToken}`);

    expect(res.status).toBe(200);
    expect(res.body.invite_token.email).toBe(email);
  });

  it('still lets a token sent before this change expire', async () => {
    const email = newEmail();
    await invite(first, email, firstRole).expect(200);
    const legacyToken = legacyStyleToken();
    await invitesTo(email).update({
      token: legacyToken,
      created_at: new Date(Date.now() - 25 * 60 * 60 * 1000),
    });

    const res = await http().get(`/invite/check/${legacyToken}`);

    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});

describe('one account per email', () => {
  const signUpBody = (email: string) => ({
    firstName: 'Race',
    lastName: 'Test',
    email,
    password: 'Passw0rd-t21-race',
  });

  const membersNamed = async (org: OnboardedOrg, email: string) => {
    const [rows] = await systemKnex.raw(
      `SELECT * FROM ${tenantDb(org)}.USERS WHERE EMAIL = ?`,
      [email],
    );
    return rows as any[];
  };

  it('creates one account when two organisations invite the same new email at once', async () => {
    for (let round = 0; round < 5; round++) {
      const email = newEmail();

      const responses = await Promise.all([
        invite(first, email, firstRole),
        invite(second, email, secondRole),
      ]);

      expect(responses.map((res) => res.status)).toEqual([200, 200]);
      const accounts = await accountsFor(email);
      expect(accounts).toHaveLength(1);

      // Both organisations end up with a working invite to that one account.
      const invites = await invitesTo(email);
      expect(invites.map((row) => row.tenantId).sort()).toEqual(
        [first.tenantId, second.tenantId].sort(),
      );
      expect(new Set(invites.map((row) => row.userId))).toEqual(
        new Set([accounts[0].id]),
      );
    }
  });

  it('adds one member when an organisation invites the same new email twice at once', async () => {
    for (let round = 0; round < 5; round++) {
      const email = newEmail();

      const responses = await Promise.all([
        invite(first, email, firstRole),
        invite(first, email, firstRole),
      ]);

      expect(responses.filter((res) => res.status === 200)).toHaveLength(1);
      expect(await accountsFor(email)).toHaveLength(1);
      expect(await membersNamed(first, email)).toHaveLength(1);
      expect(await invitesTo(email)).toHaveLength(1);
    }
  });

  it('creates one account when two sign-ups race', async () => {
    for (let round = 0; round < 3; round++) {
      const email = newEmail();

      const responses = await Promise.all([
        http().post('/auth/signup').send(signUpBody(email)),
        http().post('/auth/signup').send(signUpBody(email)),
      ]);

      const statuses = responses.map((res) => res.status).sort();
      expect(statuses[0]).toBeLessThan(300);
      expect(statuses[1]).toBe(400);
      expect(await accountsFor(email)).toHaveLength(1);
    }
  });

  it('leaves no empty organisation behind when a sign-up loses a race', async () => {
    const email = newEmail();
    const [{ total: before }] = await systemKnex('tenants').count({
      total: '*',
    });

    await Promise.all([
      http().post('/auth/signup').send(signUpBody(email)),
      http().post('/auth/signup').send(signUpBody(email)),
    ]);

    const [{ total: after }] = await systemKnex('tenants').count({
      total: '*',
    });
    expect(Number(after) - Number(before)).toBe(1);
  });

  it('creates one account when a sign-up races an invite', async () => {
    for (let round = 0; round < 5; round++) {
      const email = newEmail();

      const [signup, invited] = await Promise.all([
        http().post('/auth/signup').send(signUpBody(email)),
        invite(first, email, firstRole),
      ]);

      expect(invited.status).toBe(200);
      expect([201, 400]).toContain(signup.status);
      expect(await accountsFor(email)).toHaveLength(1);
      expect(await invitesTo(email)).toHaveLength(1);
    }
  });
});
