import * as request from 'supertest';
import type { Knex } from 'knex';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import {
  inTenantDatabase,
  rerunTenantMigration,
} from './_utils/tenant-migrations';

const BACKFILL_MIGRATION = '20261120173947_backfill_seeded_tax_categories';

jest.setTimeout(900_000);

/*
 * Existing sole traders and partnerships get the default tax category on
 * their seeded accounts from a tenant migration (#95). Each case builds an
 * organisation, makes it look like it did before tax categories existed,
 * runs the backfill again the way the organisation build runs migrations
 * (told its business type by the runner) and reads the accounts back
 * through the API.
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const inTenant = <T>(org: OnboardedOrg, work: (knex: Knex) => Promise<T>) =>
  inTenantDatabase(org.organizationId, work);

/** How an organisation built before tax categories looks: none set. */
const clearTaxCategories = (org: OnboardedOrg) =>
  inTenant(org, (knex) => knex('accounts').update({ tax_category: null }));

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
      amount: a.amount,
      taxCategory: a.tax_category ?? null,
    }))
    .sort((a: any, b: any) => a.id - b.id);
};

const byCode = (accounts: any[], code: string) =>
  accounts.find((a) => a.code === code);

const withoutTaxCategory = (accounts: any[]) =>
  accounts.map(({ taxCategory: _taxCategory, ...rest }) => rest);

/** Puts money through Rent and Sales so the balances have something to keep. */
const postJournal = async (org: OnboardedOrg, accounts: any[]) => {
  const cash = accounts.find((a) => a.accountType === 'cash');
  await as(org, api().post('/manual-journals'))
    .send({
      date: '2026-05-01',
      reference: faker.string.uuid(),
      journalNumber: faker.string.uuid(),
      publish: true,
      entries: [
        { index: 1, debit: 500, credit: 0, accountId: cash.id },
        {
          index: 2,
          debit: 0,
          credit: 500,
          accountId: byCode(accounts, '50002').id,
        },
        {
          index: 3,
          debit: 120,
          credit: 0,
          accountId: byCode(accounts, '40004').id,
        },
        { index: 4, debit: 0, credit: 120, accountId: cash.id },
      ],
    })
    .expect(201);
};

const editAccount = async (
  org: OnboardedOrg,
  account: any,
  changes: Record<string, unknown>,
) => {
  const res = await as(org, api().put(`/accounts/${account.id}`)).send({
    name: account.name,
    code: account.code,
    accountType: account.accountType,
    ...changes,
  });
  if (res.status !== 200) {
    throw new Error(`Edit failed (${res.status}): ${JSON.stringify(res.body)}`);
  }
};

describe('Tax category backfill (e2e)', () => {
  describe.each([['sole_trader'], ['partnership']])(
    'an existing %s',
    (type) => {
      let org: OnboardedOrg;
      let before: any[];
      let after: any[];
      let ownAccountId: number;

      beforeAll(async () => {
        org = await createOnboardedOrg(app, { build: { businessType: type } });
        await clearTaxCategories(org);
        const seeded = await accountsOf(org);
        await postJournal(org, seeded);

        // An older chart's account whose type differs from today's seed; the
        // API never lets an account's type change, so it is set directly.
        await inTenant(org, (knex) =>
          knex('accounts')
            .where('id', byCode(seeded, '40006').id)
            .update({ account_type: 'other-expense' }),
        );
        // The owner's own choices, made before the backfill runs.
        await editAccount(org, byCode(seeded, '40003'), {
          taxCategory: 'other_expenses',
        });
        const own = await as(org, api().post('/accounts'))
          .send({
            name: `Window cleaning ${faker.string.alphanumeric(6)}`,
            accountType: 'expense',
          })
          .expect(201);
        ownAccountId = own.body.id;

        before = await accountsOf(org);
        await runBackfill(org);
        after = await accountsOf(org);
      });

      it('gives the seeded accounts their default tax categories', () => {
        expect(byCode(after, '50001').taxCategory).toBe('turnover');
        expect(byCode(after, '50002').taxCategory).toBe('turnover');
        expect(byCode(after, '50004').taxCategory).toBe(
          'other_business_income',
        );
        expect(byCode(after, '40002').taxCategory).toBe('cost_of_goods');
        expect(byCode(after, '40004').taxCategory).toBe('premises_costs');
        expect(byCode(after, '40007').taxCategory).toBe('depreciation');
        expect(byCode(after, '40011').taxCategory).toBe('other_expenses');
        expect(byCode(after, '40019').taxCategory).toBe('use_of_home');
      });

      it('keeps a tax category the owner already set', () => {
        expect(byCode(after, '40003').taxCategory).toBe('other_expenses');
      });

      it('leaves a seeded account whose type no longer matches the seed alone', () => {
        expect(byCode(after, '40006').accountType).toBe('other-expense');
        expect(byCode(after, '40006').taxCategory).toBeNull();
      });

      it('leaves an account the owner added alone', () => {
        expect(after.find((a) => a.id === ownAccountId).taxCategory).toBeNull();
      });

      it('adds no accounts, removes none and changes no balances', () => {
        expect(withoutTaxCategory(after)).toEqual(withoutTaxCategory(before));
        expect(byCode(after, '40004').amount).toBe(120);
      });

      it('changes nothing when it runs again', async () => {
        await runBackfill(org);
        expect(await accountsOf(org)).toEqual(after);
      });
    },
  );

  describe.each([['limited_company'], ['llp']])('an existing %s', (type) => {
    it('is unchanged', async () => {
      const org = await createOnboardedOrg(app, {
        build: { businessType: type },
      });
      await clearTaxCategories(org);
      const before = await accountsOf(org);

      await runBackfill(org);

      const after = await accountsOf(org);
      expect(after).toEqual(before);
      expect(after.filter((a: any) => a.taxCategory)).toEqual([]);
    });
  });
});
