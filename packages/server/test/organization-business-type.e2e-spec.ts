import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import {
  createOnboardedOrg,
  OnboardedOrg,
  waitForOrganizationBuild,
} from './_utils/org';
import { SystemKnexConnection } from '../src/modules/System/SystemDB/SystemDB.constants';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  backfillBusinessType,
} = require('../src/database/system/migrations/20261119120000_add_business_type_to_tenants_metadata_table');

jest.setTimeout(300_000);

/*
 * Every UK organisation has a business type: sole trader, partnership,
 * limited company or LLP. Building a GB organisation requires one; an
 * organisation outside Great Britain has none.
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const gbBuild = {
  name: 'Jane Smith',
  baseCurrency: 'GBP',
  location: 'GB',
  language: 'en',
  fiscalYear: 'april',
  timezone: 'Europe/London',
};

const currentMetadata = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/organization/current')).expect(200);
  return res.body.metadata;
};

describe('Organisation business type (e2e)', () => {
  describe('building an organisation', () => {
    let unbuilt: OnboardedOrg;

    beforeAll(async () => {
      unbuilt = await createOnboardedOrg(app, { skipBuild: true });
    });

    it('requires a business type for a GB organisation', async () => {
      const res = await as(unbuilt, api().post('/organization/build')).send(
        gbBuild,
      );

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/business.?type/i);
    });

    it('rejects a business type that is not one of the four', async () => {
      const res = await as(unbuilt, api().post('/organization/build')).send({
        ...gbBuild,
        businessType: 'charity',
      });

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/business.?type/i);
    });

    it('rejects a business type for an organisation outside Great Britain', async () => {
      const res = await as(unbuilt, api().post('/organization/build')).send({
        ...gbBuild,
        baseCurrency: 'USD',
        location: 'US',
        timezone: 'US/Central',
        businessType: 'sole_trader',
      });

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/business.?type/i);
    });

    it('rejects a UTR that is not 10 digits', async () => {
      const res = await as(unbuilt, api().post('/organization/build')).send({
        ...gbBuild,
        businessType: 'sole_trader',
        utr: '12345',
      });

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/utr/i);
    });
  });

  describe('a sole trader', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: {
          name: 'Jane Smith',
          businessType: 'sole_trader',
          tradingName: 'Smith Plumbing',
          utr: '12345 67890',
        },
      });
    });

    it('reads back its business type, trading name and UTR', async () => {
      const metadata = await currentMetadata(org);

      expect(metadata.business_type).toBe('sole_trader');
      expect(metadata.trading_name).toBe('Smith Plumbing');
      expect(metadata.name).toBe('Jane Smith');
      expect(metadata.utr).toBe('1234567890');
    });

    it('shows an app with only organization:read its business type and trading name', async () => {
      const generated = await as(org, api().post('/api-keys/generate'))
        .send({
          name: faker.string.alphanumeric(8),
          scopes: ['organization:read'],
        })
        .expect(201);
      const res = await api()
        .get('/organization/current')
        .set('organization-id', org.organizationId)
        .set('Authorization', `Bearer ${generated.body.key}`)
        .expect(200);

      expect(res.body.metadata.business_type).toBe('sole_trader');
      expect(res.body.metadata.trading_name).toBe('Smith Plumbing');
      expect(res.body.metadata).not.toHaveProperty('utr');
    });
  });

  describe.each(['partnership', 'llp', 'limited_company'])('a %s', (type) => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, { build: { businessType: type } });
    });

    it('reads back its business type, with no trading name', async () => {
      const metadata = await currentMetadata(org);

      expect(metadata.business_type).toBe(type);
      expect(metadata.trading_name ?? null).toBeNull();
    });
  });

  describe('an organisation outside Great Britain', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: {
          baseCurrency: 'USD',
          location: 'US',
          timezone: 'US/Central',
          tradingName: 'Acme Trading',
        },
      });
    });

    it('builds without a business type, keeping its trading name', async () => {
      const metadata = await currentMetadata(org);

      expect(metadata.business_type ?? null).toBeNull();
      expect(metadata.trading_name).toBe('Acme Trading');
    });

    it('cannot be given a business type', async () => {
      const res = await as(org, api().put('/organization')).send({
        businessType: 'sole_trader',
      });

      expect(res.status).toBe(400);
      expect((await currentMetadata(org)).business_type ?? null).toBeNull();
    });
  });

  describe('updating a GB organisation', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app);
    });

    it('changes the business type and trading name', async () => {
      await as(org, api().put('/organization'))
        .send({ businessType: 'sole_trader', tradingName: 'Smith Plumbing' })
        .expect(200);

      const metadata = await currentMetadata(org);
      expect(metadata.business_type).toBe('sole_trader');
      expect(metadata.trading_name).toBe('Smith Plumbing');
    });

    it('clears the trading name when it is sent blank', async () => {
      await as(org, api().put('/organization'))
        .send({ tradingName: '' })
        .expect(200);

      expect((await currentMetadata(org)).trading_name ?? null).toBeNull();
    });

    it('stores a UTR without its spaces', async () => {
      await as(org, api().put('/organization'))
        .send({ utr: '98765 43210' })
        .expect(200);

      expect((await currentMetadata(org)).utr).toBe('9876543210');
    });

    it('rejects a UTR that is not 10 digits', async () => {
      const res = await as(org, api().put('/organization')).send({
        utr: '98765432101',
      });

      expect(res.status).toBe(400);
      expect((await currentMetadata(org)).utr).toBe('9876543210');
    });

    describe('with a UTR stored before UTRs were checked', () => {
      const LEGACY_UTR = 'UTR 12/345';

      beforeAll(async () => {
        const systemKnex = app.get(SystemKnexConnection, { strict: false });
        await systemKnex('tenants_metadata')
          .where('tenant_id', org.tenantId)
          .update({ utr: LEGACY_UTR });
      });

      it('saves other changes while it sends the stored UTR back unchanged', async () => {
        await as(org, api().put('/organization'))
          .send({ utr: LEGACY_UTR, tradingName: 'Smith Heating' })
          .expect(200);

        const metadata = await currentMetadata(org);
        expect(metadata.trading_name).toBe('Smith Heating');
        expect(metadata.utr).toBe(LEGACY_UTR);
      });

      it('rejects a changed UTR that is not 10 digits', async () => {
        const res = await as(org, api().put('/organization')).send({
          utr: 'UTR 12/346',
        });

        expect(res.status).toBe(400);
        expect(JSON.stringify(res.body)).toMatch(/utr/i);
        expect((await currentMetadata(org)).utr).toBe(LEGACY_UTR);
      });

      it('takes a changed UTR of 10 digits', async () => {
        await as(org, api().put('/organization'))
          .send({ utr: '11111 22222' })
          .expect(200);

        expect((await currentMetadata(org)).utr).toBe('1111122222');
      });
    });

    it('rejects a business type that is not one of the four', async () => {
      const res = await as(org, api().put('/organization')).send({
        businessType: 'charity',
      });

      expect(res.status).toBe(400);
      expect((await currentMetadata(org)).business_type).toBe('sole_trader');
    });
  });

  describe('creating a workspace', () => {
    let owner: OnboardedOrg;

    beforeAll(async () => {
      owner = await createOnboardedOrg(app);
    });

    it('requires a business type for a GB workspace', async () => {
      const res = await as(owner, api().post('/workspaces')).send({
        ...gbBuild,
        name: faker.company.name(),
      });

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/business.?type/i);
    });

    it('builds a GB workspace with the business type it is given', async () => {
      const created = await as(owner, api().post('/workspaces'))
        .send({
          ...gbBuild,
          name: faker.company.name(),
          businessType: 'partnership',
          tradingName: 'Smith & Jones',
        })
        .expect(200);
      const workspace = {
        organizationId: created.body.organization_id,
        authorization: owner.authorization,
      };
      await waitForOrganizationBuild(app, owner, created.body.job_id, {
        path: '/workspaces/build',
      });

      const res = await api()
        .get('/organization/current')
        .set('organization-id', workspace.organizationId)
        .set('Authorization', workspace.authorization)
        .expect(200);
      expect(res.body.metadata.business_type).toBe('partnership');
      expect(res.body.metadata.trading_name).toBe('Smith & Jones');
    });
  });

  describe('the backfill of existing organisations', () => {
    let withCompanyNumber: OnboardedOrg;
    let withoutCompanyNumber: OnboardedOrg;
    let systemKnex: any;

    /**
     * Puts the organisation back as it was before business types existed,
     * with the given location and company number, and runs the backfill.
     */
    const backfilled = async (
      org: OnboardedOrg,
      location: string,
      companyNumber: string | null,
    ) => {
      await systemKnex('tenants_metadata')
        .where('tenant_id', org.tenantId)
        .update({
          business_type: null,
          location,
          company_number: companyNumber,
        });
      await backfillBusinessType(systemKnex);

      const res = await as(org, api().get('/organization/current')).expect(200);
      return res.body.metadata.business_type ?? null;
    };

    beforeAll(async () => {
      withCompanyNumber = await createOnboardedOrg(app, {
        build: { companyNumber: '13766118' },
      });
      withoutCompanyNumber = await createOnboardedOrg(app);
      systemKnex = app.get(SystemKnexConnection, { strict: false });
    });

    it('makes a GB organisation with a company number a limited company', async () => {
      expect(await backfilled(withCompanyNumber, 'GB', '13766118')).toBe(
        'limited_company',
      );
    });

    it.each(['OC123456', 'SO301234', 'NC001234', 'oc123456'])(
      'makes a GB organisation with the LLP company number %s an LLP',
      async (companyNumber) => {
        expect(await backfilled(withCompanyNumber, 'GB', companyNumber)).toBe(
          'llp',
        );
      },
    );

    it('makes a GB organisation with a Scottish company number a limited company', async () => {
      expect(await backfilled(withCompanyNumber, 'GB', 'SC123456')).toBe(
        'limited_company',
      );
    });

    it('leaves an organisation outside GB with a company number with no business type', async () => {
      expect(await backfilled(withCompanyNumber, 'US', '13766118')).toBeNull();
    });

    it('leaves a GB organisation without a company number with no business type', async () => {
      expect(await backfilled(withoutCompanyNumber, 'GB', null)).toBeNull();
    });

    it('leaves a GB organisation with a blank company number with no business type', async () => {
      expect(await backfilled(withoutCompanyNumber, 'GB', '')).toBeNull();
    });
  });
});
