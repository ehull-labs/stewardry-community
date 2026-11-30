import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { createVendor, createServiceItem, getBaseCurrency } from './_utils/gl';

let billId: number;

describe('Bill Landed Costs (e2e)', () => {
  beforeAll(async () => {
    const vendorId = await createVendor(await getBaseCurrency());
    const itemId = await createServiceItem();
    const bill = await request(app.getHttpServer())
      .post('/bills')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        vendorId,
        billDate: '2025-01-01',
        dueDate: '2025-02-01',
        billNumber: faker.string.alphanumeric(10),
        open: true,
        entries: [{ index: 1, itemId, quantity: 1, rate: 1000 }],
      })
      .expect(201);
    billId = bill.body.id;
  });

  it('/landed-cost/transactions (GET)', () => {
    return request(app.getHttpServer())
      .get('/landed-cost/transactions')
      .query({ transactionType: 'Bill' })
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/landed-cost/bills/:billId/transactions (GET)', () => {
    return request(app.getHttpServer())
      .get(`/landed-cost/bills/${billId}/transactions`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
