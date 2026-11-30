import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(600_000);
// The books are built once in beforeAll; a retry would post them again.
jest.retryTimes(0);

/*
 * Drill-down from the self-employment summary to the General Ledger: the
 * General Ledger filtered to a box's accounts, the summary's period and its
 * basis totals the same as the box. The same holds for each uncategorised
 * account. The General Ledger also lists a filtered account's sub-accounts,
 * so where one of those is summed elsewhere the figure has no drill-down.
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
  parentAccountId?: number,
) => {
  const res = await authed(org, api().post('/accounts'))
    .send({
      name: `${faker.finance.accountName()} ${faker.string.alphanumeric(6)}`,
      accountType,
      ...(taxCategory ? { taxCategory } : {}),
      ...(parentAccountId ? { parentAccountId } : {}),
    })
    .expect(201);
  return res.body.id as number;
};

type Basis = 'cash' | 'accrual';
interface Drilldown {
  fromDate: string;
  toDate: string;
  basis: Basis;
  accountIds: number[];
}

/**
 * The General Ledger's total for a drill-down: the sum of every transaction
 * it lists, signed by each account's normal side.
 */
const generalLedgerTotal = async (org: OnboardedOrg, drilldown: Drilldown) => {
  const search = new URLSearchParams({
    fromDate: drilldown.fromDate,
    toDate: drilldown.toDate,
    basis: drilldown.basis,
  });
  drilldown.accountIds.forEach((id) =>
    search.append('accountsIds[]', String(id)),
  );
  const res = await authed(
    org,
    api().get(`/reports/general-ledger?${search.toString()}`),
  ).expect(200);

  const nodes: any[] = [];
  const walk = (list: any[]) =>
    (list ?? []).forEach((node) => {
      nodes.push(node);
      walk(node.children);
    });
  walk(res.body.data);

  // Every account it lists, sub-accounts included, as a reader would add up.
  const pence = nodes
    .flatMap((node) => node.transactions ?? [])
    .reduce((sum, t) => sum + Math.round(t.amount * 100), 0);
  return pence / 100;
};

describe('Self-employment summary drill-down to the General Ledger (e2e)', () => {
  const period = { fromDate: '2024-04-06', toDate: '2025-04-05' };
  let org: OnboardedOrg;
  let bank: number;
  let salesA: number;
  let salesB: number;
  let purchases: number;
  let unlabelled: number;

  const trading = async (sellAccountId: number) => {
    const customer = await authed(org, api().post('/customers'))
      .send({
        displayName: faker.company.name(),
        customerType: 'business',
        currencyCode: 'GBP',
      })
      .expect(201);
    const vendor = await authed(org, api().post('/vendors'))
      .send({ displayName: faker.company.name(), currencyCode: 'GBP' })
      .expect(201);
    const item = await authed(org, api().post('/items'))
      .send({
        name: `Service ${faker.string.alphanumeric(8)}`,
        type: 'service',
        sellable: true,
        purchasable: true,
        sellAccountId,
        costAccountId: purchases,
      })
      .expect(201);
    const customerId = customer.body.id;
    const vendorId = vendor.body.id;
    const lines = (rate: number) => [
      { index: 1, itemId: parseInt(item.body.id, 10), quantity: 1, rate },
    ];

    return {
      invoice: (invoiceDate: string, rate: number) =>
        authed(org, api().post('/sale-invoices'))
          .send({
            customerId,
            invoiceDate,
            dueDate: invoiceDate,
            delivered: true,
            entries: lines(rate),
          })
          .expect(201),
      refundedCreditNote: async (date: string, rate: number) => {
        const note = await authed(org, api().post('/credit-notes'))
          .send({
            customerId,
            creditNoteDate: date,
            open: true,
            entries: lines(rate),
          })
          .expect(201);
        await authed(org, api().post(`/credit-notes/${note.body.id}/refunds`))
          .send({
            fromAccountId: bank,
            amount: rate,
            exchangeRate: 1,
            referenceNo: faker.string.alphanumeric(8),
            date,
          })
          .expect(201);
      },
      paidBill: async (billDate: string, rate: number) => {
        const bill = await authed(org, api().post('/bills'))
          .send({
            vendorId,
            billDate,
            dueDate: billDate,
            billNumber: faker.string.alphanumeric(10),
            open: true,
            entries: lines(rate),
          })
          .expect(201);
        await authed(org, api().post('/bill-payments'))
          .send({
            vendorId,
            paymentAccountId: bank,
            paymentDate: billDate,
            paymentNumber: faker.string.alphanumeric(10),
            entries: [{ billId: bill.body.id, paymentAmount: rate }],
          })
          .expect(201);
      },
    };
  };

  /*
   * 2024-25, with postings either side of it that must stay out:
   *   Sales A: invoice 1000 unpaid; credit note 100 refunded.
   *   Sales B: invoice 250 unpaid.
   *   Purchases: bill 300 paid the same day.
   *   An uncategorised expense account: an expense of 42.50.
   *   Accrual: turnover 1000 - 100 + 250 = 1150 over A and B,
   *            cost of goods 300, uncategorised 42.50.
   *   Cash:    turnover -100 over A only, cost of goods 300,
   *            uncategorised 42.50.
   */
  beforeAll(async () => {
    org = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader' },
    });
    bank = (await accountsByCode(org))['10001'];
    salesA = await createAccount(org, 'income', 'turnover');
    salesB = await createAccount(org, 'income', 'turnover');
    purchases = await createAccount(org, 'cost-of-goods-sold', 'cost_of_goods');
    unlabelled = await createAccount(org, 'expense');

    const booksA = await trading(salesA);
    const booksB = await trading(salesB);

    await booksA.invoice('2024-04-05', 70);
    await booksA.invoice('2024-05-01', 1000);
    await booksA.refundedCreditNote('2024-05-10', 100);
    await booksB.invoice('2024-06-01', 250);
    await booksB.paidBill('2024-07-01', 300);
    await booksA.invoice('2025-04-06', 80);

    await authed(org, api().post('/expenses'))
      .send({
        paymentAccountId: bank,
        paymentDate: '2024-08-01',
        referenceNo: faker.string.alphanumeric(10),
        publish: true,
        categories: [{ index: 1, expenseAccountId: unlabelled, amount: 42.5 }],
      })
      .expect(201);
  }, 600_000);

  const summary = (basis: Basis) =>
    authed(org, api().get('/reports/self-employment-summary'))
      .query({ ...period, basis })
      .expect(200);

  /** Every figure that links to the General Ledger, with the ledger's total. */
  const drilldowns = async (basis: Basis) => {
    const res = await summary(basis);
    const figures = [
      ...res.body.boxes
        .filter((box: any) => box.drill_down)
        .map((box: any) => ({
          figure: box.key,
          accountIds: box.account_ids,
          amount: box.amount,
        })),
      ...res.body.uncategorised
        .filter((account: any) => account.drill_down)
        .map((account: any) => ({
          figure: `uncategorised ${account.account_id}`,
          accountIds: [account.account_id],
          amount: account.amount,
        })),
    ];
    return Promise.all(
      figures.map(async (figure) => ({
        ...figure,
        generalLedger: await generalLedgerTotal(org, {
          fromDate: res.body.from_date,
          toDate: res.body.to_date,
          basis: res.body.basis,
          accountIds: figure.accountIds,
        }),
      })),
    );
  };

  it('totals the same in the General Ledger as each figure on accrual basis', async () => {
    const figures = await drilldowns('accrual');

    expect(figures).toEqual([
      {
        figure: 'turnover',
        accountIds: [salesA, salesB].sort((a, b) => a - b),
        amount: 1150,
        generalLedger: 1150,
      },
      {
        figure: 'cost_of_goods',
        accountIds: [purchases],
        amount: 300,
        generalLedger: 300,
      },
      {
        figure: `uncategorised ${unlabelled}`,
        accountIds: [unlabelled],
        amount: 42.5,
        generalLedger: 42.5,
      },
    ]);
  });

  it('totals the same in the General Ledger as each figure on cash basis', async () => {
    const figures = await drilldowns('cash');

    expect(figures).toEqual([
      {
        figure: 'turnover',
        accountIds: [salesA],
        amount: -100,
        generalLedger: -100,
      },
      {
        figure: 'cost_of_goods',
        accountIds: [purchases],
        amount: 300,
        generalLedger: 300,
      },
      {
        figure: `uncategorised ${unlabelled}`,
        accountIds: [unlabelled],
        amount: 42.5,
        generalLedger: 42.5,
      },
    ]);
  });

  /*
   * 2023-24: an office costs account with a travel sub-account, and an
   * uncategorised expense account with an office costs sub-account, each
   * with an expense of its own. The General Ledger filtered to a parent
   * lists its sub-account too, so the parents' figures have no drill-down
   * while the sub-accounts' boxes keep theirs.
   */
  describe('accounts with sub-accounts in another box', () => {
    const subPeriod = {
      fromDate: '2023-04-06',
      toDate: '2024-04-05',
      basis: 'accrual',
    };
    let office: number;
    let travel: number;
    let loose: number;
    let looseChild: number;

    beforeAll(async () => {
      office = await createAccount(org, 'expense', 'office_costs');
      travel = await createAccount(org, 'expense', 'travel', office);
      loose = await createAccount(org, 'expense');
      looseChild = await createAccount(org, 'expense', 'office_costs', loose);

      await authed(org, api().post('/expenses'))
        .send({
          paymentAccountId: bank,
          paymentDate: '2023-06-01',
          referenceNo: faker.string.alphanumeric(10),
          publish: true,
          categories: [
            { index: 1, expenseAccountId: office, amount: 100 },
            { index: 2, expenseAccountId: travel, amount: 30 },
            { index: 3, expenseAccountId: loose, amount: 20 },
            { index: 4, expenseAccountId: looseChild, amount: 5 },
          ],
        })
        .expect(201);
    });

    const subSummary = async () =>
      (
        await authed(org, api().get('/reports/self-employment-summary'))
          .query(subPeriod)
          .expect(200)
      ).body;

    it('gives no drill-down to a box whose account has a sub-account in another box', async () => {
      const body = await subSummary();
      const box = body.boxes.find((b: any) => b.key === 'office_costs');

      expect(box).toMatchObject({
        amount: 105,
        account_ids: [office, looseChild].sort((a, b) => a - b),
        drill_down: false,
      });
    });

    it("keeps the sub-account's box's drill-down, which totals the same", async () => {
      const body = await subSummary();
      const box = body.boxes.find((b: any) => b.key === 'travel');

      expect(box).toMatchObject({
        amount: 30,
        account_ids: [travel],
        drill_down: true,
      });
      expect(
        await generalLedgerTotal(org, {
          fromDate: body.from_date,
          toDate: body.to_date,
          basis: body.basis,
          accountIds: box.account_ids,
        }),
      ).toBe(30);
    });

    it('gives no drill-down to an uncategorised account with a sub-account', async () => {
      const body = await subSummary();

      expect(
        body.uncategorised.find((a: any) => a.account_id === loose),
      ).toMatchObject({ amount: 20, drill_down: false });
    });
  });
});
