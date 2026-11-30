import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';
import {
  authHeaders,
  cancelTransactionsLock,
  createServiceItem,
  createTaxRate,
  createVendor,
  expectBalanced,
  expectLegs,
  fetchLegs,
  getBaseCurrency,
} from './_utils/gl';

describe('GL entries — Purchases transactions (e2e)', () => {
  let baseCurrency: string;
  let vendorId: number;
  let foreignVendorId: number;
  let itemId: number;
  let taxRate10: number;

  beforeAll(async () => {
    await cancelTransactionsLock();

    baseCurrency = await getBaseCurrency();
    vendorId = await createVendor(baseCurrency);
    foreignVendorId = await createVendor('EUR');
    itemId = await createServiceItem();
    taxRate10 = await createTaxRate(10);
  });

  describe('Bill', () => {
    const createBill = async (overrides: Record<string, any> = {}) => {
      const res = await request(app.getHttpServer())
        .post('/bills')
        .set(authHeaders())
        .send({
          vendorId,
          billDate: '2023-01-01',
          dueDate: '2023-02-01',
          billNumber: faker.string.alphanumeric(10),
          referenceNo: 'REF-000201',
          open: true,
          discountType: 'percentage',
          discount: 10,
          branchId: 1,
          warehouseId: 1,
          entries: [
            {
              index: 1,
              itemId,
              quantity: 2,
              rate: 1000,
              description: 'Item description...',
            },
          ],
          ...overrides,
        })
        .expect(201);

      return res.body.id;
    };

    it('posts a balanced journal for a plain opened bill with discount', async () => {
      const billId = await createBill();

      const legs = await fetchLegs('Bill', billId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, credit: 1800 },
          { accountCode: '40002', debit: 2000 },
          { accountCode: '40009', credit: 200 },
        ],
        'Bill',
      );
    });

    it('posts a balanced journal for a tax-exclusive bill', async () => {
      const billId = await createBill({
        entries: [
          {
            index: 1,
            itemId,
            quantity: 2,
            rate: 1000,
            taxRateId: taxRate10,
            description: 'Item description...',
          },
        ],
      });

      const legs = await fetchLegs('Bill', billId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, credit: 1980 },
          { accountCode: '40002', debit: 2000 },
          { accountCode: '20006', debit: 180 },
          { accountCode: '40009', credit: 200 },
        ],
        'Bill',
      );
    });

    it('posts a balanced journal for a tax-inclusive bill', async () => {
      const billId = await createBill({
        isInclusiveTax: true,
        entries: [
          {
            index: 1,
            itemId,
            quantity: 2,
            rate: 1000,
            taxRateId: taxRate10,
            description: 'Item description...',
          },
        ],
      });

      const legs = await fetchLegs('Bill', billId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, credit: 1800 },
          { accountCode: '40002', debit: 1818.18 },
          { accountCode: '20006', debit: 163.64 },
          { accountCode: '40009', credit: 181.82 },
        ],
        'Bill',
      );
    });

    it('posts a balanced journal for a bill with adjustment', async () => {
      const billId = await createBill({
        adjustment: 50,
      });

      const legs = await fetchLegs('Bill', billId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, credit: 1850 },
          { accountCode: '40002', debit: 2000 },
          { accountCode: '40009', credit: 200 },
          { accountCode: '40011', debit: 50 },
        ],
        'Bill',
      );
    });

    it('posts a balanced journal for a multi-currency tax-exclusive bill', async () => {
      const billId = await createBill({
        vendorId: foreignVendorId,
        exchangeRate: 1.2,
        entries: [
          {
            index: 1,
            itemId,
            quantity: 1,
            rate: 1000,
            taxRateId: taxRate10,
            description: 'Item description...',
          },
        ],
      });

      const legs = await fetchLegs('Bill', billId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { contactId: foreignVendorId, credit: 1188 },
          { accountCode: '40002', debit: 1200 },
          { accountCode: '20006', debit: 108 },
          { accountCode: '40009', credit: 120 },
        ],
        'Bill',
      );
    });
  });

  describe('Bill Payment', () => {
    it('posts a balanced journal for a bill payment', async () => {
      const billRes = await request(app.getHttpServer())
        .post('/bills')
        .set(authHeaders())
        .send({
          vendorId,
          billDate: '2023-01-01',
          dueDate: '2023-02-01',
          billNumber: faker.string.alphanumeric(10),
          referenceNo: 'REF-000201',
          open: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            {
              index: 1,
              itemId,
              quantity: 1,
              rate: 1000,
              description: 'Item description...',
            },
          ],
        })
        .expect(201);

      const paymentRes = await request(app.getHttpServer())
        .post('/bill-payments')
        .set(authHeaders())
        .send({
          vendorId,
          paymentAccountId: await accountIdByCode('10001'),
          paymentDate: '2023-01-01',
          paymentNumber: faker.string.alphanumeric(10),
          branchId: 1,
          entries: [{ billId: billRes.body.id, paymentAmount: 1000 }],
        })
        .expect(201);

      const legs = await fetchLegs('BillPayment', paymentRes.body.id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, debit: 1000 },
          { accountCode: '10001', credit: 1000 },
        ],
        'BillPayment',
      );
    });
  });

  describe('Vendor Credit', () => {
    it('posts a balanced journal for an opened vendor credit with discount', async () => {
      const res = await request(app.getHttpServer())
        .post('/vendor-credits')
        .set(authHeaders())
        .send({
          vendorId,
          exchangeRate: 1,
          vendorCreditNumber: faker.string.uuid(),
          vendorCreditDate: '2025-01-01',
          open: true,
          entries: [
            {
              index: 1,
              itemId,
              quantity: 1,
              rate: 1000,
              description: "It's description here.",
            },
          ],
          discount: '100',
          discountType: 'amount',
          branchId: 1,
          warehouseId: 1,
        })
        .expect(201);

      const legs = await fetchLegs('VendorCredit', res.body.id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, debit: 900 },
          { accountCode: '40002', credit: 1000 },
          { accountCode: '40009', debit: 100 },
        ],
        'VendorCredit',
      );
    });

    const createVendorCredit = async (overrides: Record<string, any> = {}) => {
      const res = await request(app.getHttpServer())
        .post('/vendor-credits')
        .set(authHeaders())
        .send({
          vendorId,
          exchangeRate: 1,
          vendorCreditNumber: faker.string.uuid(),
          vendorCreditDate: '2025-01-01',
          open: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            { index: 1, itemId, quantity: 1, rate: 1000, taxRateId: taxRate10 },
          ],
          ...overrides,
        })
        .expect(201);

      return res.body.id;
    };
    const getVendorCredit = async (id: number) => {
      const res = await request(app.getHttpServer())
        .get(`/vendor-credits/${id}`)
        .set(authHeaders())
        .set('Accept', 'application/json')
        .expect(200);

      return res.body;
    };

    it('posts the VAT on a tax-exclusive vendor credit out of tax payable', async () => {
      const id = await createVendorCredit();
      const legs = await fetchLegs('VendorCredit', id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, debit: 1100 },
          { accountCode: '40002', credit: 1000 },
          { accountCode: '20006', credit: 100 },
        ],
        'VendorCredit',
      );
      expect(await getVendorCredit(id)).toMatchObject({
        total: 1100,
        tax_amount_withheld: 100,
        credits_remaining: 1100,
      });
    });

    it('takes the VAT out of a tax-inclusive vendor credit', async () => {
      const id = await createVendorCredit({ isInclusiveTax: true });
      const legs = await fetchLegs('VendorCredit', id);
      const vat = 1000 - 1000 / 1.1;

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, debit: 1000 },
          { accountCode: '40002', credit: 1000 - vat },
          { accountCode: '20006', credit: vat },
        ],
        'VendorCredit',
      );
      expect((await getVendorCredit(id)).credits_remaining).toBe(1000);
    });

    it('drops the VAT when an edit removes the tax rate', async () => {
      const id = await createVendorCredit();
      await request(app.getHttpServer())
        .put(`/vendor-credits/${id}`)
        .set(authHeaders())
        .send({
          vendorId,
          exchangeRate: 1,
          vendorCreditDate: '2025-01-01',
          open: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            {
              id: (await getVendorCredit(id)).entries[0].id,
              index: 1,
              itemId,
              quantity: 1,
              rate: 1000,
            },
          ],
        })
        .expect(200);
      const legs = await fetchLegs('VendorCredit', id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '20001', contactId: vendorId, debit: 1000 },
          { accountCode: '40002', credit: 1000 },
        ],
        'VendorCredit',
      );
    });

    it('refunds the whole credit, VAT included', async () => {
      const id = await createVendorCredit();
      const refund = await request(app.getHttpServer())
        .post(`/vendor-credits/${id}/refund`)
        .set(authHeaders())
        .send({
          depositAccountId: await accountIdByCode('10001'),
          amount: 1100,
          exchangeRate: 1,
          referenceNo: 'REFUND',
          description: 'Refund',
          date: '2025-02-01',
        })
        .expect(201);

      expect((await getVendorCredit(id)).credits_remaining).toBe(0);

      const refundLegs = await fetchLegs('RefundVendorCredit', refund.body.id);
      expectBalanced(refundLegs);
      expectLegs(
        refundLegs,
        [
          { accountCode: '20001', contactId: vendorId, credit: 1100 },
          { accountCode: '10001', debit: 1100 },
        ],
        'RefundVendorCredit',
      );

      await request(app.getHttpServer())
        .delete(`/vendor-credits/refunds/${refund.body.id}`)
        .set(authHeaders())
        .expect(200);
      expect((await getVendorCredit(id)).credits_remaining).toBe(1100);
    });

    it('applies the whole credit, VAT included, to a taxed bill', async () => {
      const id = await createVendorCredit();
      const bill = await request(app.getHttpServer())
        .post('/bills')
        .set(authHeaders())
        .send({
          vendorId,
          billDate: '2025-01-01',
          dueDate: '2025-02-01',
          billNumber: faker.string.uuid(),
          open: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            { index: 1, itemId, quantity: 1, rate: 1000, taxRateId: taxRate10 },
          ],
        })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/vendor-credits/${id}/apply-to-bills`)
        .set(authHeaders())
        .send({ entries: [{ billId: bill.body.id, amount: 1100 }] })
        .expect(201);

      expect((await getVendorCredit(id)).credits_remaining).toBe(0);

      const after = await request(app.getHttpServer())
        .get(`/bills/${bill.body.id}`)
        .set(authHeaders())
        .set('Accept', 'application/json')
        .expect(200);
      expect(after.body.due_amount).toBe(0);

      const applied = await request(app.getHttpServer())
        .get(`/vendor-credits/${id}/applied-bills`)
        .set(authHeaders())
        .expect(200);
      await request(app.getHttpServer())
        .delete(`/vendor-credits/applied-bills/${applied.body[0].id}`)
        .set(authHeaders())
        .expect(200);
      expect((await getVendorCredit(id)).credits_remaining).toBe(1100);
    });

    it('refuses a tax rate that does not exist', async () => {
      await request(app.getHttpServer())
        .post('/vendor-credits')
        .set(authHeaders())
        .send({
          vendorId,
          exchangeRate: 1,
          vendorCreditNumber: faker.string.uuid(),
          vendorCreditDate: '2025-01-01',
          open: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            { index: 1, itemId, quantity: 1, rate: 100, taxRateId: 999999 },
          ],
        })
        .expect(400);
    });
  });
});
