import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';

describe('Inventory Cost (e2e)', () => {
  it('/inventory-cost/items (GET)', () => {
    return (
      request(app.getHttpServer())
        .get('/inventory-cost/items')
        // Bracketed, as the webapp's query serialiser sends an array: a bare
        // `itemsIds=1` arrives as a string.
        .query('itemsIds[]=1&date=2023-01-01')
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader)
        .expect(200)
    );
  });
});
