import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { importBankLines } from './_utils/banking';

let accountId: number;
let transactionIds: number[];

describe('Banking Uncategorized Transactions (e2e)', () => {
  beforeAll(async () => {
    ({ accountId, transactionIds } = await importBankLines([
      { date: '03/11/2026', description: 'Client payment', amount: 120 },
    ]));
  });

  it('/banking/uncategorized/:uncategorizedTransactionId (GET)', () => {
    return request(app.getHttpServer())
      .get(`/banking/uncategorized/${transactionIds[0]}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/banking/uncategorized/accounts/:accountId (GET)', () => {
    return request(app.getHttpServer())
      .get(`/banking/uncategorized/accounts/${accountId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/banking/uncategorized/autofill (GET)', () => {
    return (
      request(app.getHttpServer())
        .get('/banking/uncategorized/autofill')
        // Bracketed, as the webapp's query serialiser sends an array.
        .query(`uncategorizedTransactionIds[]=${transactionIds[0]}`)
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader)
        .expect(200)
    );
  });
});
