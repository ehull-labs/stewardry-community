import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';

let itemId;
let warehouseId1;
let warehouseId2;

const createWarehouseTransferRequest = () => ({
  fromWarehouseId: warehouseId1,
  toWarehouseId: warehouseId2,
  date: '2023-01-01',
  transactionNumber: faker.string.alphanumeric(10),
  entries: [
    {
      index: 1,
      itemId: itemId,
      quantity: 10,
      description: 'Transfer description',
    },
  ],
});

describe('Warehouse Transfers (e2e)', () => {
  beforeAll(async () => {
    const item = await request(app.getHttpServer())
      .post('/items')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        // Only inventory items move between warehouses.
        type: 'inventory',
        inventoryAccountId: await accountIdByCode('10008'),
        name: faker.commerce.productName(),
        sellable: true,
        purchasable: true,
        sellAccountId: await accountIdByCode('50002'),
        costAccountId: await accountIdByCode('40002'),
        costPrice: 100,
        sellPrice: 100,
      });
    itemId = parseInt(item.body.id, 10);

    const warehouse1 = await request(app.getHttpServer())
      .post('/warehouses')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        name: faker.company.name(),
        code: faker.string.alphanumeric(5).toUpperCase(),
        address: faker.location.streetAddress(),
      });
    warehouseId1 = warehouse1.body.id;

    const warehouse2 = await request(app.getHttpServer())
      .post('/warehouses')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        name: faker.company.name(),
        code: faker.string.alphanumeric(5).toUpperCase(),
        address: faker.location.streetAddress(),
      });
    warehouseId2 = warehouse2.body.id;
  });

  it('/warehouse-transfers (POST)', () => {
    return (
      request(app.getHttpServer())
        .post('/warehouse-transfers')
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader)
        .send(createWarehouseTransferRequest())
        // A plain @Post(), so 201, as Swagger documents.
        .expect(201)
    );
  });

  it('/warehouse-transfers (GET)', () => {
    return request(app.getHttpServer())
      .get('/warehouse-transfers')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/warehouse-transfers/:id (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/warehouse-transfers')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(createWarehouseTransferRequest());
    const transferId = response.body.id;

    return request(app.getHttpServer())
      .get(`/warehouse-transfers/${transferId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/warehouse-transfers/:id (PUT)', async () => {
    const response = await request(app.getHttpServer())
      .post('/warehouse-transfers')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(createWarehouseTransferRequest());
    const transferId = response.body.id;

    return request(app.getHttpServer())
      .put(`/warehouse-transfers/${transferId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(createWarehouseTransferRequest())
      .expect(200);
  });

  it('/warehouse-transfers/:id (DELETE)', async () => {
    const response = await request(app.getHttpServer())
      .post('/warehouse-transfers')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(createWarehouseTransferRequest());
    const transferId = response.body.id;

    return request(app.getHttpServer())
      .delete(`/warehouse-transfers/${transferId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
