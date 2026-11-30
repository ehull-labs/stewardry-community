import * as request from 'supertest';
import type { Knex } from 'knex';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import {
  inTenantDatabase,
  rerunTenantMigration,
} from './_utils/tenant-migrations';

const BACKFILL_MIGRATION =
  '20261120184621_backfill_seeded_disallowable_accounts';

jest.setTimeout(900_000);

/*
 * Depreciation is disallowable in a sole trader's or partnership's chart:
 * HMRC replaces it with capital allowances. New charts start that way, and a
 * tenant migration marks existing organisations' seeded Depreciation account
 * (#97). Each backfill case makes an organisation look like it did before
 * disallowable existed, runs the migration again the way the organisation
 * build runs it, and reads
 * the accounts back through the API.
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const inTenant = <T>(org: OnboardedOrg, work: (knex: Knex) => Promise<T>) =>
  inTenantDatabase(org.organizationId, work);

/** How an organisation built before disallowable existed looks. */
const clearDisallowable = (org: OnboardedOrg) =>
  inTenant(org, (knex) => knex('accounts').update({ disallowable: false }));

const runBackfill = (org: OnboardedOrg) =>
  rerunTenantMigration(app, org.organizationId, BACKFILL_MIGRATION);

const accountsOf = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/accounts')).expect(200);
  const accounts = res.body.accounts ?? res.body.data ?? res.body;

  return accounts
    .map((a: any) => ({
      id: a.id,
      name: a.name,
      code: a.code,
      accountType: a.account_type,
      taxCategory: a.tax_category,
      disallowable: a.disallowable,
    }))
    .sort((a: any, b: any) => a.id - b.id);
};

const byCode = (accounts: any[], code: string) =>
  accounts.find((a) => a.code === code);

const disallowableCodes = (accounts: any[]) =>
  accounts.filter((a) => a.disallowable).map((a) => a.code);

describe('Seeded disallowable accounts (e2e)', () => {
  describe.each([['sole_trader'], ['partnership']])('a %s', (type) => {
    it('starts with Depreciation disallowable and nothing else', async () => {
      const org = await createOnboardedOrg(app, {
        build: { businessType: type },
      });
      expect(disallowableCodes(await accountsOf(org))).toEqual(['40007']);
    });

    describe('built before disallowable existed', () => {
      let org: OnboardedOrg;
      let before: any[];
      let after: any[];

      beforeAll(async () => {
        org = await createOnboardedOrg(app, { build: { businessType: type } });
        await clearDisallowable(org);
        before = await accountsOf(org);
        await runBackfill(org);
        after = await accountsOf(org);
      });

      it('marks its seeded Depreciation account disallowable and nothing else', () => {
        expect(disallowableCodes(before)).toEqual([]);
        expect(disallowableCodes(after)).toEqual(['40007']);
      });

      it('adds no accounts and changes nothing else on them', () => {
        const strip = (accounts: any[]) =>
          accounts.map(({ disallowable: _d, ...rest }) => rest);
        expect(strip(after)).toEqual(strip(before));
      });

      it('changes nothing when it runs again', async () => {
        await runBackfill(org);
        expect(await accountsOf(org)).toEqual(after);
      });
    });

    it('leaves a Depreciation account the user re-categorised alone', async () => {
      const org = await createOnboardedOrg(app, {
        build: { businessType: type },
      });
      await clearDisallowable(org);
      const depreciation = byCode(await accountsOf(org), '40007');
      await as(org, api().put(`/accounts/${depreciation.id}`))
        .send({
          name: depreciation.name,
          code: depreciation.code,
          accountType: depreciation.accountType,
          taxCategory: 'other_expenses',
        })
        .expect(200);

      await runBackfill(org);

      expect(byCode(await accountsOf(org), '40007').disallowable).toBe(false);
    });
  });

  describe.each([['limited_company'], ['llp']])('a %s', (type) => {
    it('has no disallowable accounts, before or after the backfill', async () => {
      const org = await createOnboardedOrg(app, {
        build: { businessType: type },
      });
      expect(disallowableCodes(await accountsOf(org))).toEqual([]);

      await runBackfill(org);
      expect(disallowableCodes(await accountsOf(org))).toEqual([]);
    });
  });
});
