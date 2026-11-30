import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { knex } from 'knex';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';

jest.setTimeout(180_000);
// Every test here adds documents to one set of books; a retry would add them
// again and skew every figure after it.
jest.retryTimes(0);

/*
 * VAT figures depend on every document in the books, so this spec builds its
 * own GB organisation instead of sharing the seeded one.
 */
let organizationId: string;
let accessToken: string;

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);

let accountIds: Record<string, number>;
let vat20: number;

/** Seeded accounts, looked up by code: ids are not guaranteed per tenant. */
const loadAccounts = async () => {
  const res = await authed(api().get('/accounts')).expect(200);
  const accounts = res.body.accounts ?? res.body.data ?? res.body;
  accountIds = Object.fromEntries(accounts.map((a: any) => [a.code, a.id]));
};

const createTaxRate = async (rate: number) => {
  const res = await authed(api().post('/tax-rates'))
    .send({
      name: `VAT ${rate}%`,
      rate,
      code: faker.string.alphanumeric(8),
      active: true,
    })
    .expect(201);
  return res.body.id;
};

/** GL legs of one transaction, keyed by account code as {debit, credit}. */
const legsByAccount = async (referenceType: string, referenceId: number) => {
  const res = await authed(api().get('/reports/transactions-by-reference'))
    .query({ referenceType, referenceId })
    .expect(200);
  const legs: Record<string, { debit: number; credit: number }> = {};
  for (const t of res.body.transactions) {
    const leg = (legs[t.account_code] ??= { debit: 0, credit: 0 });
    leg.debit += Number(t.debit?.amount ?? t.debit ?? 0);
    leg.credit += Number(t.credit?.amount ?? t.credit ?? 0);
  }
  return legs;
};

const createExpense = async (body: Record<string, any>) => {
  const res = await authed(api().post('/expenses'))
    .send({
      paymentAccountId: accountIds['10001'],
      referenceNo: faker.string.alphanumeric(10),
      publish: true,
      ...body,
    })
    .expect(201);
  return res.body.id;
};

describe('VAT return (e2e)', () => {
  beforeAll(async () => {
    const org = await createOnboardedOrg(app);
    organizationId = org.organizationId;
    accessToken = org.accessToken;

    await loadAccounts();
    vat20 = await createTaxRate(20);
  }, 300_000);

  describe('company profile VAT registration', () => {
    it('stores the VAT number, scheme and quarter pattern, normalising the number', async () => {
      await authed(api().put('/organization'))
        .send({
          vatNumber: 'gb 123 4567 89',
          vatScheme: 'standard',
          vatQuarterPattern: 'mar_jun_sep_dec',
        })
        .expect(200);

      const current = await authed(api().get('/organization/current')).expect(
        200,
      );
      expect(current.body.metadata).toMatchObject({
        vat_number: 'GB123456789',
        vat_scheme: 'standard',
        vat_quarter_pattern: 'mar_jun_sep_dec',
      });

      const identifiers = await authed(
        api().get('/organization/company-profile/tax-identifiers'),
      ).expect(200);
      expect(identifiers.body).toMatchObject({
        vat_number: 'GB123456789',
        vat_scheme: 'standard',
        vat_quarter_pattern: 'mar_jun_sep_dec',
      });
    });

    it('refuses a VAT number that is not in the GB format', async () => {
      await authed(api().put('/organization'))
        .send({ vatNumber: 'FR12345678901' })
        .expect(400);
    });

    it('refuses an unknown scheme or quarter pattern', async () => {
      await authed(api().put('/organization'))
        .send({ vatScheme: 'annual' })
        .expect(400);
      await authed(api().put('/organization'))
        .send({ vatQuarterPattern: 'jan_feb_mar' })
        .expect(400);
    });

    it('clears the VAT registration when the fields are sent blank', async () => {
      await authed(api().put('/organization'))
        .send({ vatNumber: '', vatScheme: '', vatQuarterPattern: '' })
        .expect(200);

      const identifiers = await authed(
        api().get('/organization/company-profile/tax-identifiers'),
      ).expect(200);
      expect(identifiers.body).toMatchObject({
        vat_number: null,
        vat_scheme: null,
        vat_quarter_pattern: null,
      });
    });
  });

  describe('expense VAT', () => {
    it('posts the VAT on a tax-exclusive expense line to tax payable', async () => {
      const expenseId = await createExpense({
        paymentDate: '2025-06-01',
        categories: [
          {
            index: 1,
            expenseAccountId: accountIds['40003'],
            amount: 100,
            taxRateId: vat20,
          },
        ],
      });
      const legs = await legsByAccount('Expense', expenseId);

      expect(legs['40003']).toEqual({ debit: 100, credit: 0 });
      expect(legs['20006']).toEqual({ debit: 20, credit: 0 });
      expect(legs['10001']).toEqual({ debit: 0, credit: 120 });

      const expense = await authed(api().get(`/expenses/${expenseId}`)).expect(
        200,
      );
      expect(expense.body.total_amount).toBe(120);
      expect(expense.body.categories[0]).toMatchObject({
        tax_rate_id: vat20,
        tax_amount: 20,
      });
    });

    it('takes the VAT out of a tax-inclusive expense line', async () => {
      const expenseId = await createExpense({
        paymentDate: '2025-06-01',
        isInclusiveTax: true,
        categories: [
          {
            index: 1,
            expenseAccountId: accountIds['40003'],
            amount: 120,
            taxRateId: vat20,
          },
        ],
      });
      const legs = await legsByAccount('Expense', expenseId);

      expect(legs['40003']).toEqual({ debit: 100, credit: 0 });
      expect(legs['20006']).toEqual({ debit: 20, credit: 0 });
      expect(legs['10001']).toEqual({ debit: 0, credit: 120 });
    });

    it('refuses a tax rate that does not exist', async () => {
      await authed(api().post('/expenses'))
        .send({
          paymentAccountId: accountIds['10001'],
          paymentDate: '2025-06-01',
          publish: true,
          categories: [
            {
              index: 1,
              expenseAccountId: accountIds['40003'],
              amount: 100,
              taxRateId: 999999,
            },
          ],
        })
        .expect(400);
    });
  });

  describe('sales tax liability summary', () => {
    const collectedOn = async (query: Record<string, string>) => {
      const res = await authed(
        api().get('/reports/sales-tax-liability-summary'),
      )
        .set('Accept', 'application/json')
        .query({ basis: 'accrual', ...query })
        .expect(200);
      const rate = res.body.data.tax_rates.find((r: any) => r.id === vat20);
      return rate?.collected_tax_amount?.amount ?? 0;
    };

    it('only counts tax payable entries dated in the requested range', async () => {
      await createExpense({
        paymentDate: '2024-02-10',
        categories: [
          {
            index: 1,
            expenseAccountId: accountIds['40003'],
            amount: 50,
            taxRateId: vat20,
          },
        ],
      });

      expect(
        await collectedOn({ fromDate: '2024-02-01', toDate: '2024-02-29' }),
      ).toBe(10);
      expect(
        await collectedOn({ fromDate: '2024-03-01', toDate: '2024-03-31' }),
      ).toBe(0);
    });
  });

  /*
   * One quarter, January to March 2026, worked by hand. All GBP, VAT at 20%.
   *
   *   Sales
   *     INV1  10 Jan  1000.00 + VAT 200.00 = 1200  paid 600 on 1 Feb, 600 on 5 Apr
   *     INV2  20 Dec   500.00 + VAT 100.00 =  600  paid 600 on 15 Jan
   *     INV3  15 Mar   300.00 zero-rated   =  300  unpaid
   *     INV4   5 Feb   240.00 VAT-inclusive: 200.00 + VAT 40.00, unpaid
   *     CN1   10 Feb   credit note 100.00 (no VAT), refunded on 1 Mar
   *   Purchases
   *     BILL1 20 Jan   400.00 + VAT 80.00 = 480  paid 240 on 25 Jan
   *     EXP1  14 Feb    50.50 + VAT 10.10 = 60.60, paid on the day
   *     BILL2  2 Apr  1000.00 + VAT 200.00, after the quarter
   *
   *   Invoice basis: sales INV1, INV3, INV4, CN1 -> VAT 240.00, net 1400
   *                  purchases BILL1, EXP1      -> VAT 90.10, net 450.50
   *   Cash basis:    sales half INV1, all INV2, all CN1 -> VAT 200.00, net 900
   *                  purchases half BILL1, all EXP1     -> VAT 50.10, net 250.50
   */
  describe('VAT return boxes', () => {
    const quarter = { fromDate: '2026-01-01', toDate: '2026-03-31' };

    beforeAll(async () => {
      const vat0 = await createTaxRate(0);
      const customer = await authed(api().post('/customers'))
        .send({
          displayName: 'VAT Customer',
          customerType: 'business',
          currencyCode: 'GBP',
        })
        .expect(201);
      const vendor = await authed(api().post('/vendors'))
        .send({ displayName: 'VAT Vendor', currencyCode: 'GBP' })
        .expect(201);
      const item = await authed(api().post('/items'))
        .send({
          name: 'Consulting',
          type: 'service',
          sellable: true,
          purchasable: true,
          sellAccountId: accountIds['50002'],
          costAccountId: accountIds['40002'],
        })
        .expect(201);
      const customerId = customer.body.id;
      const vendorId = vendor.body.id;
      const itemId = parseInt(item.body.id, 10);

      const invoice = async (
        invoiceDate: string,
        rate: number,
        taxRateId: number,
        extra: Record<string, any> = {},
      ) => {
        const res = await authed(api().post('/sale-invoices'))
          .send({
            customerId,
            invoiceDate,
            dueDate: invoiceDate,
            delivered: true,
            entries: [{ index: 1, itemId, quantity: 1, rate, taxRateId }],
            ...extra,
          })
          .expect(201);
        return res.body.id;
      };
      const receive = async (
        invoiceId: number,
        paymentDate: string,
        amount: number,
      ) =>
        authed(api().post('/payments-received'))
          .send({
            customerId,
            paymentDate,
            depositAccountId: accountIds['10001'],
            entries: [{ index: 1, invoiceId, paymentAmount: amount }],
          })
          .expect(201);
      const bill = async (billDate: string, rate: number) => {
        const res = await authed(api().post('/bills'))
          .send({
            vendorId,
            billDate,
            dueDate: billDate,
            billNumber: faker.string.alphanumeric(10),
            open: true,
            entries: [
              { index: 1, itemId, quantity: 1, rate, taxRateId: vat20 },
            ],
          })
          .expect(201);
        return res.body.id;
      };

      const inv1 = await invoice('2026-01-10', 1000, vat20);
      await receive(inv1, '2026-02-01', 600);
      await receive(inv1, '2026-04-05', 600);

      const inv2 = await invoice('2025-12-20', 500, vat20);
      await receive(inv2, '2026-01-15', 600);

      await invoice('2026-03-15', 300, vat0);
      await invoice('2026-02-05', 240, vat20, { isInclusiveTax: true });

      const creditNote = await authed(api().post('/credit-notes'))
        .send({
          customerId,
          creditNoteDate: '2026-02-10',
          open: true,
          entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
        })
        .expect(201);
      await authed(api().post(`/credit-notes/${creditNote.body.id}/refunds`))
        .send({
          fromAccountId: accountIds['10001'],
          amount: 100,
          exchangeRate: 1,
          referenceNo: 'REFUND-1',
          description: 'Refund',
          date: '2026-03-01',
        })
        .expect(201);

      const bill1 = await bill('2026-01-20', 400);
      await authed(api().post('/bill-payments'))
        .send({
          vendorId,
          paymentAccountId: accountIds['10001'],
          paymentDate: '2026-01-25',
          paymentNumber: faker.string.alphanumeric(10),
          entries: [{ billId: bill1, paymentAmount: 240 }],
        })
        .expect(201);

      await createExpense({
        paymentDate: '2026-02-14',
        categories: [
          {
            index: 1,
            expenseAccountId: accountIds['40003'],
            amount: 50.5,
            taxRateId: vat20,
          },
        ],
      });
      await bill('2026-04-02', 1000);
    });

    const vatReturn = (query: Record<string, string>) =>
      authed(api().get('/reports/vat-return')).query(query);

    it('returns the boxes on invoice basis', async () => {
      const res = await vatReturn({ ...quarter, basis: 'accrual' }).expect(200);

      expect(res.body).toMatchObject({
        from_date: '2026-01-01',
        to_date: '2026-03-31',
        basis: 'accrual',
        currency_code: 'GBP',
        box1: 240,
        box2: 0,
        box3: 240,
        box4: 90.1,
        box5: 149.9,
        box6: 1400,
        box7: 450,
        box8: 0,
        box9: 0,
      });
    });

    it('returns the boxes on cash basis', async () => {
      const res = await vatReturn({ ...quarter, basis: 'cash' }).expect(200);

      expect(res.body).toMatchObject({
        basis: 'cash',
        box1: 200,
        box2: 0,
        box3: 200,
        box4: 50.1,
        box5: 149.9,
        box6: 900,
        box7: 250,
        box8: 0,
        box9: 0,
      });
    });

    it('agrees with the tax payable account for the quarter', async () => {
      // Box 3 less box 4 is what the quarter's VAT entries leave on tax payable.
      const res = await authed(
        api().get('/reports/sales-tax-liability-summary'),
      )
        .set('Accept', 'application/json')
        .query({ ...quarter, basis: 'accrual' })
        .expect(200);

      expect(res.body.data.total.tax_amount.amount).toBeCloseTo(149.9, 2);
    });

    it('defaults the basis from the VAT scheme', async () => {
      await authed(api().put('/organization'))
        .send({ vatScheme: 'cash' })
        .expect(200);
      const cash = await vatReturn(quarter).expect(200);
      expect(cash.body).toMatchObject({ basis: 'cash', box1: 200 });

      await authed(api().put('/organization'))
        .send({ vatScheme: 'standard' })
        .expect(200);
      const accrual = await vatReturn(quarter).expect(200);
      expect(accrual.body).toMatchObject({ basis: 'accrual', box1: 240 });
    });

    it('refuses a missing or inverted date range', async () => {
      await vatReturn({ basis: 'accrual' }).expect(400);
      await vatReturn({
        fromDate: '2026-03-31',
        toDate: '2026-01-01',
        basis: 'accrual',
      }).expect(400);
    });

    it('is readable by an API key holding the VAT return scope, and only that', async () => {
      const keyWith = async (scopes: string[]) => {
        const res = await authed(api().post('/api-keys/generate'))
          .send({ name: faker.string.alphanumeric(8), scopes })
          .expect(201);
        return res.body.key;
      };
      const withScope = await keyWith(['vat_return:read']);
      const withReports = await keyWith(['reports:read']);
      const asKey = (key: string) =>
        api()
          .get('/reports/vat-return')
          .query({ ...quarter, basis: 'accrual' })
          .set('organization-id', organizationId)
          .set('Authorization', `Bearer ${key}`);

      const ok = await asKey(withScope).expect(200);
      expect(ok.body.box1).toBe(240);
      await asKey(withReports).expect(403);
    });
  });

  /*
   * Another quarter, July to September 2026, worked by hand to test tax on the
   * documents that used to carry none. All GBP, VAT at 20%.
   *
   *   Sales
   *     INV5  1 Jul  1000.00 + VAT 200.00 = 1200
   *                  CN2 applied 20 Jul, paid 540 on 15 Aug, 540 on 5 Oct
   *     CN2  25 Jun  100.00 + VAT 20.00 = 120, last quarter, applied 20 Jul
   *     CN3   5 Aug   50.00 + VAT 10.00 =  60, 30 refunded on 1 Sep
   *     CN5   9 Sep   10.00 with no tax rate, unused
   *     RCT1 20 Jul  300.00 + VAT 60.00 = 360
   *     RCT2  1 Aug  120.00 VAT-inclusive: 100.00 + VAT 20.00
   *     RCT3 15 Aug  1000.00 draft, not closed
   *   Purchases
   *     BILL3 2 Jul  500.00 + VAT 100.00 = 600, VC1 applied 12 Jul, 270 paid 1 Aug
   *     VC1   8 Jul   50.00 + VAT 10.00 =  60, applied 12 Jul
   *     VC2   3 Aug  100.00 + VAT 20.00 = 120, 60 refunded on 20 Aug
   *
   *   Invoice basis:
   *     box 1: 200 - 10 (CN3) + 60 + 20                     = 270.00
   *     box 6: 1000 - 50 - 10 + 300 + 100                   = 1340
   *     box 4: 100 - 10 - 20                                = 70.00
   *     box 7: 500 - 50 - 100                               = 350
   *   Cash basis:
   *     INV5 settled 120 + 540 of 1200 = 55%: 550 + VAT 110
   *     CN2 all: -100, -20. CN3 half: -25, -5. RCT1, RCT2 all.
   *     box 1: 110 - 20 - 5 + 60 + 20                       = 165.00
   *     box 6: 550 - 100 - 25 + 300 + 100                   = 825
   *     BILL3 settled 60 + 270 of 600 = 55%: 275 + VAT 55
   *     VC1 all: -50, -10. VC2 half: -50, -10.
   *     box 4: 55 - 10 - 10                                 = 35.00
   *     box 7: 275 - 50 - 50                                = 175
   *
   *   Cross-check on cash basis, all at 20%: money in is 540 + 360 + 120 - 30
   *   = 990, a sixth of which is 165. Money out is 270 - 60 = 210, a sixth of
   *   which is 35.
   */
  describe('VAT on credits and receipts', () => {
    const quarter = { fromDate: '2026-07-01', toDate: '2026-09-30' };

    beforeAll(async () => {
      const customer = await authed(api().post('/customers'))
        .send({
          displayName: 'Credit Customer',
          customerType: 'business',
          currencyCode: 'GBP',
        })
        .expect(201);
      const vendor = await authed(api().post('/vendors'))
        .send({ displayName: 'Credit Vendor', currencyCode: 'GBP' })
        .expect(201);
      const item = await authed(api().post('/items'))
        .send({
          name: 'Credit Consulting',
          type: 'service',
          sellable: true,
          purchasable: true,
          sellAccountId: accountIds['50002'],
          costAccountId: accountIds['40002'],
        })
        .expect(201);
      const customerId = customer.body.id;
      const vendorId = vendor.body.id;
      const itemId = parseInt(item.body.id, 10);
      const lines = (rate: number, taxed = true) => [
        {
          index: 1,
          itemId,
          quantity: 1,
          rate,
          ...(taxed ? { taxRateId: vat20 } : {}),
        },
      ];

      const invoice = await authed(api().post('/sale-invoices'))
        .send({
          customerId,
          invoiceDate: '2026-07-01',
          dueDate: '2026-07-01',
          delivered: true,
          entries: lines(1000),
        })
        .expect(201);
      const inv5 = invoice.body.id;

      const creditNote = async (
        creditNoteDate: string,
        rate: number,
        taxed = true,
      ) => {
        const res = await authed(api().post('/credit-notes'))
          .send({
            customerId,
            creditNoteDate,
            open: true,
            entries: lines(rate, taxed),
          })
          .expect(201);
        return res.body.id;
      };
      const cn2 = await creditNote('2026-06-25', 100);
      await authed(api().post(`/credit-notes/${cn2}/apply-invoices`))
        .send({
          date: '2026-07-20',
          entries: [{ invoiceId: inv5, amount: 120 }],
        })
        .expect(201);

      const receive = (paymentDate: string, paymentAmount: number) =>
        authed(api().post('/payments-received'))
          .send({
            customerId,
            paymentDate,
            depositAccountId: accountIds['10001'],
            entries: [{ index: 1, invoiceId: inv5, paymentAmount }],
          })
          .expect(201);
      await receive('2026-08-15', 540);
      await receive('2026-10-05', 540);

      const cn3 = await creditNote('2026-08-05', 50);
      await authed(api().post(`/credit-notes/${cn3}/refunds`))
        .send({
          fromAccountId: accountIds['10001'],
          amount: 30,
          exchangeRate: 1,
          referenceNo: 'REFUND-2',
          description: 'Refund',
          date: '2026-09-01',
        })
        .expect(201);
      await creditNote('2026-09-09', 10, false);

      const receipt = (body: Record<string, any>) =>
        authed(api().post('/sale-receipts'))
          .send({
            customerId,
            depositAccountId: accountIds['10001'],
            receiptNumber: faker.string.alphanumeric(10),
            closed: true,
            ...body,
          })
          .expect(201);
      await receipt({ receiptDate: '2026-07-20', entries: lines(300) });
      await receipt({
        receiptDate: '2026-08-01',
        isInclusiveTax: true,
        entries: lines(120),
      });
      await receipt({
        receiptDate: '2026-08-15',
        closed: false,
        entries: lines(1000),
      });

      const bill = await authed(api().post('/bills'))
        .send({
          vendorId,
          billDate: '2026-07-02',
          dueDate: '2026-07-02',
          billNumber: faker.string.alphanumeric(10),
          open: true,
          entries: lines(500),
        })
        .expect(201);
      const vendorCredit = async (vendorCreditDate: string, rate: number) => {
        const res = await authed(api().post('/vendor-credits'))
          .send({
            vendorId,
            exchangeRate: 1,
            vendorCreditDate,
            open: true,
            entries: lines(rate),
          })
          .expect(201);
        return res.body.id;
      };
      const vc1 = await vendorCredit('2026-07-08', 50);
      await authed(api().post(`/vendor-credits/${vc1}/apply-to-bills`))
        .send({
          date: '2026-07-12',
          entries: [{ billId: bill.body.id, amount: 60 }],
        })
        .expect(201);
      await authed(api().post('/bill-payments'))
        .send({
          vendorId,
          paymentAccountId: accountIds['10001'],
          paymentDate: '2026-08-01',
          paymentNumber: faker.string.alphanumeric(10),
          entries: [{ billId: bill.body.id, paymentAmount: 270 }],
        })
        .expect(201);

      const vc2 = await vendorCredit('2026-08-03', 100);
      await authed(api().post(`/vendor-credits/${vc2}/refund`))
        .send({
          depositAccountId: accountIds['10001'],
          amount: 60,
          exchangeRate: 1,
          referenceNo: 'REFUND-3',
          description: 'Refund',
          date: '2026-08-20',
        })
        .expect(201);
    });

    const vatReturn = (basis: string) =>
      authed(api().get('/reports/vat-return'))
        .query({ ...quarter, basis })
        .expect(200);

    it('returns the boxes on invoice basis', async () => {
      const res = await vatReturn('accrual');

      expect(res.body).toMatchObject({
        box1: 270,
        box2: 0,
        box3: 270,
        box4: 70,
        box5: 200,
        box6: 1340,
        box7: 350,
        box8: 0,
        box9: 0,
      });
    });

    it('returns the boxes on cash basis, counting credits applied', async () => {
      const res = await vatReturn('cash');

      expect(res.body).toMatchObject({
        box1: 165,
        box2: 0,
        box3: 165,
        box4: 35,
        box5: 130,
        box6: 825,
        box7: 175,
        box8: 0,
        box9: 0,
      });
    });

    it('agrees with the tax payable account on invoice basis', async () => {
      const res = await authed(
        api().get('/reports/sales-tax-liability-summary'),
      )
        .set('Accept', 'application/json')
        .query({ ...quarter, basis: 'accrual' })
        .expect(200);

      expect(res.body.data.total.tax_amount.amount).toBeCloseTo(200, 2);
    });
  });

  /*
   * Worked by hand. The bill is 500 + 100 VAT = 600 and is paid in full. A
   * 100 + 20 VAT = 120 credit is applied to it too, which the books allowed
   * while balances never moved, so 720 settles a 600 bill.
   *
   * The bill counts once: 100 VAT, 500 net. The credit takes back 20 and 100.
   * Box 4 = 100 - 20 = 80, box 7 = 500 - 100 = 400.
   * Uncapped, the bill's share is 720 / 600 = 1.2, giving 100 and 500.
   */
  describe('a bill paid and credited in one period, on cash basis', () => {
    const quarter = { fromDate: '2024-04-01', toDate: '2024-06-30' };

    beforeAll(async () => {
      const vendor = await authed(api().post('/vendors'))
        .send({ displayName: 'Twice Settled Vendor', currencyCode: 'GBP' })
        .expect(201);
      const item = await authed(api().post('/items'))
        .send({
          name: 'Twice Settled Item',
          type: 'service',
          sellable: true,
          purchasable: true,
          sellAccountId: accountIds['50002'],
          costAccountId: accountIds['40002'],
        })
        .expect(201);
      const vendorId = vendor.body.id;
      const entries = (rate: number) => [
        {
          index: 1,
          itemId: parseInt(item.body.id, 10),
          quantity: 1,
          rate,
          taxRateId: vat20,
        },
      ];
      const bill = await authed(api().post('/bills'))
        .send({
          vendorId,
          billDate: '2024-04-10',
          dueDate: '2024-04-10',
          billNumber: faker.string.alphanumeric(10),
          open: true,
          entries: entries(500),
        })
        .expect(201);
      await authed(api().post('/bill-payments'))
        .send({
          vendorId,
          paymentDate: '2024-05-01',
          paymentAccountId: accountIds['10001'],
          paymentNumber: faker.string.alphanumeric(10),
          amount: 600,
          entries: [{ billId: bill.body.id, paymentAmount: 600 }],
        })
        .expect(201);
      const credit = await authed(api().post('/vendor-credits'))
        .send({
          vendorId,
          vendorCreditDate: '2024-05-02',
          vendorCreditNumber: faker.string.alphanumeric(10),
          open: true,
          entries: entries(100),
        })
        .expect(201);

      // Straight to the database: the API rightly refuses this today.
      const tenantDb = knex({
        client: 'mysql',
        connection: {
          host: process.env.DB_HOST,
          port: Number(process.env.DB_PORT),
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: `bigcapital_tenant_${organizationId}`,
        },
      });
      await tenantDb('VENDOR_CREDIT_APPLIED_BILL').insert({
        BILL_ID: bill.body.id,
        VENDOR_CREDIT_ID: credit.body.id,
        AMOUNT: 120,
        DATE: '2024-05-03',
      });
      await tenantDb.destroy();
    });

    it('counts the bill once', async () => {
      const res = await authed(api().get('/reports/vat-return'))
        .query({ ...quarter, basis: 'cash' })
        .expect(200);

      expect(res.body).toMatchObject({
        box1: 0,
        box4: 80,
        box5: 80,
        box7: 400,
      });
    });
  });

  /*
   * Worked by hand: January to March 2023, all GBP, at the seeded UK rates.
   *
   *   Sales
   *     INV6  10 Jan  500.00 standard + VAT 100.00, 80.00 outside the scope; unpaid
   *     RCT4  12 Jan   30.00 zero-rated, 60.00 outside the scope
   *     CN6   20 Jan   20.00 outside the scope
   *   Purchases
   *     BILL4 15 Jan  200.00 standard + VAT 40.00, 300.00 outside the scope
   *                   = 540, 270 paid on 1 Feb
   *     EXP2   5 Feb  100.00 zero-rated, 40.00 exempt, 25.00 outside the scope
   *     EXP3   6 Feb   70.00 outside the scope
   *
   *   Invoice basis:
   *     box 1: 100.00; box 6: 500 + 30 = 530
   *     box 4:  40.00; box 7: 200 + 100 + 40 = 340
   *   Cash basis: INV6 unpaid; BILL4 half settled, so half its 200 and 40.
   *     box 1: 0; box 6: 30
   *     box 4: 20.00; box 7: 100 + 140 = 240
   */
  describe('lines outside the scope of VAT', () => {
    const quarter = { fromDate: '2023-01-01', toDate: '2023-03-31' };

    beforeAll(async () => {
      const res = await authed(api().get('/tax-rates')).expect(200);
      const rates = res.body.data ?? res.body;
      const rateId = (code: string) =>
        rates.find((rate: any) => rate.code === code).id;
      const standard = rateId('VAT-STANDARD');
      const zero = rateId('VAT-ZERO');
      const exempt = rateId('VAT-EXEMPT');
      const outside = rateId('VAT-OUTSIDE-SCOPE');

      const customer = await authed(api().post('/customers'))
        .send({
          displayName: 'Scope Customer',
          customerType: 'business',
          currencyCode: 'GBP',
        })
        .expect(201);
      const vendor = await authed(api().post('/vendors'))
        .send({ displayName: 'Scope Vendor', currencyCode: 'GBP' })
        .expect(201);
      const item = await authed(api().post('/items'))
        .send({
          name: 'Scope Item',
          type: 'service',
          sellable: true,
          purchasable: true,
          sellAccountId: accountIds['50002'],
          costAccountId: accountIds['40002'],
        })
        .expect(201);
      const customerId = customer.body.id;
      const vendorId = vendor.body.id;
      const itemId = parseInt(item.body.id, 10);
      const lines = (...charged: Array<[number, number]>) =>
        charged.map(([rate, taxRateId], index) => ({
          index: index + 1,
          itemId,
          quantity: 1,
          rate,
          taxRateId,
        }));

      await authed(api().post('/sale-invoices'))
        .send({
          customerId,
          invoiceDate: '2023-01-10',
          dueDate: '2023-01-10',
          delivered: true,
          entries: lines([500, standard], [80, outside]),
        })
        .expect(201);
      await authed(api().post('/sale-receipts'))
        .send({
          customerId,
          depositAccountId: accountIds['10001'],
          receiptNumber: faker.string.alphanumeric(10),
          receiptDate: '2023-01-12',
          closed: true,
          entries: lines([30, zero], [60, outside]),
        })
        .expect(201);
      await authed(api().post('/credit-notes'))
        .send({
          customerId,
          creditNoteDate: '2023-01-20',
          open: true,
          entries: lines([20, outside]),
        })
        .expect(201);

      const bill = await authed(api().post('/bills'))
        .send({
          vendorId,
          billDate: '2023-01-15',
          dueDate: '2023-01-15',
          billNumber: faker.string.alphanumeric(10),
          open: true,
          entries: lines([200, standard], [300, outside]),
        })
        .expect(201);
      await authed(api().post('/bill-payments'))
        .send({
          vendorId,
          paymentAccountId: accountIds['10001'],
          paymentDate: '2023-02-01',
          paymentNumber: faker.string.alphanumeric(10),
          entries: [{ billId: bill.body.id, paymentAmount: 270 }],
        })
        .expect(201);

      const expenseLine = (
        index: number,
        amount: number,
        taxRateId: number,
      ) => ({
        index,
        expenseAccountId: accountIds['40003'],
        amount,
        taxRateId,
      });
      await createExpense({
        paymentDate: '2023-02-05',
        categories: [
          expenseLine(1, 100, zero),
          expenseLine(2, 40, exempt),
          expenseLine(3, 25, outside),
        ],
      });
      await createExpense({
        paymentDate: '2023-02-06',
        categories: [expenseLine(1, 70, outside)],
      });
    });

    const vatReturn = (basis: string) =>
      authed(api().get('/reports/vat-return'))
        .query({ ...quarter, basis })
        .expect(200);

    it('leaves them out of boxes 6 and 7 on invoice basis', async () => {
      const res = await vatReturn('accrual');

      expect(res.body).toMatchObject({
        box1: 100,
        box3: 100,
        box4: 40,
        box5: 60,
        box6: 530,
        box7: 340,
      });
    });

    it('leaves them out of boxes 6 and 7 on cash basis', async () => {
      const res = await vatReturn('cash');

      expect(res.body).toMatchObject({
        box1: 0,
        box3: 0,
        box4: 20,
        box5: 20,
        box6: 30,
        box7: 240,
      });
    });

    it("won't let the outside-the-scope rate's code be changed, so the boxes stay put", async () => {
      const res = await authed(api().get('/tax-rates')).expect(200);
      const rates = res.body.data ?? res.body;
      const outside = rates.find(
        (rate: any) => rate.code === 'VAT-OUTSIDE-SCOPE',
      );

      const refused = await authed(api().put(`/tax-rates/${outside.id}`))
        .send({
          name: outside.name,
          code: 'NO-VAT',
          rate: outside.rate,
          active: true,
        })
        .expect(400);
      expect(refused.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: 'TAX_CODE_LOCKED' }),
        ]),
      );

      const after = await vatReturn('accrual');
      expect(after.body).toMatchObject({ box6: 530, box7: 340 });
    });
  });

  /*
   * Worked by hand: April to June 2023, all GBP, at the seeded UK rates. Each
   * document mixes a standard-rated line with one outside the scope of VAT.
   *
   *   Sales
   *     INV7  10 Apr  VAT-inclusive: 240.00 standard (200.00 + VAT 40.00),
   *                   60.00 outside the scope; total 300, 150 paid on 1 May
   *   Purchases
   *     BILL5 15 Apr  200.00 standard, 300.00 outside the scope, less a 50.00
   *                   document discount. The discount is a tenth of the lines,
   *                   so each line gives up a tenth: 180 + VAT 36.00, and 270.
   *                   Total 450 + 36 = 486, 243 paid on 1 Jun
   *
   *   Invoice basis:
   *     box 1: 40.00; box 6: 200   (not 260 inclusive, nor 208 by the share
   *                                 of a tax-inclusive line)
   *     box 4: 36.00; box 7: 180   (not 200 before the discount)
   *   Cash basis: both documents half settled.
   *     box 1: 20.00; box 6: 100
   *     box 4: 18.00; box 7: 90
   */
  describe('tax-inclusive and discounted documents with a line outside the scope', () => {
    const quarter = { fromDate: '2023-04-01', toDate: '2023-06-30' };

    beforeAll(async () => {
      const res = await authed(api().get('/tax-rates')).expect(200);
      const rates = res.body.data ?? res.body;
      const rateId = (code: string) =>
        rates.find((rate: any) => rate.code === code).id;
      const standard = rateId('VAT-STANDARD');
      const outside = rateId('VAT-OUTSIDE-SCOPE');

      const customer = await authed(api().post('/customers'))
        .send({
          displayName: 'Inclusive Customer',
          customerType: 'business',
          currencyCode: 'GBP',
        })
        .expect(201);
      const vendor = await authed(api().post('/vendors'))
        .send({ displayName: 'Discount Vendor', currencyCode: 'GBP' })
        .expect(201);
      const item = await authed(api().post('/items'))
        .send({
          name: 'Inclusive Item',
          type: 'service',
          sellable: true,
          purchasable: true,
          sellAccountId: accountIds['50002'],
          costAccountId: accountIds['40002'],
        })
        .expect(201);
      const customerId = customer.body.id;
      const vendorId = vendor.body.id;
      const itemId = parseInt(item.body.id, 10);
      const lines = (...charged: Array<[number, number]>) =>
        charged.map(([rate, taxRateId], index) => ({
          index: index + 1,
          itemId,
          quantity: 1,
          rate,
          taxRateId,
        }));

      const invoice = await authed(api().post('/sale-invoices'))
        .send({
          customerId,
          invoiceDate: '2023-04-10',
          dueDate: '2023-04-10',
          delivered: true,
          isInclusiveTax: true,
          entries: lines([240, standard], [60, outside]),
        })
        .expect(201);
      await authed(api().post('/payments-received'))
        .send({
          customerId,
          paymentDate: '2023-05-01',
          depositAccountId: accountIds['10001'],
          entries: [
            { index: 1, invoiceId: invoice.body.id, paymentAmount: 150 },
          ],
        })
        .expect(201);

      const bill = await authed(api().post('/bills'))
        .send({
          vendorId,
          billDate: '2023-04-15',
          dueDate: '2023-04-15',
          billNumber: faker.string.alphanumeric(10),
          open: true,
          discountType: 'amount',
          discount: 50,
          entries: lines([200, standard], [300, outside]),
        })
        .expect(201);
      await authed(api().post('/bill-payments'))
        .send({
          vendorId,
          paymentAccountId: accountIds['10001'],
          paymentDate: '2023-06-01',
          paymentNumber: faker.string.alphanumeric(10),
          entries: [{ billId: bill.body.id, paymentAmount: 243 }],
        })
        .expect(201);
    });

    const vatReturn = (basis: string) =>
      authed(api().get('/reports/vat-return'))
        .query({ ...quarter, basis })
        .expect(200);

    it('returns the boxes on invoice basis', async () => {
      const res = await vatReturn('accrual');

      expect(res.body).toMatchObject({
        box1: 40,
        box3: 40,
        box4: 36,
        box5: 4,
        box6: 200,
        box7: 180,
      });
    });

    it('returns the boxes on cash basis', async () => {
      const res = await vatReturn('cash');

      expect(res.body).toMatchObject({
        box1: 20,
        box3: 20,
        box4: 18,
        box5: 2,
        box6: 100,
        box7: 90,
      });
    });
  });
});
