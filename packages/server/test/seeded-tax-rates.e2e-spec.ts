import * as request from 'supertest';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(600_000);

/*
 * The tax rates a new organisation starts with depend on its location, so
 * each case builds its own organisation.
 */
const seededTaxRates = async (org: OnboardedOrg) => {
  const res = await request(app.getHttpServer())
    .get('/tax-rates')
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization)
    .expect(200);
  const rates = res.body.data ?? res.body;

  return rates
    .map((r: any) => ({
      code: r.code,
      name: r.name,
      rate: Number(r.rate),
      active: Boolean(r.active),
    }))
    .sort((a: any, b: any) => a.code.localeCompare(b.code));
};

describe('Seeded tax rates (e2e)', () => {
  it('a new GB organisation starts with the five UK VAT rates', async () => {
    const org = await createOnboardedOrg(app);

    expect(await seededTaxRates(org)).toEqual([
      { code: 'VAT-EXEMPT', name: 'Exempt', rate: 0, active: true },
      {
        code: 'VAT-OUTSIDE-SCOPE',
        name: 'Outside the scope of VAT',
        rate: 0,
        active: true,
      },
      { code: 'VAT-REDUCED', name: 'Reduced rate', rate: 5, active: true },
      { code: 'VAT-STANDARD', name: 'Standard rate', rate: 20, active: true },
      { code: 'VAT-ZERO', name: 'Zero rate', rate: 0, active: true },
    ]);
  });

  it('a new organisation outside GB starts with the generic tax rates', async () => {
    const org = await createOnboardedOrg(app, {
      build: {
        baseCurrency: 'USD',
        location: 'US',
        fiscalYear: 'january',
        timezone: 'America/New_York',
      },
    });

    expect(await seededTaxRates(org)).toEqual([
      { code: 'TAX-EXEMPT', name: 'Tax Exempt', rate: 0, active: true },
      {
        code: 'TAX-IMPORTS',
        name: 'Sales Tax on Imports',
        rate: 0,
        active: true,
      },
      {
        code: 'TAX-PURCHASES',
        name: 'Tax on Purchases',
        rate: 0,
        active: true,
      },
      { code: 'TAX-SALES', name: 'Tax on Sales', rate: 0, active: true },
    ]);
  });
});
