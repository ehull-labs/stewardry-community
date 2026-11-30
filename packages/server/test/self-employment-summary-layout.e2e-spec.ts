import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { taxYearOf } from '../src/utils/tax-year';

jest.setTimeout(600_000);
jest.retryTimes(0);

/*
 * The self-employment summary's layouts: HMRC's short self-employment pages
 * (SA103S) are suggested when turnover for the tax year the period is in,
 * from its 6 April to its 5 April or today if earlier, is under £90,000, the
 * full pages (SA103F) otherwise, whatever part of the year the period covers. The short layout's boxes are sums of full
 * boxes, and the summary names the full boxes behind each.
 */
const api = () => request(app.getHttpServer());
const authed = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

describe('Self-employment summary layouts (e2e)', () => {
  let soleTrader: OnboardedOrg;
  let bank: number;
  let sales: number;

  const summary = (query: Record<string, string>) =>
    authed(soleTrader, api().get('/reports/self-employment-summary')).query(
      query,
    );

  const sell = (date: string, amount: number) =>
    authed(soleTrader, api().post('/manual-journals'))
      .send({
        date,
        reference: faker.string.uuid(),
        journalNumber: faker.string.uuid(),
        publish: true,
        entries: [
          { index: 1, debit: amount, credit: 0, accountId: bank },
          { index: 2, debit: 0, credit: amount, accountId: sales },
        ],
      })
      .expect(201);

  // 2023-24 turnover £89,999.99; 2024-25 turnover exactly £90,000.
  beforeAll(async () => {
    soleTrader = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader' },
    });
    const accounts = await authed(soleTrader, api().get('/accounts')).expect(
      200,
    );
    const list = accounts.body.accounts ?? accounts.body.data ?? accounts.body;
    bank = list.find((a: any) => a.code === '10001').id;
    sales = (
      await authed(soleTrader, api().post('/accounts'))
        .send({
          name: `Sales ${faker.string.alphanumeric(6)}`,
          accountType: 'income',
          taxCategory: 'turnover',
        })
        .expect(201)
    ).body.id;

    await sell('2023-05-01', 89_000);
    await sell('2024-03-01', 999.99);
    await sell('2024-06-01', 90_000);
  }, 600_000);

  it('suggests the short layout when turnover is under £90,000', async () => {
    const res = await summary({
      fromDate: '2023-04-06',
      toDate: '2024-04-05',
    }).expect(200);

    expect(res.body.turnover).toBe(89_999.99);
    expect(res.body.suggested_layout).toBe('short');
  });

  it('suggests the full layout when turnover is £90,000', async () => {
    const res = await summary({
      fromDate: '2024-04-06',
      toDate: '2025-04-05',
    }).expect(200);

    expect(res.body.turnover).toBe(90_000);
    expect(res.body.suggested_layout).toBe('full');
  });

  it('suggests the full layout for a quarter of a year whose turnover is £90,000', async () => {
    const res = await summary({
      fromDate: '2024-07-06',
      toDate: '2024-10-05',
    }).expect(200);

    expect(res.body.turnover).toBe(0);
    expect(res.body.suggested_layout).toBe('full');
  });

  it('counts the tax year only as far as today', async () => {
    // Sales dated after today, in the tax year of that date.
    const later = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    await sell(later, 95_000);

    const res = await summary({
      fromDate: taxYearOf(later).start,
      toDate: later,
    }).expect(200);

    expect(res.body.turnover).toBe(95_000);
    expect(res.body.suggested_layout).toBe('short');
  });

  it('suggests the short layout for a period with no turnover', async () => {
    const res = await summary({
      fromDate: '2025-04-06',
      toDate: '2025-05-05',
    }).expect(200);

    expect(res.body.suggested_layout).toBe('short');
  });

  it("names the full boxes behind each of the short layout's boxes", async () => {
    const res = await summary({
      fromDate: '2023-04-06',
      toDate: '2024-04-05',
    }).expect(200);

    expect(res.body.short_layout).toEqual([
      { key: 'turnover', kind: 'income', boxes: ['turnover'] },
      {
        key: 'other_business_income',
        kind: 'income',
        boxes: ['other_business_income'],
      },
      { key: 'cost_of_goods', kind: 'expense', boxes: ['cost_of_goods'] },
      { key: 'travel', kind: 'expense', boxes: ['travel'] },
      { key: 'staff_costs', kind: 'expense', boxes: ['staff_costs'] },
      { key: 'premises_costs', kind: 'expense', boxes: ['premises_costs'] },
      { key: 'repairs', kind: 'expense', boxes: ['repairs'] },
      {
        key: 'professional_fees',
        kind: 'expense',
        boxes: ['professional_fees'],
      },
      {
        key: 'interest_and_financial_charges',
        kind: 'expense',
        boxes: ['interest', 'financial_charges'],
      },
      { key: 'office_costs', kind: 'expense', boxes: ['office_costs'] },
      {
        key: 'other_expenses',
        kind: 'expense',
        boxes: [
          'construction_subcontractors',
          'advertising',
          'bad_debts',
          'depreciation',
          'other_expenses',
        ],
      },
    ]);
  });
});
