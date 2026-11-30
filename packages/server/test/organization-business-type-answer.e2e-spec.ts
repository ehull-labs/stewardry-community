import * as request from 'supertest';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { SystemKnexConnection } from '../src/modules/System/SystemDB/SystemDB.constants';

jest.setTimeout(600_000);

/*
 * An existing UK organisation without a business type is asked for it once,
 * on the dashboard, and answers through the organisation update. Answering
 * only sets the business type: the chart of accounts, VAT rates, financial
 * year and accounting basis stay exactly as they were (ADR 0005).
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const chartOfAccounts = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/accounts')).expect(200);
  const accounts = res.body.accounts ?? res.body.data ?? res.body;

  return accounts
    .map((a: any) => ({
      code: a.code,
      name: a.name,
      slug: a.slug,
      accountType: a.account_type ?? a.accountType,
      active: Boolean(a.active),
    }))
    .sort((a: any, b: any) => String(a.code).localeCompare(String(b.code)));
};

const taxRates = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/tax-rates')).expect(200);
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

const accountingBasis = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/settings')).expect(200);
  const settings = res.body.settings ?? res.body.data ?? res.body;

  return settings.find(
    (s: any) => s.group === 'organization' && s.key === 'accounting_basis',
  )?.value;
};

const currentMetadata = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/organization/current')).expect(200);
  return res.body.metadata;
};

/** The metadata that answering must leave alone: all but the business type. */
const otherMetadata = (metadata: Record<string, unknown>) => {
  const rest = { ...metadata };
  delete rest.business_type;
  delete rest.updated_at;
  return rest;
};

/**
 * A GB organisation as it was before business types existed: built, then its
 * business type cleared the way the backfill leaves one without a company
 * number.
 */
const existingOrganisationWithoutBusinessType = async () => {
  const org = await createOnboardedOrg(app);
  const systemKnex = app.get(SystemKnexConnection, { strict: false });
  await systemKnex('tenants_metadata')
    .where('tenant_id', org.tenantId)
    .update({ business_type: null });
  return org;
};

describe('Answering the business type question (e2e)', () => {
  describe.each([
    { answer: 'sole_trader', basis: 'accrual' },
    { answer: 'partnership', basis: 'accrual' },
    { answer: 'limited_company', basis: 'cash' },
    { answer: 'llp', basis: 'cash' },
  ])('an existing organisation that answers $answer', ({ answer, basis }) => {
    let org: OnboardedOrg;
    let before: {
      accounts: unknown[];
      rates: unknown[];
      basis: unknown;
      metadata: Record<string, unknown>;
    };

    beforeAll(async () => {
      org = await existingOrganisationWithoutBusinessType();

      // The basis the organisation chose for itself, against the grain of
      // what a new organisation of this type would start with.
      await as(org, api().put('/settings'))
        .send({
          options: [
            { group: 'organization', key: 'accounting_basis', value: basis },
          ],
        })
        .expect(200);

      before = {
        accounts: await chartOfAccounts(org),
        rates: await taxRates(org),
        basis: await accountingBasis(org),
        metadata: await currentMetadata(org),
      };
    });

    it('starts without a business type', () => {
      expect(before.metadata.business_type ?? null).toBeNull();
      expect(before.basis).toBe(basis);
    });

    it('sets the business type through the organisation update', async () => {
      await as(org, api().put('/organization'))
        .send({ businessType: answer })
        .expect(200);

      expect((await currentMetadata(org)).business_type).toBe(answer);
    });

    it('leaves the chart of accounts as it was', async () => {
      expect(before.accounts.length).toBeGreaterThan(0);
      expect(await chartOfAccounts(org)).toEqual(before.accounts);
    });

    it('leaves the VAT rates as they were', async () => {
      expect(await taxRates(org)).toEqual(before.rates);
    });

    it('leaves the accounting basis as it was', async () => {
      expect(await accountingBasis(org)).toBe(basis);
    });

    it('leaves the financial year and every other detail as they were', async () => {
      const after = await currentMetadata(org);

      expect(after.fiscal_year).toBe('april');
      expect(otherMetadata(after)).toEqual(otherMetadata(before.metadata));
    });
  });
});
