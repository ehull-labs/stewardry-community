import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { inTenantDatabase } from './_utils/tenant-migrations';

let paymentServiceId: number;

describe('Payment Services (e2e)', () => {
  beforeAll(async () => {
    // Connecting one goes through Stripe, so the integration is recorded
    // directly, as a connected Stripe account would leave it.
    [paymentServiceId] = await inTenantDatabase(orgainzationId, (knex) =>
      knex('payment_integrations').insert({
        service: 'Stripe',
        name: 'Stripe',
        slug: 'stripe',
        paymentEnabled: true,
        payoutEnabled: true,
        accountId: 'acct_e2e',
      }),
    );
  });

  it('/payment-services (GET)', () => {
    return request(app.getHttpServer())
      .get('/payment-services')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/payment-services/state (GET)', () => {
    return request(app.getHttpServer())
      .get('/payment-services/state')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/payment-services/:paymentServiceId (GET)', () => {
    return request(app.getHttpServer())
      .get(`/payment-services/${paymentServiceId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
