import request = require('supertest');
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  buildBody,
  createOnboardedOrg,
  OnboardedOrg,
  waitForOrganizationBuild,
} from './_utils/org';

jest.setTimeout(300_000);

/*
 * A financial year starts on a month and a day (GLOSSARY.md, "Financial
 * year"). An organisation built without choosing one takes the default for
 * its business type: 6 April for a sole trader or partnership, the day after
 * the Companies House accounting reference date for a verified limited
 * company or LLP. Anyone else chooses the month, and the day is the 1st
 * unless they say otherwise.
 */
const COMPANY_NUMBER = '13766118';

let app: INestApplication;
let register: Server;

const api = () => request(app.getHttpServer());
const as = (
  org: Pick<OnboardedOrg, 'organizationId' | 'authorization'>,
  req: request.Test,
) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const currentMetadata = async (
  org: Pick<OnboardedOrg, 'organizationId' | 'authorization'>,
) => {
  const res = await as(org, api().get('/organization/current')).expect(200);
  return res.body.metadata;
};

const financialYearStart = async (
  org: Pick<OnboardedOrg, 'organizationId' | 'authorization'>,
) => {
  const metadata = await currentMetadata(org);
  return {
    month: metadata.fiscal_year,
    day: metadata.fiscal_year_start_day,
  };
};

/** Builds a signed-up organisation and waits for it. */
const build = async (org: OnboardedOrg, body: Record<string, unknown>) => {
  const res = await as(org, api().post('/organization/build'))
    .send(body)
    .expect(200);
  await waitForOrganizationBuild(app, org, String(res.body.data.job_id));
};

beforeAll(async () => {
  // A stand-in Companies House register: the year ends on 30 June.
  register = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        company_number: COMPANY_NUMBER,
        company_name: 'EXAMPLE TRADING LTD',
        company_status: 'active',
        type: 'ltd',
        date_of_creation: '2021-11-24',
        accounts: { accounting_reference_date: { day: '30', month: '06' } },
      }),
    );
  });
  await new Promise<void>((resolve) =>
    register.listen(0, '127.0.0.1', resolve),
  );
  process.env.COMPANIES_HOUSE_API_KEY = 'test-key';
  process.env.COMPANIES_HOUSE_BASE_URL = `http://127.0.0.1:${(register.address() as AddressInfo).port}`;

  // Imported only now: config is read when the module is created.
  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();
}, 300_000);

afterAll(async () => {
  await app?.close();
  await new Promise<void>((resolve) => register?.close(() => resolve()));
});

describe('Financial year start (e2e)', () => {
  describe('the setup defaults per business type', () => {
    it('starts a new sole trader on 6 April', async () => {
      const org = await createOnboardedOrg(app, {
        build: { businessType: 'sole_trader', fiscalYear: undefined },
      });

      expect(await financialYearStart(org)).toEqual({ month: 'april', day: 6 });
    });

    it('starts a new sole trader on 1 April when that is chosen', async () => {
      const org = await createOnboardedOrg(app, {
        build: {
          businessType: 'sole_trader',
          fiscalYear: 'april',
          fiscalYearStartDay: 1,
        },
      });

      expect(await financialYearStart(org)).toEqual({ month: 'april', day: 1 });
    });

    it('starts a new partnership workspace on 6 April', async () => {
      const owner = await createOnboardedOrg(app);
      const created = await as(owner, api().post('/workspaces'))
        .send(
          buildBody({
            name: faker.company.name(),
            businessType: 'partnership',
            fiscalYear: undefined,
          }),
        )
        .expect(200);
      await waitForOrganizationBuild(app, owner, created.body.job_id, {
        path: '/workspaces/build',
      });
      const workspace = {
        organizationId: created.body.organization_id,
        authorization: owner.authorization,
      };

      expect(await financialYearStart(workspace)).toEqual({
        month: 'april',
        day: 6,
      });
    });

    it('starts a verified company the day after its Companies House year end', async () => {
      const org = await createOnboardedOrg(app, { skipBuild: true });
      await as(org, api().post('/organization/company-profile/verify'))
        .send({ companyNumber: COMPANY_NUMBER })
        .expect(200);

      await build(
        org,
        buildBody({
          businessType: 'limited_company',
          companyNumber: COMPANY_NUMBER,
          fiscalYear: undefined,
        }),
      );

      expect(await financialYearStart(org)).toEqual({ month: 'july', day: 1 });
    });

    it('asks a company that has not verified for the month', async () => {
      const org = await createOnboardedOrg(app, { skipBuild: true });

      const res = await as(org, api().post('/organization/build')).send(
        buildBody({ businessType: 'limited_company', fiscalYear: undefined }),
      );

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/fiscal.?year/i);
    });

    it('rejects a start day the month does not have', async () => {
      const org = await createOnboardedOrg(app, { skipBuild: true });

      const res = await as(org, api().post('/organization/build')).send(
        buildBody({ fiscalYear: 'april', fiscalYearStartDay: 31 }),
      );

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/fiscal.?year.?start.?day/i);
    });
  });

  describe('a company that chooses its month', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { businessType: 'limited_company', fiscalYear: 'october' },
      });
    });

    it('starts on the 1st of the month it chose', async () => {
      expect(await financialYearStart(org)).toEqual({
        month: 'october',
        day: 1,
      });
    });

    it('can start on any day through the organisation update', async () => {
      await as(org, api().put('/organization'))
        .send({ fiscalYear: 'january', fiscalYearStartDay: 15 })
        .expect(200);

      expect(await financialYearStart(org)).toEqual({
        month: 'january',
        day: 15,
      });
    });

    it('rejects a start day the month does not have', async () => {
      await as(org, api().put('/organization'))
        .send({ fiscalYear: 'april', fiscalYearStartDay: 30 })
        .expect(200);

      const res = await as(org, api().put('/organization')).send({
        fiscalYearStartDay: 31,
      });
      expect(res.status).toBe(400);

      const moved = await as(org, api().put('/organization')).send({
        fiscalYear: 'february',
      });
      expect(moved.status).toBe(400);

      expect(await financialYearStart(org)).toEqual({
        month: 'april',
        day: 30,
      });
    });

    it('gives the dashboard the start day', async () => {
      const res = await as(org, api().get('/dashboard/summary')).expect(200);

      expect(res.body.fiscal_year_start_month).toBe(4);
      expect(res.body.fiscal_year_start_day).toBe(30);
    });
  });
});
