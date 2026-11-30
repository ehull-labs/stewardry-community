import * as path from 'path';
import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';

// Uploads are stored under the static folder, which main.ts sets up.
global.__static_dirname = path.join(__dirname, '../static');
jest.setTimeout(180_000);
// Claims add up in one set of books (one per month); a retry would claim again.
jest.retryTimes(0);

/*
 * Use of home: HMRC's flat monthly amount for working from home, worked out
 * from the hours worked at home that month (£10 for 25 to 50 hours, £18 for
 * 51 to 100, £26 for 101 or more; fewer than 25 gives no claim). One claim a
 * month, posted to the use of home account, changed only through its own
 * endpoint. Sole traders and partnerships only.
 */
let organizationId: string;
let accessToken: string;
let accountIds: Record<string, number>;

// The API sends dates as instants in the server's time zone; read them back
// as the calendar date they were saved on (the test shares that time zone).
const calendarDate = (value: string) => {
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);

const claimBody = (month: string, hours: number) => ({
  month,
  hours,
  paymentAccountId: accountIds['30005'],
  publish: true,
});

const claim = (month: string, hours: number) =>
  authed(api().post('/expenses/use-of-home')).send(claimBody(month, hours));

const expenseBody = (accountCode: string, paymentDate: string) => ({
  paymentDate,
  paymentAccountId: accountIds['30005'],
  referenceNo: faker.string.alphanumeric(10),
  publish: true,
  categories: [
    {
      index: 1,
      expenseAccountId: accountIds[accountCode],
      amount: 40,
      description: 'Household costs',
    },
  ],
});

const getExpense = async (id: number) =>
  (await authed(api().get(`/expenses/${id}`)).expect(200)).body;

const loadAccountIds = async () => {
  const res = await authed(api().get('/accounts')).expect(200);
  const accounts = res.body.accounts ?? res.body.data ?? res.body;
  return Object.fromEntries(accounts.map((a: any) => [a.code, a.id]));
};

describe('Use of home claims (e2e)', () => {
  beforeAll(async () => {
    const org = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader' },
    });
    organizationId = org.organizationId;
    accessToken = org.accessToken;
    accountIds = await loadAccountIds();
  }, 300_000);

  describe('a claim', () => {
    it.each([
      ['2025-01', 25, 10],
      ['2025-02', 50, 10],
      ['2025-03', 51, 18],
      ['2025-04', 100, 18],
      ['2025-05', 101, 26],
    ])(
      'for %s with %i hours is posted to the use of home account at £%i',
      async (month, hours, amount) => {
        const res = await claim(month, hours).expect(201);
        const expense = await getExpense(res.body.id);

        expect(expense.total_amount).toBe(amount);
        expect(expense.use_of_home_month).toBe(month);
        expect(expense.use_of_home_hours).toBe(hours);
        expect(expense.categories).toHaveLength(1);
        expect(expense.categories[0].expense_account_id).toBe(
          accountIds['40019'],
        );
      },
    );

    it('is dated the last day of the claim month', async () => {
      const res = await claim('2024-02', 30).expect(201);
      const expense = await getExpense(res.body.id);
      expect(calendarDate(expense.payment_date)).toBe('2024-02-29');
    });

    it('answers 400 with an explanation for fewer than 25 hours', async () => {
      const res = await claim('2025-06', 24).expect(400);
      expect(res.body.errors[0].type).toBe('USE_OF_HOME_TOO_FEW_HOURS');
      expect(res.body.errors[0].message).toMatch(/25 hours/);
    });

    it('answers 400 for more hours than a month has (744)', async () => {
      await claim('2019-03', 745).expect(400);
      await authed(api().get('/expenses/use-of-home/quote'))
        .query({ month: '2019-03', hours: 745 })
        .expect(400);

      const res = await claim('2019-03', 744).expect(201);
      await authed(api().put(`/expenses/use-of-home/${res.body.id}`))
        .send(claimBody('2019-03', 745))
        .expect(400);
    });
  });

  describe('a quote', () => {
    const quote = async (month: string, hours: number, expenseId?: number) =>
      (
        await authed(api().get('/expenses/use-of-home/quote'))
          .query({ month, hours, ...(expenseId ? { expenseId } : {}) })
          .expect(200)
      ).body;

    it('shows the amount for the hours before saving', async () => {
      expect(await quote('2023-01', 75)).toMatchObject({
        month: '2023-01',
        hours: 75,
        eligible: true,
        amount: 18,
        minimum_hours: 25,
        existing_claim_id: null,
      });
    });

    it('gives no amount under 25 hours', async () => {
      expect(await quote('2023-01', 10)).toMatchObject({
        eligible: false,
        amount: 0,
        minimum_hours: 25,
      });
    });

    it('names the claim already made for the month, unless it is the one being edited', async () => {
      const res = await claim('2023-02', 40).expect(201);
      expect((await quote('2023-02', 40)).existing_claim_id).toBe(res.body.id);
      expect((await quote('2023-02', 40, res.body.id)).existing_claim_id).toBe(
        null,
      );
    });
  });

  describe('the self-employment summary', () => {
    it('reports a claim within the premises costs box', async () => {
      // Tax year 2020-21 holds only this claim.
      await claim('2020-05', 60).expect(201);

      const res = await authed(api().get('/reports/self-employment-summary'))
        .query({
          fromDate: '2020-04-06',
          toDate: '2021-04-05',
          basis: 'accrual',
        })
        .expect(200);
      const premises = res.body.boxes.find(
        (b: any) => b.key === 'premises_costs',
      );
      expect(premises.amount).toBe(18);
      expect(premises.account_ids).toContain(accountIds['40019']);
    });
  });

  describe('one claim per calendar month', () => {
    it('refuses a second claim for the month, naming the first', async () => {
      const first = await claim('2025-07', 30).expect(201);

      const res = await claim('2025-07', 120).expect(400);
      expect(res.body.errors[0].type).toBe('USE_OF_HOME_MONTH_ALREADY_CLAIMED');
      expect(res.body.errors[0].payload.expenseId).toBe(first.body.id);
      expect(res.body.errors[0].message).toContain(`#${first.body.id}`);
      expect(res.body.errors[0].message).toContain('July 2025');
    });

    it('allows the next month', async () => {
      await claim('2025-08', 30).expect(201);
      await claim('2025-09', 30).expect(201);
    });
  });

  describe('editing a claim', () => {
    it('changes the hours and works the amount out again', async () => {
      const created = await claim('2025-10', 30).expect(201);

      await authed(api().put(`/expenses/use-of-home/${created.body.id}`))
        .send(claimBody('2025-10', 120))
        .expect(200);

      const expense = await getExpense(created.body.id);
      expect(expense.total_amount).toBe(26);
      expect(expense.use_of_home_hours).toBe(120);
      expect(expense.categories).toHaveLength(1);
    });

    it('moves the claim to another month', async () => {
      const created = await claim('2025-11', 30).expect(201);

      await authed(api().put(`/expenses/use-of-home/${created.body.id}`))
        .send(claimBody('2025-12', 30))
        .expect(200);

      const expense = await getExpense(created.body.id);
      expect(expense.use_of_home_month).toBe('2025-12');
      expect(calendarDate(expense.payment_date)).toBe('2025-12-31');
      // The month it left is free again.
      await claim('2025-11', 60).expect(201);
    });

    it('refuses to move the claim into a month already claimed', async () => {
      const first = await claim('2026-01', 30).expect(201);
      const second = await claim('2026-02', 30).expect(201);

      const res = await authed(
        api().put(`/expenses/use-of-home/${second.body.id}`),
      )
        .send(claimBody('2026-01', 30))
        .expect(400);
      expect(res.body.errors[0].payload.expenseId).toBe(first.body.id);
    });

    it('answers 400 for fewer than 25 hours', async () => {
      const created = await claim('2026-03', 30).expect(201);
      const res = await authed(
        api().put(`/expenses/use-of-home/${created.body.id}`),
      )
        .send(claimBody('2026-03', 5))
        .expect(400);
      expect(res.body.errors[0].type).toBe('USE_OF_HOME_TOO_FEW_HOURS');
    });

    it('refuses an expense that is not a use of home claim', async () => {
      const ordinary = await authed(api().post('/expenses'))
        .send(expenseBody('40011', '2026-03-10'))
        .expect(201);
      const res = await authed(
        api().put(`/expenses/use-of-home/${ordinary.body.id}`),
      )
        .send(claimBody('2026-04', 30))
        .expect(400);
      expect(res.body.errors[0].type).toBe('EXPENSE_IS_NOT_USE_OF_HOME_CLAIM');
    });
  });

  describe('actual household costs in a claimed month', () => {
    it('saves another expense to the use of home account with a warning', async () => {
      const first = await claim('2026-05', 30).expect(201);

      const res = await authed(api().post('/expenses'))
        .send(expenseBody('40019', '2026-05-14'))
        .expect(201);
      expect(res.body.id).toBeDefined();
      // A stable type and its payload, no wording: the webapp words it.
      // Successful responses are snake_cased.
      expect(res.body.warnings).toEqual([
        {
          type: 'USE_OF_HOME_ALREADY_CLAIMED',
          payload: { expense_id: first.body.id, month: '2026-05' },
        },
      ]);

      // And again when that expense is edited.
      const edited = await authed(api().put(`/expenses/${res.body.id}`))
        .send(expenseBody('40019', '2026-05-20'))
        .expect(200);
      expect(edited.body.warnings[0].type).toBe('USE_OF_HOME_ALREADY_CLAIMED');
    });

    it('gives no warning in a month without a claim, or on another account', async () => {
      await claim('2026-06', 30).expect(201);

      const unclaimed = await authed(api().post('/expenses'))
        .send(expenseBody('40019', '2026-07-14'))
        .expect(201);
      expect(unclaimed.body.warnings).toBeUndefined();

      const otherAccount = await authed(api().post('/expenses'))
        .send(expenseBody('40011', '2026-06-14'))
        .expect(201);
      expect(otherAccount.body.warnings).toBeUndefined();
    });
  });

  describe('the generic expense endpoints', () => {
    it.each([
      ['useOfHomeMonth', { useOfHomeMonth: '2026-08' }],
      ['useOfHomeHours', { useOfHomeHours: 60 }],
    ])('refuse the use of home field %s on create', async (_name, fields) => {
      const res = await authed(api().post('/expenses'))
        .send({ ...expenseBody('40019', '2026-08-01'), ...fields })
        .expect(400);
      expect(JSON.stringify(res.body)).toMatch(/use of home/i);
    });

    it('refuse the use of home fields on edit', async () => {
      const created = await authed(api().post('/expenses'))
        .send(expenseBody('40011', '2026-08-01'))
        .expect(201);
      const res = await authed(api().put(`/expenses/${created.body.id}`))
        .send({
          ...expenseBody('40011', '2026-08-01'),
          useOfHomeMonth: '2026-08',
          useOfHomeHours: 60,
        })
        .expect(400);
      expect(JSON.stringify(res.body)).toMatch(/use of home/i);
    });

    it('refuse to edit a use of home claim', async () => {
      const created = await claim('2026-09', 30).expect(201);
      const res = await authed(api().put(`/expenses/${created.body.id}`))
        .send(expenseBody('40019', '2026-09-30'))
        .expect(400);
      expect(res.body.errors[0].type).toBe('EXPENSE_IS_USE_OF_HOME_CLAIM');
      expect(res.body.errors[0].message).toMatch(/use of home dialog/i);

      expect((await getExpense(created.body.id)).total_amount).toBe(10);
    });
  });

  describe('the expense import', () => {
    it('refuses a sheet column mapped to a use of home field', async () => {
      const upload = await authed(api().post('/import/file'))
        .field('resource', 'Expense')
        .attach(
          'file',
          Buffer.from(
            'Payment Date,Payment Account,Expense Account,Amount,Hours\n' +
              '2026-10-10,Capital Introduced,Use of Home,26,120\n',
          ),
          'expenses.csv',
        )
        .expect(200);
      await authed(
        api().post(`/import/${upload.body.import.import_id}/mapping`),
      )
        .send({
          mapping: [
            { from: 'Payment Date', to: 'paymentDate' },
            { from: 'Payment Account', to: 'paymentAccountId' },
            {
              from: 'Expense Account',
              to: 'expenseAccountId',
              group: 'categories',
            },
            { from: 'Amount', to: 'amount', group: 'categories' },
            { from: 'Hours', to: 'useOfHomeHours' },
          ],
        })
        .expect(400);
    });
  });
});

describe.each(['limited_company', 'llp'])(
  'Use of home for a %s (e2e)',
  (businessType) => {
    beforeAll(async () => {
      const org = await createOnboardedOrg(app, { build: { businessType } });
      organizationId = org.organizationId;
      accessToken = org.accessToken;
      accountIds = await loadAccountIds();
    }, 300_000);

    it('is refused', async () => {
      const quote = await authed(api().get('/expenses/use-of-home/quote'))
        .query({ month: '2026-11', hours: 60 })
        .expect(403);
      expect(quote.body.errors[0].type).toBe('USE_OF_HOME_BUSINESS_TYPE');

      const res = await authed(api().post('/expenses/use-of-home'))
        .send({
          month: '2026-11',
          hours: 60,
          paymentAccountId: Object.values(accountIds)[0],
        })
        .expect(403);
      expect(res.body.errors[0].type).toBe('USE_OF_HOME_BUSINESS_TYPE');
    });
  },
);
