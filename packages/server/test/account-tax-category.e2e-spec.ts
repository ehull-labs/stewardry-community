import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(600_000);

/*
 * A tax category is the SA103F box an account reports in. Sole traders and
 * partnerships can set one on income and expense accounts; limited companies
 * and LLPs cannot. Each business type gets its own organisation.
 */
const api = () => request(app.getHttpServer());
const authed = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const accountBody = (overrides: Record<string, unknown>) => ({
  name: `${faker.finance.accountName()} ${Date.now()}-${faker.string.alphanumeric(4)}`,
  ...overrides,
});

const createAccount = (org: OnboardedOrg, body: Record<string, unknown>) =>
  authed(org, api().post('/accounts')).send(accountBody(body));

const getAccount = async (org: OnboardedOrg, id: number) =>
  (await authed(org, api().get(`/accounts/${id}`)).expect(200)).body;

const errorTypes = (res: request.Response) =>
  (res.body.errors ?? []).map((e: any) => e.type);

describe('Account tax category (e2e)', () => {
  let soleTrader: OnboardedOrg;
  let partnership: OnboardedOrg;
  let limitedCompany: OnboardedOrg;
  let llp: OnboardedOrg;

  beforeAll(async () => {
    soleTrader = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader' },
    });
    partnership = await createOnboardedOrg(app, {
      build: { businessType: 'partnership' },
    });
    limitedCompany = await createOnboardedOrg(app, {
      build: { businessType: 'limited_company' },
    });
    llp = await createOnboardedOrg(app, { build: { businessType: 'llp' } });
  });

  describe('a sole trader', () => {
    it('sets an expense category on an expense account and reads it back', async () => {
      const res = await createAccount(soleTrader, {
        accountType: 'expense',
        taxCategory: 'travel',
      }).expect(201);

      const account = await getAccount(soleTrader, res.body.id);
      expect(account.tax_category).toBe('travel');
    });

    it('sets an income category on an income and an other income account', async () => {
      const income = await createAccount(soleTrader, {
        accountType: 'income',
        taxCategory: 'turnover',
      }).expect(201);
      const otherIncome = await createAccount(soleTrader, {
        accountType: 'other-income',
        taxCategory: 'other_business_income',
      }).expect(201);

      expect((await getAccount(soleTrader, income.body.id)).tax_category).toBe(
        'turnover',
      );
      expect(
        (await getAccount(soleTrader, otherIncome.body.id)).tax_category,
      ).toBe('other_business_income');
    });

    it('sets expense categories on cost of sales and other expense accounts', async () => {
      const costOfSales = await createAccount(soleTrader, {
        accountType: 'cost-of-goods-sold',
        taxCategory: 'cost_of_goods',
      }).expect(201);
      const otherExpense = await createAccount(soleTrader, {
        accountType: 'other-expense',
        taxCategory: 'use_of_home',
      }).expect(201);

      expect(
        (await getAccount(soleTrader, costOfSales.body.id)).tax_category,
      ).toBe('cost_of_goods');
      expect(
        (await getAccount(soleTrader, otherExpense.body.id)).tax_category,
      ).toBe('use_of_home');
    });

    it('leaves the tax category empty when none is given', async () => {
      const res = await createAccount(soleTrader, {
        accountType: 'expense',
      }).expect(201);

      expect((await getAccount(soleTrader, res.body.id)).tax_category).toBe(
        null,
      );
    });

    it('returns the tax category in the accounts list', async () => {
      const res = await createAccount(soleTrader, {
        accountType: 'expense',
        taxCategory: 'office_costs',
      }).expect(201);

      const list = await authed(soleTrader, api().get('/accounts')).expect(200);
      const accounts = list.body.accounts ?? list.body.data ?? list.body;
      const listed = accounts.find((a: any) => a.id === res.body.id);
      expect(listed.tax_category).toBe('office_costs');
    });

    it('refuses an income category on an expense account', async () => {
      const res = await createAccount(soleTrader, {
        accountType: 'expense',
        taxCategory: 'turnover',
      }).expect(400);

      expect(errorTypes(res)).toContain('tax_category_not_for_account_type');
    });

    it('refuses an expense category on an income account', async () => {
      const res = await createAccount(soleTrader, {
        accountType: 'income',
        taxCategory: 'travel',
      }).expect(400);

      expect(errorTypes(res)).toContain('tax_category_not_for_account_type');
    });

    it('refuses a tax category on a balance sheet account', async () => {
      const res = await createAccount(soleTrader, {
        accountType: 'cash',
        taxCategory: 'travel',
      }).expect(400);

      expect(errorTypes(res)).toContain('tax_category_not_for_account_type');
    });

    it('refuses a tax category that is not one of the boxes', async () => {
      await createAccount(soleTrader, {
        accountType: 'expense',
        taxCategory: 'holiday',
      }).expect(400);
    });

    it('changes the tax category when editing an account', async () => {
      const body = accountBody({
        accountType: 'expense',
        taxCategory: 'travel',
      });
      const created = await authed(soleTrader, api().post('/accounts'))
        .send(body)
        .expect(201);

      await authed(soleTrader, api().put(`/accounts/${created.body.id}`))
        .send({ ...body, taxCategory: 'repairs' })
        .expect(200);
      expect((await getAccount(soleTrader, created.body.id)).tax_category).toBe(
        'repairs',
      );
    });

    it('keeps the tax category when an edit leaves it out', async () => {
      const body = accountBody({ accountType: 'expense' });
      const created = await authed(soleTrader, api().post('/accounts'))
        .send({ ...body, taxCategory: 'advertising' })
        .expect(201);

      await authed(soleTrader, api().put(`/accounts/${created.body.id}`))
        .send({ ...body, description: 'Flyers' })
        .expect(200);
      expect((await getAccount(soleTrader, created.body.id)).tax_category).toBe(
        'advertising',
      );
    });

    it('clears the tax category when an edit sends null', async () => {
      const body = accountBody({ accountType: 'expense' });
      const created = await authed(soleTrader, api().post('/accounts'))
        .send({ ...body, taxCategory: 'interest' })
        .expect(201);

      await authed(soleTrader, api().put(`/accounts/${created.body.id}`))
        .send({ ...body, taxCategory: null })
        .expect(200);
      expect((await getAccount(soleTrader, created.body.id)).tax_category).toBe(
        null,
      );
    });

    it('refuses an edit to a category of the wrong kind', async () => {
      const body = accountBody({ accountType: 'income' });
      const created = await authed(soleTrader, api().post('/accounts'))
        .send({ ...body, taxCategory: 'turnover' })
        .expect(201);

      const res = await authed(
        soleTrader,
        api().put(`/accounts/${created.body.id}`),
      )
        .send({ ...body, taxCategory: 'bad_debts' })
        .expect(400);
      expect(errorTypes(res)).toContain('tax_category_not_for_account_type');
    });
  });

  describe('a partnership', () => {
    it('sets and changes a tax category like a sole trader', async () => {
      const body = accountBody({ accountType: 'expense' });
      const created = await authed(partnership, api().post('/accounts'))
        .send({ ...body, taxCategory: 'professional_fees' })
        .expect(201);
      expect(
        (await getAccount(partnership, created.body.id)).tax_category,
      ).toBe('professional_fees');

      await authed(partnership, api().put(`/accounts/${created.body.id}`))
        .send({ ...body, taxCategory: 'financial_charges' })
        .expect(200);
      expect(
        (await getAccount(partnership, created.body.id)).tax_category,
      ).toBe('financial_charges');
    });

    it('refuses an expense category on an income account', async () => {
      const res = await createAccount(partnership, {
        accountType: 'income',
        taxCategory: 'staff_costs',
      }).expect(400);

      expect(errorTypes(res)).toContain('tax_category_not_for_account_type');
    });

    // Last in this block: it changes the partnership's business type.
    it('shows no tax category once it becomes a limited company', async () => {
      const created = await createAccount(partnership, {
        accountType: 'expense',
        taxCategory: 'bad_debts',
      }).expect(201);

      await authed(partnership, api().put('/organization'))
        .send({ businessType: 'limited_company' })
        .expect(200);

      expect(
        (await getAccount(partnership, created.body.id)).tax_category,
      ).toBe(null);
    });
  });

  describe.each([
    ['a limited company', () => limitedCompany],
    ['an LLP', () => llp],
  ])('%s', (_name, org) => {
    it('cannot set a tax category on a new account', async () => {
      const res = await createAccount(org(), {
        accountType: 'expense',
        taxCategory: 'travel',
      }).expect(400);

      expect(errorTypes(res)).toContain('tax_category_not_for_business_type');
    });

    it('cannot set a tax category when editing an account', async () => {
      const body = accountBody({ accountType: 'expense' });
      const created = await authed(org(), api().post('/accounts'))
        .send(body)
        .expect(201);

      const res = await authed(org(), api().put(`/accounts/${created.body.id}`))
        .send({ ...body, taxCategory: 'travel' })
        .expect(400);
      expect(errorTypes(res)).toContain('tax_category_not_for_business_type');
    });

    it('creates and edits accounts as before, with no tax category', async () => {
      const body = accountBody({ accountType: 'expense' });
      const created = await authed(org(), api().post('/accounts'))
        .send({ ...body, taxCategory: null })
        .expect(201);
      await authed(org(), api().put(`/accounts/${created.body.id}`))
        .send({ ...body, description: 'Office' })
        .expect(200);

      expect((await getAccount(org(), created.body.id)).tax_category).toBe(
        null,
      );
    });
  });
});
