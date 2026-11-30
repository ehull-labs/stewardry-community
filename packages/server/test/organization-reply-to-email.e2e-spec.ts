import request = require('supertest');
import { Knex } from 'knex';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { REVIEW_PERMISSIONS } from './_utils/accountant-roles';

/**
 * Seam 2: the organisation's Reply-to email over the HTTP API. Client replies
 * to every business email go to this address when it is set (ADR 0001).
 */
let app: INestApplication;
let systemKnex: Knex;
let org: OnboardedOrg;

type Method = 'get' | 'put' | 'post' | 'patch';

const asOwner = (method: Method, path: string) =>
  request(app.getHttpServer())
    [method](path)
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId);

const currentOrganization = async () => {
  const res = await asOwner('get', '/organization/current').expect(200);
  return res.body.organization ?? res.body;
};

/** A member whose role can see the books but not change preferences. */
const signInAsReviewer = async () => {
  const role = await asOwner('post', '/roles').send({
    role_name: `Reviewer ${faker.string.alphanumeric(8)}`,
    role_description: 'Can view the books',
    permissions: REVIEW_PERMISSIONS,
  });
  expect(role.status).toBe(201);

  const email = faker.internet.email().toLowerCase();
  const password = faker.internet.password({ length: 16 });
  await asOwner('patch', '/invite')
    .send({ email, role_id: role.body.data.id })
    .expect(200);
  const { token } = await systemKnex('user_invites').where({ email }).first();
  await request(app.getHttpServer())
    .post(`/invite/accept/${token}`)
    .send({ first_name: 'Ada', last_name: 'Byron', password })
    .expect(201);
  const session = await request(app.getHttpServer())
    .post('/auth/signin')
    .send({ email, password })
    .expect((res) => expect(res.status).toBeLessThan(300));
  return `Bearer ${session.body.access_token}`;
};

beforeAll(async () => {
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
}, 300_000);

afterAll(async () => {
  await app?.close();
});

describe('Organization Reply-to email (e2e)', () => {
  it('is empty until set', async () => {
    const organization = await currentOrganization();

    expect(organization.metadata.reply_to_email ?? null).toBeNull();
  });

  it('saves a valid address and returns it as the current organisation', async () => {
    await asOwner('put', '/organization')
      .send({ reply_to_email: 'accounts@acme.example' })
      .expect(200);

    const organization = await currentOrganization();
    expect(organization.metadata.reply_to_email).toBe('accounts@acme.example');
  });

  it('can be cleared again', async () => {
    await asOwner('put', '/organization')
      .send({ reply_to_email: null })
      .expect(200);

    const organization = await currentOrganization();
    expect(organization.metadata.reply_to_email ?? null).toBeNull();
  });

  it('rejects an address that is not an email', async () => {
    const res = await asOwner('put', '/organization').send({
      reply_to_email: 'accounts at acme',
    });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/reply.?to.?email/i);
  });

  it('refuses a user without permission to edit the organisation', async () => {
    const reviewer = await signInAsReviewer();

    await request(app.getHttpServer())
      .put('/organization')
      .set('Authorization', reviewer)
      .set('organization-id', org.organizationId)
      .send({ reply_to_email: 'hijack@example.com' })
      .expect(403);

    const organization = await currentOrganization();
    expect(organization.metadata.reply_to_email ?? null).toBeNull();
  });
});
