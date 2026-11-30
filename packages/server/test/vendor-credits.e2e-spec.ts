import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { createVendor, createServiceItem, getBaseCurrency } from './_utils/gl';

let vendorId;
let itemId;

const requestVendorCredit = () => ({
  vendorId: vendorId,
  exchangeRate: 1,
  vendorCreditNumber: faker.string.uuid(),
  vendorCreditDate: '2025-01-01',
  entries: [
    {
      index: 1,
      item_id: itemId,
      quantity: 1,
      rate: 1000,
      description: "It's description here.",
    },
  ],
  branchId: 1,
  warehouseId: 1,
});

describe('Vendor Credits (e2e)', () => {
  beforeAll(async () => {
    vendorId = await createVendor(await getBaseCurrency());
    itemId = await createServiceItem();
  });

  it('/vendor-credits (POST)', () => {
    return request(app.getHttpServer())
      .post('/vendor-credits')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestVendorCredit())
      .expect(201);
  });

  it('/vendor-credits/:id (DELETE)', async () => {
    const response = await request(app.getHttpServer())
      .post('/vendor-credits')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestVendorCredit());

    const vendorCreditId = response.body.id;

    return request(app.getHttpServer())
      .delete(`/vendor-credits/${vendorCreditId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/vendor-credits/:id/open (POST)', async () => {
    const response = await request(app.getHttpServer())
      .post('/vendor-credits')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestVendorCredit());

    const vendorCreditId = response.body.id;

    return request(app.getHttpServer())
      .put(`/vendor-credits/${vendorCreditId}/open`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/vendor-credits/:id (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/vendor-credits')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestVendorCredit());

    const vendorCreditId = response.body.id;

    return request(app.getHttpServer())
      .get(`/vendor-credits/${vendorCreditId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
