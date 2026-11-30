import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { importBankLines } from './_utils/banking';
import {
  createCustomer,
  createServiceItem,
  getBaseCurrency,
} from './_utils/gl';

let transactionId: number;
let invoiceId: number;

describe('Banking Matching (e2e)', () => {
  beforeAll(async () => {
    ({
      transactionIds: [transactionId],
    } = await importBankLines([
      { date: '03/11/2026', description: 'Invoice paid', amount: 1000 },
    ]));
    const customerId = await createCustomer(await getBaseCurrency());
    const itemId = await createServiceItem();
    const invoice = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        customerId,
        invoiceDate: '2026-11-01',
        dueDate: '2026-11-30',
        delivered: true,
        entries: [{ index: 1, itemId, quantity: 1, rate: 1000 }],
      })
      .expect(201);
    invoiceId = invoice.body.id;
  });

  it('/banking/matching/matched (GET)', () => {
    return (
      request(app.getHttpServer())
        .get('/banking/matching/matched')
        // Bracketed, as the webapp's query serialiser sends an array.
        .query(`uncategorizedTransactionIds[]=${transactionId}`)
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader)
        .expect(200)
    );
  });

  it('/banking/matching/match (POST)', () => {
    return (
      request(app.getHttpServer())
        .post('/banking/matching/match')
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader)
        .send({
          uncategorizedTransactions: [transactionId],
          matchedTransactions: [
            { referenceType: 'SaleInvoice', referenceId: invoiceId },
          ],
        })
        // A plain @Post(), so 201, as Swagger documents.
        .expect(201)
    );
  });

  it('/banking/matching/unmatch/:uncategorizedTransactionId (PATCH)', () => {
    return request(app.getHttpServer())
      .patch(`/banking/matching/unmatch/${transactionId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
