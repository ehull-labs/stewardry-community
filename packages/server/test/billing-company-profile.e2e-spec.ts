import request = require('supertest');
import * as crypto from 'crypto';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OrganizationCompanyProfile } from '../src/modules/System/models/OrganizationCompanyProfileModel';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;
const COMPANY_NUMBER = '13766118';

/** What the stand-in register says about the company's accounts. */
let registerAccounts: Record<string, unknown>;

let app: INestApplication;
let register: Server;
let org: OnboardedOrg;

const billingProfile = () =>
  request(app.getHttpServer())
    .get(`/billing-service/organizations/${org.organizationId}/company-profile`)
    .set('Authorization', `Bearer ${TOKEN}`)
    .expect(200);

const verify = () =>
  request(app.getHttpServer())
    .post('/organization/company-profile/verify')
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId)
    .send({ companyNumber: COMPANY_NUMBER })
    .expect(200);

const profiles = () =>
  app.get(OrganizationCompanyProfile.name, {
    strict: false,
  }) as typeof OrganizationCompanyProfile;

beforeAll(async () => {
  register = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        company_number: COMPANY_NUMBER,
        company_name: 'EXAMPLE TRADING LTD',
        company_status: 'active',
        type: 'ltd',
        date_of_creation: '2021-11-24',
        accounts: registerAccounts,
      }),
    );
  });
  await new Promise<void>((resolve) =>
    register.listen(0, '127.0.0.1', resolve),
  );

  process.env.BILLING_SERVICE_TOKEN = TOKEN;
  process.env.COMPANIES_HOUSE_API_KEY = 'test-key';
  process.env.COMPANIES_HOUSE_BASE_URL = `http://127.0.0.1:${(register.address() as AddressInfo).port}`;

  // Imported only now: config is read when the module is created.
  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();

  org = await createOnboardedOrg(app);
}, 300_000);

afterAll(async () => {
  await app?.close();
  await new Promise<void>((resolve) => register?.close(() => resolve()));
});

describe('Billing service: the last accounts type', () => {
  it('still answers as before for a company with no profile', async () => {
    const res = await billingProfile();

    expect(res.body).toEqual({
      organization_name: expect.any(String),
      found: false,
    });
  });

  it('says none for a verified company that has filed nothing', async () => {
    registerAccounts = {};
    await verify();

    const res = await billingProfile();

    expect(res.body.found).toBe(true);
    expect(res.body.last_accounts_type).toBe('none');
  });

  it("returns the register's type once the company has filed", async () => {
    registerAccounts = {
      last_accounts: { made_up_to: '2024-11-30', type: 'micro-entity' },
    };
    await verify();

    const res = await billingProfile();

    expect(res.body.last_accounts_type).toBe('micro-entity');
  });

  it('reads the register, not an override', async () => {
    await profiles()
      .query()
      .where({ tenantId: org.tenantId })
      .patch({ overrides: { lastAccountsType: 'dormant' } });

    const res = await billingProfile();

    expect(res.body.last_accounts_type).toBe('micro-entity');
  });

  it('does not say none for a stored profile nobody has refreshed yet', async () => {
    await profiles()
      .query()
      .where({ tenantId: org.tenantId })
      .patch({ lastAccountsType: null });

    const before = await billingProfile();

    expect(before.body.found).toBe(true);
    expect(before.body).not.toHaveProperty('last_accounts_type');

    await verify();

    const after = await billingProfile();

    expect(after.body.last_accounts_type).toBe('micro-entity');
  });
});

describe('The company profile by scope', () => {
  const companyProfile = (authorization: string) =>
    request(app.getHttpServer())
      .get('/organization/company-profile')
      .set('Authorization', authorization)
      .set('organization-id', org.organizationId)
      .expect(200);

  const keyWith = async (scopes: string[]) => {
    const res = await request(app.getHttpServer())
      .post('/api-keys/generate')
      .set('Authorization', org.authorization)
      .set('organization-id', org.organizationId)
      .send({ name: crypto.randomBytes(4).toString('hex'), scopes })
      .expect(201);
    return `Bearer ${res.body.key}`;
  };

  beforeAll(async () => {
    registerAccounts = {};
    await verify();
  });

  it('gives the signed-in user the company number', async () => {
    const res = await companyProfile(org.authorization);

    expect(res.body.effective.company_number).toBe(COMPANY_NUMBER);
    expect(res.body.verified.company_number).toBe(COMPANY_NUMBER);
  });

  it('keeps the company number from an app with only organization:read', async () => {
    const res = await companyProfile(await keyWith(['organization:read']));

    expect(res.body.effective.company_name).toBe('EXAMPLE TRADING LTD');
    expect(res.body.effective).not.toHaveProperty('company_number');
    expect(res.body.verified).not.toHaveProperty('company_number');
    expect(JSON.stringify(res.body)).not.toContain(COMPANY_NUMBER);
  });

  it('gives the company number to an app holding the tax identifiers scope too', async () => {
    const res = await companyProfile(
      await keyWith(['organization:read', 'company_tax_identifiers:read']),
    );

    expect(res.body.effective.company_number).toBe(COMPANY_NUMBER);
    expect(res.body.verified.company_number).toBe(COMPANY_NUMBER);
  });
});
