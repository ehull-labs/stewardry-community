import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(600_000);
// The tests share one set of books and edit documents back and forth; a
// retry would replay an edit out of order.
jest.retryTimes(0);

/*
 * The Self Assessment period summary API: the self-employment summary for a
 * period within one tax year, as an installed app reads it with an API key
 * holding `self_assessment:read`, with the number of source transactions
 * behind the figures and a hash of those records.
 */
const api = () => request(app.getHttpServer());
const authed = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const accountsByCode = async (org: OnboardedOrg) => {
  const res = await authed(org, api().get('/accounts')).expect(200);
  const accounts = res.body.accounts ?? res.body.data ?? res.body;
  return Object.fromEntries(accounts.map((a: any) => [a.code, a.id]));
};

const createAccount = async (
  org: OnboardedOrg,
  accountType: string,
  taxCategory?: string,
  businessUse: { businessUsePercent?: number } = {},
) => {
  const res = await authed(org, api().post('/accounts'))
    .send({
      name: `${faker.finance.accountName()} ${faker.string.alphanumeric(6)}`,
      accountType,
      ...(taxCategory ? { taxCategory } : {}),
      ...businessUse,
    })
    .expect(201);
  return res.body.id as number;
};

const keyWith = async (org: OnboardedOrg, scopes: string[]) => {
  const res = await authed(org, api().post('/api-keys/generate'))
    .send({ name: faker.string.alphanumeric(8), scopes })
    .expect(201);
  return res.body.key as string;
};

const periodSummary = (
  org: OnboardedOrg,
  key: string,
  query: Record<string, string> = {},
) =>
  api()
    .get('/self-assessment/period-summary')
    .query(query)
    .set('organization-id', org.organizationId)
    .set('Authorization', `Bearer ${key}`);

describe('Self Assessment period summary API (e2e)', () => {
  let soleTrader: OnboardedOrg;
  let key: string;
  let bank: number;

  beforeAll(async () => {
    soleTrader = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader' },
    });
    bank = (await accountsByCode(soleTrader))['10001'];
    key = await keyWith(soleTrader, ['self_assessment:read']);
  }, 600_000);

  const expenseBody = (
    paymentDate: string,
    categories: Array<Record<string, unknown>>,
  ) => ({
    paymentAccountId: bank,
    paymentDate,
    referenceNo: 'SA-PERIOD',
    publish: true,
    categories: categories.map((c, i) => ({ index: i + 1, ...c })),
  });

  const createExpense = async (body: Record<string, unknown>) =>
    (await authed(soleTrader, api().post('/expenses')).send(body).expect(201))
      .body.id as number;

  const editExpense = (id: number, body: Record<string, unknown>) =>
    authed(soleTrader, api().put(`/expenses/${id}`))
      .send(body)
      .expect(200);

  /*
   * 2024-25: office costs 40 and travel 15 (at 60% business use: 9
   * allowable, 6 disallowable) on one expense, 25 to an uncategorised
   * expense account on another.
   */
  describe('access and figures', () => {
    const period = { fromDate: '2024-04-06', toDate: '2025-04-05' };

    beforeAll(async () => {
      const office = await createAccount(soleTrader, 'expense', 'office_costs');
      const travel = await createAccount(soleTrader, 'expense', 'travel', {
        businessUsePercent: 60,
      });
      const loose = await createAccount(soleTrader, 'expense');
      await createExpense(
        expenseBody('2024-06-01', [
          { expenseAccountId: office, amount: 40 },
          { expenseAccountId: travel, amount: 15 },
        ]),
      );
      await createExpense(
        expenseBody('2024-07-01', [{ expenseAccountId: loose, amount: 25 }]),
      );
    });

    it('answers 403 to a key without self_assessment:read', async () => {
      const reportsKey = await keyWith(soleTrader, ['reports:read']);
      await periodSummary(soleTrader, reportsKey, period).expect(403);
    });

    it('gives a key with self_assessment:read the same figures as the report', async () => {
      const res = await periodSummary(soleTrader, key, period).expect(200);
      const report = await authed(
        soleTrader,
        api().get('/reports/self-employment-summary'),
      )
        .query(period)
        .expect(200);

      expect(res.body).toMatchObject({
        from_date: report.body.from_date,
        to_date: report.body.to_date,
        basis: report.body.basis,
        currency_code: report.body.currency_code,
        turnover: report.body.turnover,
        boxes: report.body.boxes,
        uncategorised: report.body.uncategorised,
      });
      expect(
        res.body.boxes.find((b: any) => b.key === 'office_costs').amount,
      ).toBe(40);
      expect(res.body.uncategorised).toHaveLength(1);
      expect(res.body.uncategorised[0].amount).toBe(25);
    });

    it("gives each box's allowable and disallowable totals", async () => {
      const res = await periodSummary(soleTrader, key, period).expect(200);
      const box = (k: string) => res.body.boxes.find((b: any) => b.key === k);

      expect(box('office_costs')).toMatchObject({
        amount: 40,
        allowable: 40,
        disallowable: 0,
      });
      expect(box('travel')).toMatchObject({
        amount: 15,
        allowable: 9,
        disallowable: 6,
      });
    });

    it('counts the transactions behind the box and uncategorised totals', async () => {
      const res = await periodSummary(soleTrader, key, period).expect(200);

      expect(res.body.transaction_count).toBe(2);
      expect(res.body.digital_record_hash).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  describe('period and business type', () => {
    it('answers 400 to a period across two tax years', async () => {
      const res = await periodSummary(soleTrader, key, {
        fromDate: '2025-04-05',
        toDate: '2025-04-06',
      }).expect(400);
      expect(res.body.errors[0].type).toBe(
        'self_employment_summary_period_crosses_tax_years',
      );
    });

    it.each(['limited_company', 'llp'])(
      'refuses a %s',
      async (businessType) => {
        const org = await createOnboardedOrg(app, { build: { businessType } });
        const orgKey = await keyWith(org, ['self_assessment:read']);
        const res = await periodSummary(org, orgKey).expect(403);
        expect(res.body.errors[0].type).toBe(
          'self_employment_summary_not_for_business_type',
        );
      },
    );
  });

  /*
   * 2023-24: an expense of 30 to office costs and 12 to travel, and an
   * invoice of 500 to turnover, unpaid, so read on accrual basis.
   */
  describe('digital-record hash', () => {
    const period = {
      fromDate: '2023-04-06',
      toDate: '2024-04-05',
      basis: 'accrual',
    };
    let office: number;
    let travel: number;
    let expenseId: number;
    let original: Record<string, unknown>;
    let originalHash: string;

    const hash = async () =>
      (await periodSummary(soleTrader, key, period).expect(200)).body
        .digital_record_hash as string;

    beforeAll(async () => {
      office = await createAccount(soleTrader, 'expense', 'office_costs');
      travel = await createAccount(soleTrader, 'expense', 'travel');
      const sales = await createAccount(soleTrader, 'income', 'turnover');
      original = expenseBody('2023-06-01', [
        { expenseAccountId: office, amount: 30 },
        { expenseAccountId: travel, amount: 12 },
      ]);
      expenseId = await createExpense(original);

      const customer = await authed(soleTrader, api().post('/customers'))
        .send({
          displayName: faker.company.name(),
          customerType: 'business',
          currencyCode: 'GBP',
        })
        .expect(201);
      const item = await authed(soleTrader, api().post('/items'))
        .send({
          name: `Service ${faker.string.alphanumeric(8)}`,
          type: 'service',
          sellable: true,
          sellAccountId: sales,
        })
        .expect(201);
      await authed(soleTrader, api().post('/sale-invoices'))
        .send({
          customerId: customer.body.id,
          invoiceDate: '2023-07-01',
          dueDate: '2023-07-01',
          delivered: true,
          entries: [
            {
              index: 1,
              itemId: parseInt(item.body.id, 10),
              quantity: 1,
              rate: 500,
            },
          ],
        })
        .expect(201);

      originalHash = await hash();
    });

    it('counts an expense split over two accounts as one transaction', async () => {
      const res = await periodSummary(soleTrader, key, period).expect(200);
      expect(res.body.transaction_count).toBe(2);
    });

    it('is the same on repeated calls with unchanged books', async () => {
      expect(await hash()).toBe(originalHash);
    });

    it('is the same after a transaction is re-saved unchanged', async () => {
      await editExpense(expenseId, original);
      expect(await hash()).toBe(originalHash);
    });

    it.each([
      [
        'amount',
        () =>
          expenseBody('2023-06-01', [
            { expenseAccountId: office, amount: 30.01 },
            { expenseAccountId: travel, amount: 12 },
          ]),
      ],
      [
        'date',
        () =>
          expenseBody('2023-06-02', [
            { expenseAccountId: office, amount: 30 },
            { expenseAccountId: travel, amount: 12 },
          ]),
      ],
      [
        'account',
        () =>
          expenseBody('2023-06-01', [
            { expenseAccountId: travel, amount: 30 },
            { expenseAccountId: office, amount: 12 },
          ]),
      ],
    ])(
      "changes when a contributing transaction's %s changes, and changes back with it",
      async (_field, changed) => {
        await editExpense(expenseId, changed());
        expect(await hash()).not.toBe(originalHash);

        await editExpense(expenseId, original);
        expect(await hash()).toBe(originalHash);
      },
    );

    /** Changes the office costs account, keeping its name, code and type. */
    const editOffice = async (changes: Record<string, unknown>) => {
      const account = (
        await authed(soleTrader, api().get(`/accounts/${office}`)).expect(200)
      ).body;
      await authed(soleTrader, api().put(`/accounts/${office}`))
        .send({
          name: account.name,
          code: account.code,
          accountType: account.account_type,
          ...changes,
        })
        .expect(200);
    };

    it('is the same after a contributing account is re-saved unchanged', async () => {
      await editOffice({
        taxCategory: 'office_costs',
        businessUsePercent: 100,
        disallowable: false,
      });
      expect(await hash()).toBe(originalHash);
    });

    it.each([
      ['tax category', { taxCategory: 'other_expenses' }],
      ['business use percentage', { businessUsePercent: 70 }],
      ['disallowable switch', { disallowable: true }],
    ])(
      "changes when a contributing account's %s changes, and changes back with it",
      async (_field, changes) => {
        await editOffice(changes);
        expect(await hash()).not.toBe(originalHash);

        await editOffice({
          taxCategory: 'office_costs',
          businessUsePercent: 100,
          disallowable: false,
        });
        expect(await hash()).toBe(originalHash);
      },
    );
  });
});
