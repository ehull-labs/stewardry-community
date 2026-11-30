import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(300_000);

/*
 * The dashboard's year is this financial year so far, from the financial
 * year's real start date, the same period a report opens on (GLOSSARY.md,
 * "Financial year"). The summary is always for today, so the start is the one
 * the current financial year began on: on 19 November 2026 a 6 April year
 * began on 2026-04-06, so entries go on 2026-04-05 and 2026-04-06, and on
 * 2025-04-05 and 2025-04-06 for last year's same stretch.
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization)
    .set('Accept', 'application/json');

const pad = (value: number) => String(value).padStart(2, '0');

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** The calendar year the current financial year started in. */
const startYear = (month: number, day: number) => {
  const year = Number(today().slice(0, 4));
  return today() >= `${year}-${pad(month)}-${pad(day)}` ? year : year - 1;
};

const accountOfType = async (org: OnboardedOrg, types: string[]) => {
  const res = await as(org, api().get('/accounts')).expect(200);
  const list = res.body.accounts ?? res.body;
  const account = list.find((a) =>
    types.includes(a.account_type ?? a.accountType),
  );
  expect(account).toBeDefined();
  return account.id;
};

/** Income and an expense on one date, each through the cash account. */
const postIncomeAndExpense = async (
  org: OnboardedOrg,
  date: string,
  income: number,
  expense: number,
) => {
  const cash = await accountOfType(org, ['cash', 'bank']);
  const incomeAccount = await accountOfType(org, ['income']);
  const expenseAccount = await accountOfType(org, ['expense']);

  await as(org, api().post('/manual-journals'))
    .send({
      date,
      reference: faker.string.uuid(),
      journalNumber: faker.string.uuid(),
      publish: true,
      entries: [
        { index: 1, debit: income, credit: 0, accountId: cash },
        { index: 2, debit: 0, credit: income, accountId: incomeAccount },
        { index: 3, debit: expense, credit: 0, accountId: expenseAccount },
        { index: 4, debit: 0, credit: expense, accountId: cash },
      ],
    })
    .expect(201);
};

/** A period as the API sends it, snake-cased, read back in camelCase. */
const period = (raw: Record<string, number | string>) => ({
  fromDate: raw.from_date,
  toDate: raw.to_date,
  income: raw.income,
  expenses: raw.expenses,
  netProfit: raw.net_profit,
});

/** The dashboard's financial year to date and last year's same stretch. */
const financialYearToDate = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/dashboard/summary')).expect(200);
  const raw = res.body.financial_year_to_date;
  return { ...period(raw), previous: period(raw.previous) };
};

const reportDefaultPeriod = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/reports/profit-loss-sheet')).expect(
    200,
  );
  return {
    fromDate: String(res.body.query.from_date).slice(0, 10),
    toDate: String(res.body.query.to_date).slice(0, 10),
  };
};

describe('Dashboard financial year (e2e)', () => {
  describe('a sole trader whose financial year starts on 6 April', () => {
    let org: OnboardedOrg;
    let year: number;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { businessType: 'sole_trader', fiscalYear: undefined },
      });
      year = startYear(4, 6);
      await postIncomeAndExpense(org, `${year - 1}-04-05`, 10, 4);
      await postIncomeAndExpense(org, `${year - 1}-04-06`, 20, 8);
      await postIncomeAndExpense(org, `${year}-04-05`, 100, 40);
      await postIncomeAndExpense(org, `${year}-04-06`, 250, 70);
    });

    it('counts the year to date from 6 April, not 1 April', async () => {
      expect(await financialYearToDate(org)).toMatchObject({
        fromDate: `${year}-04-06`,
        toDate: today(),
        income: 250,
        expenses: 70,
        netProfit: 180,
      });
    });

    it('compares with last financial year from its own 6 April', async () => {
      const { previous } = await financialYearToDate(org);

      expect(previous).toMatchObject({
        fromDate: `${year - 1}-04-06`,
        income: 20,
        expenses: 8,
        netProfit: 12,
      });
    });

    it('covers the period a report opens on', async () => {
      const { fromDate, toDate } = await financialYearToDate(org);

      expect({ fromDate, toDate }).toEqual(await reportDefaultPeriod(org));
    });
  });

  describe('a company whose financial year starts on 1 January', () => {
    let org: OnboardedOrg;
    let year: number;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { businessType: 'limited_company', fiscalYear: 'january' },
      });
      year = startYear(1, 1);
      await postIncomeAndExpense(org, `${year - 1}-12-31`, 100, 40);
      await postIncomeAndExpense(org, `${year}-01-01`, 250, 70);
    });

    it('counts the calendar year to date, as the reports do', async () => {
      const yearToDate = await financialYearToDate(org);

      expect(yearToDate).toMatchObject({
        fromDate: `${year}-01-01`,
        toDate: today(),
        income: 250,
        expenses: 70,
        netProfit: 180,
      });
      const { fromDate, toDate } = yearToDate;
      expect({ fromDate, toDate }).toEqual(await reportDefaultPeriod(org));
    });
  });
});
