import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { omit } from 'lodash';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import {
  createCustomer,
  createServiceItem,
  getBaseCurrency,
} from './_utils/gl';
import { accountIdByCode } from './_utils/accounts';
import { expectLeg, fetchLegs } from './_utils/gl';
import {
  freeTextLine,
  inventoryTransactionsOf,
  storedLinesOf,
} from './_utils/free-text-lines';
import { inTenantDatabase } from './_utils/tenant-migrations';

let customerId;
let itemId;

const makeReceiptRequest = () => ({
  customerId: customerId,
  depositAccountId: 1000,
  receiptDate: '2022-02-02',
  referenceNo: '123',
  receiptNumber: faker.string.uuid(),
  branchId: 1,
  warehouseId: 1,
  discount: 100,
  discountType: 'amount',
  entries: [
    {
      index: 1,
      itemId: itemId,
      quantity: 1,
      rate: 2000,
      description: 'asdfsadf',
    },
  ],
});

describe('Sale Receipts (e2e)', () => {
  beforeAll(async () => {
    customerId = await createCustomer(await getBaseCurrency());
    itemId = await createServiceItem();
  });

  it('/sale-reeipts (POST)', () => {
    return request(app.getHttpServer())
      .post('/sale-receipts')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(makeReceiptRequest())
      .expect(201);
  });

  it('/sale-receipts/:id (DELETE)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-receipts')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(makeReceiptRequest());

    const receiptId = response.body.id;

    return request(app.getHttpServer())
      .delete(`/sale-receipts/${receiptId}`)
      .set('organization-id', orgainzationId)
      .send();
  });

  it('/sale-receipts/:id (PUT)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-receipts')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(makeReceiptRequest());

    const receiptId = response.body.id;

    return request(app.getHttpServer())
      .delete(`/sale-receipts/${receiptId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        ...makeReceiptRequest(),
        referenceNo: '321',
      })
      .expect(200);
  });

  it('/sale-receipts (GET)', async () => {
    return request(app.getHttpServer())
      .get('/sale-receipts')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-receipts/:id (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-receipts')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(makeReceiptRequest());

    const receiptId = response.body.id;

    return request(app.getHttpServer())
      .get(`/sale-receipts/${receiptId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-receipts/:id/mail (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-receipts')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(makeReceiptRequest());

    return request(app.getHttpServer())
      .get(`/sale-receipts/${response.body.id}/mail`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  /**
   * #117: a free-text line on a receipt is booked to its income account and
   * never touches stock.
   */
  describe('free-text lines', () => {
    const api = () => request(app.getHttpServer());
    const authed = (req: request.Test) =>
      req
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader);

    const createReceipt = async (lines: Record<string, unknown>[]) => {
      const res = await authed(api().post('/sale-receipts'))
        .send({
          ...makeReceiptRequest(),
          depositAccountId: await accountIdByCode('10001'),
          discount: 0,
          closed: true,
          entries: lines,
        })
        .expect(201);
      return res.body.id as number;
    };

    it('saves a free-text line and posts it to the default income account', async () => {
      const id = await createReceipt([
        { index: 1, itemId, quantity: 1, rate: 100 },
        freeTextLine('Delivery'),
      ]);
      const lines = await storedLinesOf('SaleReceipt', id);
      const legs = await fetchLegs('SaleReceipt', id);

      expect(lines[1]).toMatchObject({ itemId: null, description: 'Delivery' });
      expectLeg(legs, { accountCode: '50002', credit: 100 }, 'item line');
      expectLeg(legs, { accountCode: '50001', credit: 80 }, 'free-text line');
      expect(await inventoryTransactionsOf('SaleReceipt', id)).toEqual([]);
    });

    it('posts the line to the income account chosen for it', async () => {
      const id = await createReceipt([
        freeTextLine('Delivery', {
          index: 1,
          sellAccountId: await accountIdByCode('50003'),
        }),
      ]);
      const legs = await fetchLegs('SaleReceipt', id);

      expectLeg(legs, { accountCode: '50003', credit: 80 }, 'free-text line');
    });

    it('prints the description where the item name goes', async () => {
      const id = await createReceipt([freeTextLine('Delivery', { index: 1 })]);
      const receipt = await authed(api().get(`/sale-receipts/${id}`)).expect(
        200,
      );
      const res = await authed(api().get(`/sale-receipts/${id}`))
        .set('accept', 'application/json+html')
        .expect(200);
      const html = res.body.html_content ?? res.body.htmlContent;

      expect(html).toContain('Delivery');
      // The receipt's own number, not the template's placeholder.
      expect(html).toContain(receipt.body.receipt_number);
    });
  });

  /**
   * #118: a receipt saved without a customer is a cash sale, and belongs to
   * the organisation's one Cash sale customer.
   */
  describe('cash sales', () => {
    const api = () => request(app.getHttpServer());
    const authed = (req: request.Test) =>
      req
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader);

    const cashSaleBody = () => omit(makeReceiptRequest(), ['customerId']);
    const cashSaleRows = () =>
      inTenantDatabase(orgainzationId, (knex) =>
        knex('contacts').where({ isCashSale: true }),
      );

    it('makes one Cash sale customer when two first cash sales are saved at once', async () => {
      // The organisation is new to this spec file: neither receipt finds one.
      expect(await cashSaleRows()).toEqual([]);

      const [first, second] = await Promise.all([
        authed(api().post('/sale-receipts')).send(cashSaleBody()),
        authed(api().post('/sale-receipts')).send(cashSaleBody()),
      ]);
      expect(first.status).toBe(201);
      expect(second.status).toBe(201);

      const rows = await cashSaleRows();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        displayName: 'Cash sale',
        contactService: 'customer',
        currencyCode: await getBaseCurrency(),
      });
      for (const res of [first, second]) {
        const receipt = await authed(
          api().get(`/sale-receipts/${res.body.id}`),
        ).expect(200);
        expect(receipt.body.customer_id).toBe(rows[0].id);
      }
    });

    it('reuses it on every later cash sale', async () => {
      const [cashSale] = await cashSaleRows();
      const res = await authed(api().post('/sale-receipts'))
        .send(cashSaleBody())
        .expect(201);
      const receipt = await authed(
        api().get(`/sale-receipts/${res.body.id}`),
      ).expect(200);

      expect(receipt.body.customer_id).toBe(cashSale.id);
      expect(await cashSaleRows()).toHaveLength(1);
    });

    it('still takes any other customer', async () => {
      const res = await authed(api().post('/sale-receipts'))
        .send(makeReceiptRequest())
        .expect(201);
      const receipt = await authed(
        api().get(`/sale-receipts/${res.body.id}`),
      ).expect(200);

      expect(receipt.body.customer_id).toBe(customerId);
    });

    it('moves a receipt to it when an edit clears the customer', async () => {
      const [cashSale] = await cashSaleRows();
      const res = await authed(api().post('/sale-receipts'))
        .send(makeReceiptRequest())
        .expect(201);
      await authed(api().put(`/sale-receipts/${res.body.id}`))
        .send(cashSaleBody())
        .expect(200);
      const receipt = await authed(
        api().get(`/sale-receipts/${res.body.id}`),
      ).expect(200);

      expect(receipt.body.customer_id).toBe(cashSale.id);
    });

    it('shows "Cash sale" as the customer in the list and on the printed receipt', async () => {
      const res = await authed(api().post('/sale-receipts'))
        .send(cashSaleBody())
        .expect(201);
      const list = await authed(api().get('/sale-receipts')).expect(200);
      const listed = list.body.data.find((r) => r.id === res.body.id);
      const printed = await authed(api().get(`/sale-receipts/${res.body.id}`))
        .set('accept', 'application/json+html')
        .expect(200);

      expect(listed.customer.display_name).toBe('Cash sale');
      expect(printed.body.html_content ?? printed.body.htmlContent).toContain(
        'Cash sale',
      );
    });

    it('lists it with the other customers, flagged', async () => {
      const [cashSale] = await cashSaleRows();
      const res = await authed(api().get('/customers')).expect(200);
      const customers = res.body.customers ?? res.body.data;

      expect(customers.find((c) => c.id === cashSale.id)).toMatchObject({
        display_name: 'Cash sale',
        is_cash_sale: true,
      });
      expect(customers.find((c) => c.id === customerId).is_cash_sale).toBe(
        false,
      );
    });

    it('cannot be deleted while receipts are its', async () => {
      const [cashSale] = await cashSaleRows();
      const res = await authed(
        api().delete(`/customers/${cashSale.id}`),
      ).expect(400);

      expect(res.body.errors.map((e) => e.type)).toContain(
        'CUSTOMER_HAS_TRANSACTIONS',
      );
    });

    it('can be renamed, and is still found by its flag', async () => {
      const [cashSale] = await cashSaleRows();
      await authed(api().put(`/customers/${cashSale.id}`))
        .send({ customerType: 'individual', displayName: 'Counter sales' })
        .expect(200);
      const res = await authed(api().post('/sale-receipts'))
        .send(cashSaleBody())
        .expect(201);
      const receipt = await authed(
        api().get(`/sale-receipts/${res.body.id}`),
      ).expect(200);

      expect(receipt.body.customer_id).toBe(cashSale.id);
      expect(await cashSaleRows()).toHaveLength(1);
    });

    it.each([
      [
        'an invoice',
        '/sale-invoices',
        { invoiceDate: '2022-02-02', dueDate: '2022-03-02' },
      ],
      [
        'a quote',
        '/sale-estimates',
        { estimateDate: '2022-02-02', expirationDate: '2022-03-02' },
      ],
      ['a credit note', '/credit-notes', { creditNoteDate: '2022-02-02' }],
    ])('is refused on %s', async (_doc, path, dates) => {
      const [cashSale] = await cashSaleRows();
      const res = await authed(api().post(path))
        .send({
          customerId: cashSale.id,
          ...dates,
          entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
        })
        .expect(400);

      expect(res.body.errors.map((e) => e.type)).toContain(
        'CASH_SALE_CUSTOMER_RECEIPTS_ONLY',
      );
    });

    it('is refused on a payment received', async () => {
      const [cashSale] = await cashSaleRows();
      const res = await authed(api().post('/payments-received'))
        .send({
          customerId: cashSale.id,
          paymentDate: '2022-02-02',
          depositAccountId: 1000,
          entries: [],
        })
        .expect(400);

      expect(res.body.errors.map((e) => e.type)).toContain(
        'CASH_SALE_CUSTOMER_RECEIPTS_ONLY',
      );
    });
  });
});
