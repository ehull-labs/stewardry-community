import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { createVendor, createServiceItem, getBaseCurrency } from './_utils/gl';

let vendorCreditId: number;

describe('Vendor Credits Apply Bills (e2e)', () => {
  beforeAll(async () => {
    const vendorId = await createVendor(await getBaseCurrency());
    const itemId = await createServiceItem();
    const vendorCredit = await request(app.getHttpServer())
      .post('/vendor-credits')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        vendorId,
        exchangeRate: 1,
        vendorCreditNumber: faker.string.uuid(),
        vendorCreditDate: '2025-01-01',
        open: true,
        entries: [{ index: 1, itemId, quantity: 1, rate: 1000 }],
      })
      .expect(201);
    vendorCreditId = vendorCredit.body.id;
  });

  it('/vendor-credits/:vendorCreditId/bills-to-apply (GET)', () => {
    return request(app.getHttpServer())
      .get(`/vendor-credits/${vendorCreditId}/bills-to-apply`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/vendor-credits/:vendorCreditId/applied-bills (GET)', () => {
    return request(app.getHttpServer())
      .get(`/vendor-credits/${vendorCreditId}/applied-bills`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
