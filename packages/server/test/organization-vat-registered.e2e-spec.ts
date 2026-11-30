import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { SystemKnexConnection } from '../src/modules/System/SystemDB/SystemDB.constants';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
  backfillVatRegistered,
} = require('../src/database/system/migrations/20261119130000_add_vat_registered_to_tenants_metadata_table');

jest.setTimeout(300_000);

/*
 * A business says whether it is VAT registered, as its own yes or no. The VAT
 * number stays optional: a business can be registered before HMRC issues it.
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const currentMetadata = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/organization/current')).expect(200);
  return res.body.metadata;
};

describe('Organisation VAT registered (e2e)', () => {
  describe('building an organisation', () => {
    it('is VAT registered without a VAT number when it says so', async () => {
      const org = await createOnboardedOrg(app, {
        build: { businessType: 'sole_trader', vatRegistered: true },
      });
      const metadata = await currentMetadata(org);

      expect(metadata.vat_registered).toBe(true);
      expect(metadata.vat_number ?? null).toBeNull();
    });

    it('is not VAT registered when it does not say', async () => {
      const org = await createOnboardedOrg(app);

      expect((await currentMetadata(org)).vat_registered).toBe(false);
    });

    it('is VAT registered when it gives a VAT number', async () => {
      const org = await createOnboardedOrg(app, {
        build: { vatNumber: 'GB123456789' },
      });

      expect((await currentMetadata(org)).vat_registered).toBe(true);
    });

    it('rejects a VAT registered that is not a yes or no', async () => {
      const unbuilt = await createOnboardedOrg(app, { skipBuild: true });
      const res = await as(unbuilt, api().post('/organization/build')).send({
        name: 'Jane Smith',
        baseCurrency: 'GBP',
        location: 'GB',
        language: 'en',
        fiscalYear: 'april',
        timezone: 'Europe/London',
        businessType: 'sole_trader',
        vatRegistered: 'maybe',
      });

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/vat.?registered/i);
    });
  });

  describe('updating an organisation', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app);
    });

    it('turns VAT registered on without a VAT number', async () => {
      await as(org, api().put('/organization'))
        .send({ vatRegistered: true })
        .expect(200);

      const metadata = await currentMetadata(org);
      expect(metadata.vat_registered).toBe(true);
      expect(metadata.vat_number ?? null).toBeNull();
    });

    it('keeps VAT registered when other details change', async () => {
      await as(org, api().put('/organization'))
        .send({ tradingName: 'Smith Plumbing' })
        .expect(200);

      expect((await currentMetadata(org)).vat_registered).toBe(true);
    });

    it('turns VAT registered off, keeping the VAT number', async () => {
      await as(org, api().put('/organization'))
        .send({ vatNumber: 'GB123456789' })
        .expect(200);
      await as(org, api().put('/organization'))
        .send({ vatRegistered: false })
        .expect(200);

      const metadata = await currentMetadata(org);
      expect(metadata.vat_registered).toBe(false);
      expect(metadata.vat_number).toBe('GB123456789');
    });

    it('rejects a VAT registered that is not a yes or no', async () => {
      const res = await as(org, api().put('/organization')).send({
        vatRegistered: 'maybe',
      });

      expect(res.status).toBe(400);
      expect((await currentMetadata(org)).vat_registered).toBe(false);
    });

    it('shows an app with only organization:read whether it is VAT registered', async () => {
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

      expect(res.body.metadata.vat_registered).toBe(false);
      expect(res.body.metadata).not.toHaveProperty('vat_number');
    });
  });

  describe('turning VAT registered off', () => {
    let org: OnboardedOrg;
    let invoiceId: number;

    const readInvoice = async () => {
      const res = await as(
        org,
        api().get(`/sale-invoices/${invoiceId}`),
      ).expect(200);
      return res.body.data ?? res.body;
    };

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { vatRegistered: true },
      });
      const rate = await as(org, api().post('/tax-rates'))
        .send({
          name: 'VAT 20%',
          rate: 20,
          code: faker.string.alphanumeric(8),
          active: true,
        })
        .expect(201);
      const customer = await as(org, api().post('/customers'))
        .send({
          displayName: 'VAT Customer',
          customerType: 'business',
          currencyCode: 'GBP',
        })
        .expect(201);
      const accounts = await as(org, api().get('/accounts')).expect(200);
      const incomeAccount = (accounts.body.accounts ?? accounts.body).find(
        (a: any) => a.account_type === 'income',
      );
      const item = await as(org, api().post('/items'))
        .send({
          name: 'Consulting',
          type: 'service',
          sellable: true,
          sellAccountId: incomeAccount.id,
        })
        .expect(201);
      const invoice = await as(org, api().post('/sale-invoices'))
        .send({
          customerId: customer.body.id,
          invoiceDate: '2026-11-01',
          dueDate: '2026-11-30',
          delivered: true,
          entries: [
            {
              index: 1,
              itemId: parseInt(item.body.id, 10),
              quantity: 1,
              rate: 100,
              taxRateId: rate.body.id,
            },
          ],
        })
        .expect(201);
      invoiceId = invoice.body.id;
    });

    it('leaves the tax on a saved invoice unchanged', async () => {
      const before = await readInvoice();
      expect(before.tax_amount_withheld).toBe(20);
      expect(before.total).toBe(120);

      await as(org, api().put('/organization'))
        .send({ vatRegistered: false })
        .expect(200);

      const after = await readInvoice();
      expect(after.tax_amount_withheld).toBe(20);
      expect(after.total).toBe(120);
      expect(after.entries[0].tax_rate_id).toBe(before.entries[0].tax_rate_id);
    });
  });

  describe('the backfill of existing organisations', () => {
    let org: OnboardedOrg;
    let systemKnex: any;

    /**
     * Puts the organisation back as it was before VAT registered existed,
     * with the given VAT registration, and runs the backfill.
     */
    const backfilled = async (registration: {
      vat_number?: string | null;
      vat_scheme?: string | null;
      vat_quarter_pattern?: string | null;
    }) => {
      await systemKnex('tenants_metadata')
        .where('tenant_id', org.tenantId)
        .update({
          vat_registered: false,
          vat_number: null,
          vat_scheme: null,
          vat_quarter_pattern: null,
          ...registration,
        });
      await backfillVatRegistered(systemKnex);

      return (await currentMetadata(org)).vat_registered;
    };

    beforeAll(async () => {
      org = await createOnboardedOrg(app);
      systemKnex = app.get(SystemKnexConnection, { strict: false });
    });

    it('makes an organisation with a VAT number VAT registered', async () => {
      expect(await backfilled({ vat_number: 'GB123456789' })).toBe(true);
    });

    it('makes an organisation with only a VAT scheme VAT registered', async () => {
      expect(await backfilled({ vat_scheme: 'flat_rate' })).toBe(true);
    });

    it('makes an organisation with only VAT quarters VAT registered', async () => {
      expect(await backfilled({ vat_quarter_pattern: 'mar_jun_sep_dec' })).toBe(
        true,
      );
    });

    it('leaves an organisation without any VAT registration not VAT registered', async () => {
      expect(await backfilled({})).toBe(false);
    });

    it('leaves an organisation with only blank VAT details not VAT registered', async () => {
      expect(
        await backfilled({
          vat_number: '',
          vat_scheme: '',
          vat_quarter_pattern: '',
        }),
      ).toBe(false);
    });
  });
});
