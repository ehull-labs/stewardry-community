import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';

let customerId;
let itemId;

const requestSaleInvoiceBody = () => ({
  customerId: customerId,
  invoiceDate: '2023-01-01',
  dueDate: '2023-02-01',
  invoiceNo: faker.string.uuid(),
  referenceNo: 'REF-000201',
  delivered: true,
  discountType: 'percentage',
  discount: 10,
  entries: [
    {
      index: 1,
      itemId: itemId,
      quantity: 2,
      rate: 1000,
      description: 'Item description...',
    },
  ],
});

describe('Payment Links (e2e)', () => {
  beforeAll(async () => {
    const customer = await request(app.getHttpServer())
      .post('/customers')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        displayName: 'Test Customer',
        customerType: 'business',
        currencyCode: 'GBP',
      });

    customerId = customer.body.id;

    const item = await request(app.getHttpServer())
      .post('/items')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        type: 'service',
        name: `${faker.commerce.productName()} ${Date.now()}-${faker.string.alphanumeric({ length: 4 })}`,
        sellable: true,
        purchasable: true,
        sellAccountId: await accountIdByCode('50002'),
        costAccountId: await accountIdByCode('40002'),
        costPrice: 100,
        sellPrice: 100,
      });
    itemId = item.body.id;
  });

  it('/payment-links/:paymentLinkId/invoice (GET)', async () => {
    // Create a sale invoice
    const invoiceResponse = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody())
      .expect(201);

    const invoiceId = invoiceResponse.body.id;

    // Generate a payment link for the invoice
    const paymentLinkResponse = await request(app.getHttpServer())
      .post(`/sale-invoices/${invoiceId}/generate-link`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(201);

    // Extract payment link ID from the URL
    // Format: {BASE_URL}/payment/{PAYMENT_LINK_ID}
    const paymentLinkUrl = paymentLinkResponse.body.link;
    const paymentLinkId = paymentLinkUrl.split('/payment/')[1];

    // Test the payment link endpoint
    return request(app.getHttpServer())
      .get(`/payment-links/${paymentLinkId}/invoice`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/payment-links/:paymentLinkId/invoice (GET) carries the trading name and payment details', async () => {
    await request(app.getHttpServer())
      .put('/organization')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({ tradingName: 'Smith Plumbing' })
      .expect(200);
    await request(app.getHttpServer())
      .put('/settings')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        options: [
          ['payment_account_name', 'Smith Plumbing'],
          ['payment_sort_code', '123456'],
          ['payment_account_number', '12345678'],
        ].map(([key, value]) => ({ group: 'sales_invoices', key, value })),
      })
      .expect(200);

    const body = requestSaleInvoiceBody();
    const invoice = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(body)
      .expect(201);
    const link = await request(app.getHttpServer())
      .post(`/sale-invoices/${invoice.body.id}/generate-link`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(201);
    const paymentLinkId = link.body.link.split('/payment/')[1];

    const res = await request(app.getHttpServer())
      .get(`/payment-links/${paymentLinkId}/invoice`)
      .expect(200);
    const meta = res.body.data ?? res.body;

    expect(meta.organization.name).toMatch(/ trading as Smith Plumbing$/);
    expect(meta.payment_details).toEqual({
      account_name: 'Smith Plumbing',
      sort_code: '12-34-56',
      account_number: '12345678',
      reference: body.invoiceNo,
    });
  });
});
