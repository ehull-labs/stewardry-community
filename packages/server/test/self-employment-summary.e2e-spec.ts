import * as path from 'path';
import * as request from 'supertest';
import * as moment from 'moment-timezone';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

// Bank statement uploads are stored under the static folder, which main.ts sets up.
global.__static_dirname = path.join(__dirname, '../static');
jest.setTimeout(600_000);
// Every test adds documents to one set of books; a retry would add them again
// and skew every figure after it.
jest.retryTimes(0);

/*
 * The self-employment summary: a sole trader's or partnership's income and
 * expenses for part or all of one tax year, in the boxes of HMRC's
 * self-employment pages (SA103F). Each organisation is built fresh, and the
 * tax categories are set on accounts through the account API here rather
 * than relying on seeded defaults.
 */
const api = () => request(app.getHttpServer());
const authed = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

/** Seeded accounts, looked up by code: ids are not guaranteed per tenant. */
const accountsByCode = async (org: OnboardedOrg) => {
  const res = await authed(org, api().get('/accounts')).expect(200);
  const accounts = res.body.accounts ?? res.body.data ?? res.body;
  return Object.fromEntries(accounts.map((a: any) => [a.code, a.id]));
};

const createAccount = async (
  org: OnboardedOrg,
  accountType: string,
  taxCategory?: string,
  businessUse: { disallowable?: boolean; businessUsePercent?: number } = {},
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

const summary = (org: OnboardedOrg, query: Record<string, string> = {}) =>
  authed(org, api().get('/reports/self-employment-summary')).query(query);

const box = (res: request.Response, key: string) =>
  res.body.boxes.find((b: any) => b.key === key);

describe('Self-employment summary (e2e)', () => {
  let soleTrader: OnboardedOrg;
  let bank: number;

  beforeAll(async () => {
    soleTrader = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader' },
    });
    bank = (await accountsByCode(soleTrader))['10001'];
  }, 600_000);

  const createExpense = async (
    org: OnboardedOrg,
    paymentDate: string,
    categories: Array<Record<string, unknown>>,
  ) =>
    authed(org, api().post('/expenses'))
      .send({
        paymentAccountId: bank,
        paymentDate,
        referenceNo: faker.string.alphanumeric(10),
        publish: true,
        categories: categories.map((c, i) => ({ index: i + 1, ...c })),
      })
      .expect(201);

  /** Imports one bank statement line and categorises it to an account. */
  const categoriseBankLine = async (
    org: OnboardedOrg,
    date: string,
    amount: number,
    accountId: number,
  ) => {
    const description = `Statement line ${faker.string.alphanumeric(10)}`;
    const csv = Buffer.from(
      `Date,Description,Amount\n${date},${description},${amount.toFixed(2)}\n`,
    );
    const upload = await authed(org, api().post('/import/file'))
      .field('resource', 'uncategorized_bank_transaction')
      .field('params', JSON.stringify({ accountId: bank }))
      .attach('file', csv, 'statement.csv')
      .expect(200);
    const importId = upload.body.import.import_id;
    await authed(org, api().post(`/import/${importId}/mapping`))
      .send({
        mapping: [
          { from: 'Date', to: 'date' },
          { from: 'Description', to: 'description' },
          { from: 'Amount', to: 'amount' },
        ],
      })
      .expect(200);
    await authed(org, api().post(`/import/${importId}/import`)).expect(201);

    const lines = await authed(
      org,
      api().get(`/banking/uncategorized/accounts/${bank}`),
    ).expect(200);
    const line = lines.body.data.find(
      (l: any) => l.description === description,
    );
    if (!line) throw new Error(`Statement line not imported: ${description}`);
    await authed(org, api().post('/banking/categorize'))
      .send({
        uncategorizedTransactionIds: [line.id],
        date,
        creditAccountId: accountId,
        transactionType: amount < 0 ? 'other_expense' : 'other_income',
        referenceNo: faker.string.alphanumeric(8),
        transactionNumber: faker.string.alphanumeric(8),
        exchangeRate: 1,
        currencyCode: 'GBP',
        description: 'Categorised statement line',
      })
      .expect(201);
  };

  describe('box totals', () => {
    const period = { fromDate: '2025-04-06', toDate: '2026-04-05' };
    let office: number;

    beforeAll(async () => {
      office = await createAccount(soleTrader, 'expense', 'office_costs');
      await createExpense(soleTrader, '2025-05-01', [
        { expenseAccountId: office, amount: 40 },
      ]);
      await createExpense(soleTrader, '2025-06-01', [
        { expenseAccountId: office, amount: 2.5 },
      ]);
    });

    it('sums the postings to an expense account into its box, naming the account', async () => {
      const res = await summary(soleTrader, period).expect(200);

      expect(res.body).toMatchObject({
        from_date: '2025-04-06',
        to_date: '2026-04-05',
      });
      expect(box(res, 'office_costs')).toEqual({
        key: 'office_costs',
        kind: 'expense',
        amount: 42.5,
        allowable: 42.5,
        disallowable: 0,
        account_ids: [office],
        drill_down: true,
      });
    });
  });

  describe('period', () => {
    /** Today's date in a time zone, `YYYY-MM-DD`. */
    const todayIn = (timeZone: string) =>
      moment.tz(timeZone).format('YYYY-MM-DD');

    it('defaults to this tax year so far', async () => {
      const date = todayIn('Europe/London');
      const [year, month, day] = date.split('-').map(Number);
      const startYear =
        month > 4 || (month === 4 && day >= 6) ? year : year - 1;

      const res = await summary(soleTrader).expect(200);
      expect(res.body).toMatchObject({
        from_date: `${startYear}-04-06`,
        to_date: date,
      });
    });

    // A day apart from each other, so at least one is not the server's date.
    it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago'])(
      "ends this tax year so far on today's date in the organisation's time zone, %s",
      async (timezone) => {
        await authed(soleTrader, api().put('/organization'))
          .send({ timezone })
          .expect(200);
        try {
          const res = await summary(soleTrader).expect(200);
          expect(res.body.to_date).toBe(todayIn(timezone));
        } finally {
          await authed(soleTrader, api().put('/organization'))
            .send({ timezone: 'Europe/London' })
            .expect(200);
        }
      },
    );

    it('ends a past period with only a start on the last day of its tax year', async () => {
      const res = await summary(soleTrader, { fromDate: '2024-07-01' }).expect(
        200,
      );
      expect(res.body).toMatchObject({
        from_date: '2024-07-01',
        to_date: '2025-04-05',
      });
    });

    it('takes 5 April and 6 April as the two ends of one tax year', async () => {
      await summary(soleTrader, {
        fromDate: '2025-04-06',
        toDate: '2026-04-05',
      }).expect(200);
    });

    it('refuses a period whose start and end fall in different tax years', async () => {
      const res = await summary(soleTrader, {
        fromDate: '2025-04-05',
        toDate: '2025-04-06',
      }).expect(400);
      expect(res.body.errors[0].type).toBe(
        'self_employment_summary_period_crosses_tax_years',
      );
    });

    it('refuses a period whose start is after its end', async () => {
      const res = await summary(soleTrader, {
        fromDate: '2025-06-02',
        toDate: '2025-06-01',
      }).expect(400);
      expect(res.body.errors[0].type).toBe(
        'self_employment_summary_period_start_after_end',
      );
    });

    it('refuses a basis that is neither cash nor accrual', async () => {
      await summary(soleTrader, { basis: 'vat' }).expect(400);
    });
  });

  describe('business type', () => {
    it.each(['limited_company', 'llp'])(
      'refuses a %s',
      async (businessType) => {
        const org = await createOnboardedOrg(app, { build: { businessType } });
        const res = await summary(org).expect(403);
        expect(res.body.errors[0].type).toBe(
          'self_employment_summary_not_for_business_type',
        );
      },
    );
  });

  /** A customer, a vendor and a service item selling to and buying from the given accounts. */
  const trading = async (
    org: OnboardedOrg,
    sellAccountId: number,
    costAccountId: number,
  ) => {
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
        costAccountId,
      })
      .expect(201);
    const customerId = customer.body.id;
    const vendorId = vendor.body.id;
    const itemId = parseInt(item.body.id, 10);
    const lines = (rate: number, taxRateId?: number) => [
      {
        index: 1,
        itemId,
        quantity: 1,
        rate,
        ...(taxRateId ? { taxRateId } : {}),
      },
    ];

    return {
      invoice: async (invoiceDate: string, rate: number, taxRateId?: number) =>
        (
          await authed(org, api().post('/sale-invoices'))
            .send({
              customerId,
              invoiceDate,
              dueDate: invoiceDate,
              delivered: true,
              entries: lines(rate, taxRateId),
            })
            .expect(201)
        ).body.id,
      creditNote: async (creditNoteDate: string, rate: number) =>
        (
          await authed(org, api().post('/credit-notes'))
            .send({
              customerId,
              creditNoteDate,
              open: true,
              entries: lines(rate),
            })
            .expect(201)
        ).body.id,
      refundCreditNote: (creditNoteId: number, date: string, amount: number) =>
        authed(org, api().post(`/credit-notes/${creditNoteId}/refunds`))
          .send({
            fromAccountId: bank,
            amount,
            exchangeRate: 1,
            referenceNo: faker.string.alphanumeric(8),
            date,
          })
          .expect(201),
      bill: async (billDate: string, rate: number, taxRateId?: number) =>
        (
          await authed(org, api().post('/bills'))
            .send({
              vendorId,
              billDate,
              dueDate: billDate,
              billNumber: faker.string.alphanumeric(10),
              open: true,
              entries: lines(rate, taxRateId),
            })
            .expect(201)
        ).body.id,
      payBill: (billId: number, paymentDate: string, paymentAmount: number) =>
        authed(org, api().post('/bill-payments'))
          .send({
            vendorId,
            paymentAccountId: bank,
            paymentDate,
            paymentNumber: faker.string.alphanumeric(10),
            entries: [{ billId, paymentAmount }],
          })
          .expect(201),
      vendorCredit: async (vendorCreditDate: string, rate: number) =>
        (
          await authed(org, api().post('/vendor-credits'))
            .send({
              vendorId,
              exchangeRate: 1,
              vendorCreditDate,
              open: true,
              entries: lines(rate),
            })
            .expect(201)
        ).body.id,
      refundVendorCredit: (
        vendorCreditId: number,
        date: string,
        amount: number,
      ) =>
        authed(org, api().post(`/vendor-credits/${vendorCreditId}/refund`))
          .send({
            depositAccountId: bank,
            amount,
            exchangeRate: 1,
            referenceNo: faker.string.alphanumeric(8),
            date,
          })
          .expect(201),
    };
  };

  /*
   * 2024-25: an invoice for 1000 that is never paid, and a bill for 300 paid
   * in full ten days later.
   *   Accrual: turnover 1000, cost of goods 300.
   *   Cash:    turnover    0, cost of goods 300.
   */
  describe('accounting basis', () => {
    const period = { fromDate: '2024-04-06', toDate: '2025-04-05' };
    let sales: number;
    let purchases: number;

    const setBasis = (basis: string) =>
      authed(soleTrader, api().put('/settings'))
        .send({
          options: [
            { group: 'organization', key: 'accounting_basis', value: basis },
          ],
        })
        .expect(200);

    beforeAll(async () => {
      sales = await createAccount(soleTrader, 'income', 'turnover');
      purchases = await createAccount(
        soleTrader,
        'cost-of-goods-sold',
        'cost_of_goods',
      );
      const books = await trading(soleTrader, sales, purchases);

      await books.invoice('2024-05-01', 1000);
      const bill = await books.bill('2024-05-10', 300);
      await books.payBill(bill, '2024-05-20', 300);
    });

    it('counts an unpaid invoice and a paid bill on accrual basis', async () => {
      const res = await summary(soleTrader, {
        ...period,
        basis: 'accrual',
      }).expect(200);

      expect(res.body).toMatchObject({ basis: 'accrual', turnover: 1000 });
      expect(box(res, 'turnover')).toMatchObject({
        amount: 1000,
        account_ids: [sales],
      });
      expect(box(res, 'cost_of_goods')).toMatchObject({
        amount: 300,
        account_ids: [purchases],
      });
    });

    it('counts only the paid bill on cash basis', async () => {
      const res = await summary(soleTrader, {
        ...period,
        basis: 'cash',
      }).expect(200);

      expect(res.body).toMatchObject({ basis: 'cash', turnover: 0 });
      expect(box(res, 'turnover')).toMatchObject({
        amount: 0,
        account_ids: [],
      });
      expect(box(res, 'cost_of_goods')).toMatchObject({ amount: 300 });
    });

    it("follows the organisation's accounting basis when none is asked for", async () => {
      await setBasis('cash');
      const cash = await summary(soleTrader, period).expect(200);
      expect(cash.body).toMatchObject({ basis: 'cash', turnover: 0 });

      await setBasis('accrual');
      const accrual = await summary(soleTrader, period).expect(200);
      expect(accrual.body).toMatchObject({ basis: 'accrual', turnover: 1000 });
    });
  });

  /*
   * 2023-24:
   *   INV 1 May 500, unpaid. CN 10 May 200, refunded 15 May.
   *   BILL 1 Jun 400, paid 2 Jun. VC 10 Jun 150, refunded 12 Jun.
   *   A credit note of 50 to other business income, 1 Aug, on its own.
   *   Accrual: turnover 500 - 200 = 300, cost of goods 400 - 150 = 250,
   *            other business income -50.
   *   Cash:    turnover -200 (only the refund moved money),
   *            cost of goods 400 - 150 = 250, other business income 0.
   */
  describe('credit notes and refunds', () => {
    const period = { fromDate: '2023-04-06', toDate: '2024-04-05' };

    beforeAll(async () => {
      const sales = await createAccount(soleTrader, 'income', 'turnover');
      const purchases = await createAccount(
        soleTrader,
        'cost-of-goods-sold',
        'cost_of_goods',
      );
      const otherIncome = await createAccount(
        soleTrader,
        'other-income',
        'other_business_income',
      );
      const books = await trading(soleTrader, sales, purchases);
      const other = await trading(soleTrader, otherIncome, purchases);

      await books.invoice('2023-05-01', 500);
      const creditNote = await books.creditNote('2023-05-10', 200);
      await books.refundCreditNote(creditNote, '2023-05-15', 200);

      const bill = await books.bill('2023-06-01', 400);
      await books.payBill(bill, '2023-06-02', 400);
      const vendorCredit = await books.vendorCredit('2023-06-10', 150);
      await books.refundVendorCredit(vendorCredit, '2023-06-12', 150);

      await other.creditNote('2023-08-01', 50);
    });

    it('reduces each box by its credit notes and supplier credits on accrual basis', async () => {
      const res = await summary(soleTrader, {
        ...period,
        basis: 'accrual',
      }).expect(200);

      expect(box(res, 'turnover').amount).toBe(300);
      expect(box(res, 'cost_of_goods').amount).toBe(250);
    });

    it('reports a box that comes out negative as negative', async () => {
      const accrual = await summary(soleTrader, {
        ...period,
        basis: 'accrual',
      }).expect(200);
      expect(box(accrual, 'other_business_income').amount).toBe(-50);

      const cash = await summary(soleTrader, {
        ...period,
        basis: 'cash',
      }).expect(200);
      expect(cash.body.turnover).toBe(-200);
      expect(box(cash, 'turnover').amount).toBe(-200);
    });

    it('reduces a box by a supplier refund on cash basis', async () => {
      const res = await summary(soleTrader, {
        ...period,
        basis: 'cash',
      }).expect(200);
      expect(box(res, 'cost_of_goods').amount).toBe(250);
      expect(box(res, 'other_business_income').amount).toBe(0);
    });
  });

  /*
   * 2022-23: 500 of rent and a 10 use of home claim, both in the premises
   * costs box, and 75 to an expense account with no tax category.
   */
  describe('boxes and uncategorised accounts', () => {
    const period = {
      fromDate: '2022-04-06',
      toDate: '2023-04-05',
      basis: 'accrual',
    };
    let rent: number;
    let home: number;
    let uncategorised: number;
    let idle: number;

    beforeAll(async () => {
      rent = await createAccount(soleTrader, 'expense', 'premises_costs');
      home = await createAccount(soleTrader, 'expense', 'use_of_home');
      uncategorised = await createAccount(soleTrader, 'expense');
      idle = await createAccount(soleTrader, 'other-income');

      await createExpense(soleTrader, '2022-05-01', [
        { expenseAccountId: rent, amount: 500 },
        { expenseAccountId: home, amount: 10 },
        { expenseAccountId: uncategorised, amount: 75 },
      ]);
    });

    it("returns every SA103F box in HMRC's order", async () => {
      const res = await summary(soleTrader, period).expect(200);

      expect(res.body.boxes.map((b: any) => b.key)).toEqual([
        'turnover',
        'other_business_income',
        'cost_of_goods',
        'construction_subcontractors',
        'staff_costs',
        'travel',
        'premises_costs',
        'repairs',
        'office_costs',
        'advertising',
        'interest',
        'financial_charges',
        'bad_debts',
        'professional_fees',
        'depreciation',
        'other_expenses',
      ]);
    });

    it('reports use of home within the premises costs box', async () => {
      const res = await summary(soleTrader, period).expect(200);

      expect(box(res, 'premises_costs')).toMatchObject({
        amount: 510,
        account_ids: [rent, home].sort((a, b) => a - b),
      });
    });

    it('lists every income and expense account with no tax category under uncategorised, out of every box', async () => {
      const res = await summary(soleTrader, period).expect(200);

      expect(res.body.uncategorised).toEqual([
        expect.objectContaining({
          account_id: uncategorised,
          account_type: 'expense',
          kind: 'expense',
          amount: 75,
        }),
        expect.objectContaining({
          account_id: idle,
          account_type: 'other-income',
          kind: 'income',
          amount: 0,
        }),
      ]);
      const boxed = res.body.boxes.reduce(
        (sum: number, b: any) => sum + b.amount,
        0,
      );
      expect(boxed).toBe(510);
      expect(res.body.boxes.flatMap((b: any) => b.account_ids)).not.toContain(
        uncategorised,
      );
    });
  });

  /*
   * VAT is already out of the postings for a VAT-registered business: a
   * 100 + 20 VAT expense reports 100. An unregistered one posts what it paid:
   * a 120 expense with no VAT on it reports 120.
   */
  describe('VAT', () => {
    const period = {
      fromDate: '2025-04-06',
      toDate: '2026-04-05',
      basis: 'accrual',
    };

    it("reports a VAT-registered partnership's boxes net of VAT", async () => {
      const partnership = await createOnboardedOrg(app, {
        build: { businessType: 'partnership', vatRegistered: true },
      });
      const partnershipBank = (await accountsByCode(partnership))['10001'];
      const vat20 = (
        await authed(partnership, api().post('/tax-rates'))
          .send({
            name: 'VAT 20%',
            rate: 20,
            code: faker.string.alphanumeric(8),
            active: true,
          })
          .expect(201)
      ).body.id;
      const travel = await createAccount(partnership, 'expense', 'travel');

      await authed(partnership, api().post('/expenses'))
        .send({
          paymentAccountId: partnershipBank,
          paymentDate: '2025-05-01',
          referenceNo: faker.string.alphanumeric(10),
          publish: true,
          categories: [
            {
              index: 1,
              expenseAccountId: travel,
              amount: 100,
              taxRateId: vat20,
            },
          ],
        })
        .expect(201);

      const res = await summary(partnership, period).expect(200);
      expect(box(res, 'travel')).toMatchObject({
        amount: 100,
        account_ids: [travel],
      });
    });

    it("reports an unregistered sole trader's boxes including VAT", async () => {
      const advertising = await createAccount(
        soleTrader,
        'expense',
        'advertising',
      );
      await createExpense(soleTrader, '2025-05-01', [
        { expenseAccountId: advertising, amount: 120 },
      ]);

      const res = await summary(soleTrader, period).expect(200);
      expect(box(res, 'advertising').amount).toBe(120);
    });
  });

  /*
   * 2021-22, allowable and disallowable:
   *   Phone, 70% business use: a bill of 10.01, a bank line categorised to it
   *     of 20, and a journal of 5. 10.01 splits 7.00 / 3.01, 20 splits
   *     14 / 6, 5 splits 3.50 / 1.50: the account's 35.01 splits 24.50 /
   *     10.51 (the split is of the account's total).
   *   Entertaining, disallowable: an expense of 80, all disallowable, in the
   *     advertising and business entertainment box with an allowable
   *     advertising account's 100.
   */
  describe('allowable and disallowable', () => {
    const period = {
      fromDate: '2021-04-06',
      toDate: '2022-04-05',
      basis: 'accrual',
    };
    let phone: number;
    let entertaining: number;
    let advertising: number;

    beforeAll(async () => {
      const sales = await createAccount(soleTrader, 'income', 'turnover');
      phone = await createAccount(soleTrader, 'expense', 'office_costs', {
        businessUsePercent: 70,
      });
      entertaining = await createAccount(soleTrader, 'expense', 'advertising', {
        disallowable: true,
      });
      advertising = await createAccount(soleTrader, 'expense', 'advertising');

      const books = await trading(soleTrader, sales, phone);
      await books.bill('2021-05-01', 10.01);

      await categoriseBankLine(soleTrader, '2021-06-01', -20, phone);

      await authed(soleTrader, api().post('/manual-journals'))
        .send({
          date: '2021-07-01',
          reference: faker.string.uuid(),
          journalNumber: faker.string.uuid(),
          publish: true,
          entries: [
            { index: 1, debit: 5, credit: 0, accountId: phone },
            { index: 2, debit: 0, credit: 5, accountId: bank },
          ],
        })
        .expect(201);

      await createExpense(soleTrader, '2021-08-01', [
        { expenseAccountId: entertaining, amount: 80 },
        { expenseAccountId: advertising, amount: 100 },
      ]);
    });

    it('splits a 70% business use bill of £10.01 into £7.00 allowable and £3.01 disallowable', async () => {
      const res = await summary(soleTrader, {
        ...period,
        toDate: '2021-05-31',
      }).expect(200);

      expect(box(res, 'office_costs')).toMatchObject({
        amount: 10.01,
        allowable: 7,
        disallowable: 3.01,
      });
    });

    it('splits postings from a bill, a bank categorisation and a journal alike', async () => {
      const res = await summary(soleTrader, period).expect(200);

      expect(box(res, 'office_costs')).toMatchObject({
        amount: 35.01,
        allowable: 24.5,
        disallowable: 10.51,
        account_ids: [phone],
      });
    });

    it('reports a disallowable account as all disallowable, beside allowable costs in its box', async () => {
      const res = await summary(soleTrader, period).expect(200);

      expect(box(res, 'advertising')).toMatchObject({
        amount: 180,
        allowable: 100,
        disallowable: 80,
        account_ids: [entertaining, advertising].sort((a, b) => a - b),
      });
    });

    it('gives every box allowable and disallowable that add up to its amount', async () => {
      const res = await summary(soleTrader, period).expect(200);

      for (const b of res.body.boxes) {
        expect(Math.round((b.allowable + b.disallowable) * 100)).toBe(
          Math.round(b.amount * 100),
        );
      }
    });

    it('leaves the profit and loss report unchanged', async () => {
      const profitLoss = async () =>
        (
          await authed(
            soleTrader,
            api().get('/reports/profit-loss-sheet').query(period),
          ).expect(200)
        ).body.data;
      const editBusinessUse = async (id: number, changes: object) => {
        const account = (
          await authed(soleTrader, api().get(`/accounts/${id}`)).expect(200)
        ).body;
        await authed(soleTrader, api().put(`/accounts/${id}`))
          .send({
            name: account.name,
            code: account.code,
            accountType: account.account_type,
            ...changes,
          })
          .expect(200);
      };
      const before = await profitLoss();

      await editBusinessUse(advertising, { disallowable: true });
      await editBusinessUse(phone, { businessUsePercent: 10 });
      const after = await profitLoss();
      await editBusinessUse(advertising, { disallowable: false });
      await editBusinessUse(phone, { businessUsePercent: 70 });

      expect(after).toEqual(before);
      expect(JSON.stringify(before)).toContain('35.01');
    });
  });
});
