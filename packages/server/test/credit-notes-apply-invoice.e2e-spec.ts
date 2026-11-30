import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import {
  createCustomer,
  createServiceItem,
  getBaseCurrency,
} from './_utils/gl';

let creditNoteId: number;

describe('Credit Notes Apply Invoice (e2e)', () => {
  beforeAll(async () => {
    const customerId = await createCustomer(await getBaseCurrency());
    const itemId = await createServiceItem();
    const creditNote = await request(app.getHttpServer())
      .post('/credit-notes')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        customerId,
        creditNoteDate: '2025-01-01',
        open: true,
        entries: [{ index: 1, itemId, quantity: 1, rate: 1000 }],
      })
      .expect(201);
    creditNoteId = creditNote.body.id;
  });

  it('/credit-notes/:creditNoteId/applied-invoices (GET)', () => {
    return request(app.getHttpServer())
      .get(`/credit-notes/${creditNoteId}/applied-invoices`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
