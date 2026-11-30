import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';
import {
  authHeaders,
  cancelTransactionsLock,
  createCustomer,
  createServiceItem,
  createTaxRate,
  expectBalanced,
  expectLegs,
  fetchLegs,
  getBaseCurrency,
} from './_utils/gl';

describe('GL entries — Sales transactions (e2e)', () => {
  let baseCurrency: string;
  let customerId: number;
  let foreignCustomerId: number;
  let itemId: number;
  let taxRate10: number;

  beforeAll(async () => {
    await cancelTransactionsLock();

    baseCurrency = await getBaseCurrency();
    customerId = await createCustomer(baseCurrency);
    foreignCustomerId = await createCustomer('EUR');
    itemId = await createServiceItem();
    taxRate10 = await createTaxRate(10);
  });

  describe('Sale Invoice', () => {
    const createInvoice = async (overrides: Record<string, any> = {}) => {
      const res = await request(app.getHttpServer())
        .post('/sale-invoices')
        .set(authHeaders())
        .send({
          customerId,
          invoiceDate: '2023-01-01',
          dueDate: '2023-02-01',
          invoiceNo: faker.string.uuid(),
          referenceNo: 'REF-000201',
          delivered: true,
          discountType: 'percentage',
          discount: 10,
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
          ...overrides,
        })
        .expect(201);

      return res.body.id;
    };

    it('posts a balanced journal for a plain delivered invoice with discount', async () => {
      const invoiceId = await createInvoice();

      const legs = await fetchLegs('SaleInvoice', invoiceId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10007', contactId: customerId, debit: 900 },
          { accountCode: '50002', credit: 1000 },
          { accountCode: '40008', debit: 100 },
        ],
        'SaleInvoice',
      );
    });

    it('posts a balanced journal for a tax-exclusive invoice', async () => {
      const invoiceId = await createInvoice({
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

      const legs = await fetchLegs('SaleInvoice', invoiceId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10007', contactId: customerId, debit: 990 },
          { accountCode: '50002', credit: 1000 },
          { accountCode: '20006', credit: 90 },
          { accountCode: '40008', debit: 100 },
        ],
        'SaleInvoice',
      );
    });

    it('posts a balanced journal for a tax-inclusive invoice', async () => {
      const invoiceId = await createInvoice({
        isInclusiveTax: true,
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

      const legs = await fetchLegs('SaleInvoice', invoiceId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10007', contactId: customerId, debit: 900 },
          { accountCode: '50002', credit: 909.09 },
          { accountCode: '20006', credit: 81.82 },
          { accountCode: '40008', debit: 90.91 },
        ],
        'SaleInvoice',
      );
    });

    it('posts a balanced journal for an invoice with adjustment', async () => {
      const invoiceId = await createInvoice({
        adjustment: 50,
      });

      const legs = await fetchLegs('SaleInvoice', invoiceId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10007', contactId: customerId, debit: 950 },
          { accountCode: '50002', credit: 1000 },
          { accountCode: '40008', debit: 100 },
          { accountCode: '40010', credit: 50 },
        ],
        'SaleInvoice',
      );
    });

    it('posts a balanced journal for a multi-currency tax-exclusive invoice', async () => {
      const invoiceId = await createInvoice({
        customerId: foreignCustomerId,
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

      const legs = await fetchLegs('SaleInvoice', invoiceId);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { contactId: foreignCustomerId, debit: 1188 },
          { accountCode: '50002', credit: 1200 },
          { accountCode: '20006', credit: 108 },
          { accountCode: '40008', debit: 120 },
        ],
        'SaleInvoice',
      );
    });
  });

  describe('Sale Receipt', () => {
    it('posts a balanced journal for a closed sale receipt with discount', async () => {
      const res = await request(app.getHttpServer())
        .post('/sale-receipts')
        .set(authHeaders())
        .send({
          customerId,
          depositAccountId: await accountIdByCode('10001'),
          receiptDate: '2022-02-02',
          receiptNumber: faker.string.uuid(),
          referenceNo: '123',
          closed: true,
          discount: 100,
          discountType: 'amount',
          branchId: 1,
          warehouseId: 1,
          entries: [
            {
              index: 1,
              itemId,
              quantity: 1,
              rate: 2000,
              description: 'asdfsadf',
            },
          ],
        })
        .expect(201);

      const legs = await fetchLegs('SaleReceipt', res.body.id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10001', debit: 1900 },
          { accountCode: '50002', credit: 2000 },
          { accountCode: '40008', debit: 100 },
        ],
        'SaleReceipt',
      );
    });

    const createReceipt = async (overrides: Record<string, any> = {}) => {
      const res = await request(app.getHttpServer())
        .post('/sale-receipts')
        .set(authHeaders())
        .send({
          customerId,
          depositAccountId: await accountIdByCode('10001'),
          receiptDate: '2022-02-02',
          receiptNumber: faker.string.uuid(),
          closed: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            { index: 1, itemId, quantity: 1, rate: 2000, taxRateId: taxRate10 },
          ],
          ...overrides,
        })
        .expect(201);

      return res.body.id;
    };

    it('posts the VAT on a tax-exclusive receipt to tax payable', async () => {
      const id = await createReceipt();
      const legs = await fetchLegs('SaleReceipt', id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10001', debit: 2200 },
          { accountCode: '50002', credit: 2000 },
          { accountCode: '20006', credit: 200 },
        ],
        'SaleReceipt',
      );
      const receipt = await request(app.getHttpServer())
        .get(`/sale-receipts/${id}`)
        .set(authHeaders())
        .set('Accept', 'application/json')
        .expect(200);
      expect(receipt.body).toMatchObject({
        total: 2200,
        tax_amount_withheld: 200,
      });
    });

    it('takes the VAT out of a tax-inclusive receipt', async () => {
      const id = await createReceipt({ isInclusiveTax: true });
      const legs = await fetchLegs('SaleReceipt', id);
      const vat = 2000 - 2000 / 1.1;

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10001', debit: 2000 },
          { accountCode: '50002', credit: 2000 - vat },
          { accountCode: '20006', credit: vat },
        ],
        'SaleReceipt',
      );
    });

    it('drops the VAT when an edit removes the tax rate', async () => {
      const id = await createReceipt();
      const before = await request(app.getHttpServer())
        .get(`/sale-receipts/${id}`)
        .set(authHeaders())
        .set('Accept', 'application/json')
        .expect(200);
      await request(app.getHttpServer())
        .put(`/sale-receipts/${id}`)
        .set(authHeaders())
        .send({
          customerId,
          depositAccountId: await accountIdByCode('10001'),
          receiptDate: '2022-02-02',
          closed: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            {
              id: before.body.entries[0].id,
              index: 1,
              itemId,
              quantity: 1,
              rate: 2000,
            },
          ],
        })
        .expect(200);
      const legs = await fetchLegs('SaleReceipt', id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10001', debit: 2000 },
          { accountCode: '50002', credit: 2000 },
        ],
        'SaleReceipt',
      );
    });

    it('refuses a tax rate that does not exist', async () => {
      await request(app.getHttpServer())
        .post('/sale-receipts')
        .set(authHeaders())
        .send({
          customerId,
          depositAccountId: await accountIdByCode('10001'),
          receiptDate: '2022-02-02',
          receiptNumber: faker.string.uuid(),
          closed: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            { index: 1, itemId, quantity: 1, rate: 100, taxRateId: 999999 },
          ],
        })
        .expect(400);
    });
  });

  describe('Payment Received', () => {
    it('posts a balanced journal for a payment received against an invoice', async () => {
      const invoiceRes = await request(app.getHttpServer())
        .post('/sale-invoices')
        .set(authHeaders())
        .send({
          customerId,
          invoiceDate: '2023-01-01',
          dueDate: '2023-02-01',
          invoiceNo: faker.string.uuid(),
          referenceNo: 'REF-000201',
          delivered: true,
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
        .post('/payments-received')
        .set(authHeaders())
        .send({
          customerId,
          paymentDate: '2023-01-01',
          exchangeRate: 1,
          referenceNo: faker.string.uuid(),
          depositAccountId: await accountIdByCode('10001'),
          paymentReceiveNo: faker.string.uuid(),
          statement: 'Payment received for invoice',
          entries: [
            { index: 1, invoiceId: invoiceRes.body.id, paymentAmount: 1000 },
          ],
          branchId: 1,
        })
        .expect(201);

      const legs = await fetchLegs('PaymentReceive', paymentRes.body.id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10001', debit: 1000 },
          { accountCode: '10007', contactId: customerId, credit: 1000 },
        ],
        'PaymentReceive',
      );
    });
  });

  describe('Credit Note', () => {
    it('posts a balanced journal for an opened credit note with discount', async () => {
      const res = await request(app.getHttpServer())
        .post('/credit-notes')
        .set(authHeaders())
        .send({
          customerId,
          creditNoteDate: '2020-02-02',
          open: true,
          branchId: 1,
          warehouseId: 1,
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
        })
        .expect(201);

      const legs = await fetchLegs('CreditNote', res.body.id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10007', contactId: customerId, credit: 900 },
          { accountCode: '50002', debit: 1000 },
          { accountCode: '40008', credit: 100 },
        ],
        'CreditNote',
      );
    });

    const createCreditNote = async (overrides: Record<string, any> = {}) => {
      const res = await request(app.getHttpServer())
        .post('/credit-notes')
        .set(authHeaders())
        .send({
          customerId,
          creditNoteDate: '2020-02-02',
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
    const getCreditNote = async (id: number) => {
      const res = await request(app.getHttpServer())
        .get(`/credit-notes/${id}`)
        .set(authHeaders())
        .set('Accept', 'application/json')
        .expect(200);

      return res.body;
    };

    it('posts the VAT on a tax-exclusive credit note back to tax payable', async () => {
      const id = await createCreditNote();
      const legs = await fetchLegs('CreditNote', id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10007', contactId: customerId, credit: 1100 },
          { accountCode: '50002', debit: 1000 },
          { accountCode: '20006', debit: 100 },
        ],
        'CreditNote',
      );
      expect(await getCreditNote(id)).toMatchObject({
        total: 1100,
        tax_amount_withheld: 100,
        credits_remaining: 1100,
      });
    });

    it('takes the VAT out of a tax-inclusive credit note', async () => {
      const id = await createCreditNote({ isInclusiveTax: true });
      const legs = await fetchLegs('CreditNote', id);
      const vat = 1000 - 1000 / 1.1;

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10007', contactId: customerId, credit: 1000 },
          { accountCode: '50002', debit: 1000 - vat },
          { accountCode: '20006', debit: vat },
        ],
        'CreditNote',
      );
      expect((await getCreditNote(id)).credits_remaining).toBe(1000);
    });

    it('keeps the VAT of a taxed line next to a line without a tax rate', async () => {
      const id = await createCreditNote({
        entries: [
          { index: 1, itemId, quantity: 1, rate: 1000, taxRateId: taxRate10 },
          { index: 2, itemId, quantity: 1, rate: 500 },
        ],
      });
      const legs = await fetchLegs('CreditNote', id);

      expectBalanced(legs);
      expect((await getCreditNote(id)).tax_amount_withheld).toBe(100);
    });

    it('drops the VAT when an edit removes the tax rate', async () => {
      const id = await createCreditNote();
      await request(app.getHttpServer())
        .put(`/credit-notes/${id}`)
        .set(authHeaders())
        .send({
          customerId,
          creditNoteDate: '2020-02-02',
          open: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            {
              id: (await getCreditNote(id)).entries[0].id,
              index: 1,
              itemId,
              quantity: 1,
              rate: 1000,
            },
          ],
        })
        .expect(200);
      const legs = await fetchLegs('CreditNote', id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '10007', contactId: customerId, credit: 1000 },
          { accountCode: '50002', debit: 1000 },
        ],
        'CreditNote',
      );
      expect(await getCreditNote(id)).toMatchObject({
        total: 1000,
        tax_amount_withheld: 0,
      });
    });

    it('keeps a credit note inclusive when an edit does not say', async () => {
      const id = await createCreditNote({ isInclusiveTax: true });
      await request(app.getHttpServer())
        .put(`/credit-notes/${id}`)
        .set(authHeaders())
        .send({
          customerId,
          creditNoteDate: '2020-02-02',
          open: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            { index: 1, itemId, quantity: 1, rate: 1000, taxRateId: taxRate10 },
          ],
        })
        .expect(200);

      expect((await getCreditNote(id)).total).toBe(1000);
    });

    it('refunds the whole credit, VAT included, and clears the receivable', async () => {
      const id = await createCreditNote();
      await request(app.getHttpServer())
        .post(`/credit-notes/${id}/refunds`)
        .set(authHeaders())
        .send({
          fromAccountId: 1000,
          amount: 1100,
          exchangeRate: 1,
          referenceNo: 'REFUND',
          description: 'Refund',
          date: '2020-03-01',
        })
        .expect(201);

      expect(await getCreditNote(id)).toMatchObject({
        credits_remaining: 0,
        is_closed: true,
      });
    });

    it('applies the whole credit, VAT included, to a taxed invoice', async () => {
      const id = await createCreditNote();
      const invoice = await request(app.getHttpServer())
        .post('/sale-invoices')
        .set(authHeaders())
        .send({
          customerId,
          invoiceDate: '2020-02-01',
          dueDate: '2020-03-01',
          invoiceNo: faker.string.uuid(),
          delivered: true,
          branchId: 1,
          warehouseId: 1,
          entries: [
            { index: 1, itemId, quantity: 1, rate: 1000, taxRateId: taxRate10 },
          ],
        })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/credit-notes/${id}/apply-invoices`)
        .set(authHeaders())
        .send({ entries: [{ invoiceId: invoice.body.id, amount: 1100 }] })
        .expect(201);

      expect((await getCreditNote(id)).credits_remaining).toBe(0);

      const after = await request(app.getHttpServer())
        .get(`/sale-invoices/${invoice.body.id}`)
        .set(authHeaders())
        .set('Accept', 'application/json')
        .expect(200);
      expect(after.body.due_amount).toBe(0);
    });

    it('refuses to edit a credit below what has been used, counting its VAT', async () => {
      const id = await createCreditNote();
      await request(app.getHttpServer())
        .post(`/credit-notes/${id}/refunds`)
        .set(authHeaders())
        .send({
          fromAccountId: 1000,
          amount: 1100,
          exchangeRate: 1,
          referenceNo: 'REFUND',
          description: 'Refund',
          date: '2020-03-01',
        })
        .expect(201);

      const edit = (rate: number) =>
        request(app.getHttpServer())
          .put(`/credit-notes/${id}`)
          .set(authHeaders())
          .send({
            customerId,
            creditNoteDate: '2020-02-02',
            open: true,
            branchId: 1,
            warehouseId: 1,
            entries: [
              { index: 1, itemId, quantity: 1, rate, taxRateId: taxRate10 },
            ],
          });

      await edit(1000).expect(200);
      await edit(900).expect(400);
    });

    it('refuses a tax rate that does not exist', async () => {
      await request(app.getHttpServer())
        .post('/credit-notes')
        .set(authHeaders())
        .send({
          customerId,
          creditNoteDate: '2020-02-02',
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

  describe('Sale Invoice Write-off', () => {
    it('posts a balanced journal for an invoice write-off', async () => {
      const invoiceRes = await request(app.getHttpServer())
        .post('/sale-invoices')
        .set(authHeaders())
        .send({
          customerId,
          invoiceDate: '2023-01-01',
          dueDate: '2023-02-01',
          invoiceNo: faker.string.uuid(),
          referenceNo: 'REF-000201',
          delivered: true,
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

      await request(app.getHttpServer())
        .post(`/sale-invoices/${invoiceRes.body.id}/writeoff`)
        .set(authHeaders())
        .send({
          expenseAccountId: await accountIdByCode('40007'),
          date: '2023-01-01',
          reason: 'Write off reason',
        })
        .expect(200);

      const legs = await fetchLegs('InvoiceWriteOff', invoiceRes.body.id);

      expectBalanced(legs);
      expectLegs(
        legs,
        [
          { accountCode: '40007', debit: 1000 },
          { accountCode: '10007', contactId: customerId, credit: 1000 },
        ],
        'InvoiceWriteOff',
      );
    });
  });
});
