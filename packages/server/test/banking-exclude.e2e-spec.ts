import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { importBankLines } from './_utils/banking';

let transactionIds: number[];

describe('Banking Exclude (e2e)', () => {
  beforeAll(async () => {
    ({ transactionIds } = await importBankLines([
      { date: '03/11/2026', description: 'Card refund', amount: 25 },
      { date: '04/11/2026', description: 'Transfer in', amount: 40 },
      { date: '05/11/2026', description: 'Cash deposit', amount: 60 },
    ]));
  });

  it('/banking/exclude (GET)', () => {
    return request(app.getHttpServer())
      .get('/banking/exclude')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/banking/exclude/:id (PUT)', () => {
    return request(app.getHttpServer())
      .put(`/banking/exclude/${transactionIds[0]}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/banking/exclude/bulk (PUT)', () => {
    return request(app.getHttpServer())
      .put('/banking/exclude/bulk')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({ ids: [transactionIds[1], transactionIds[2]] })
      .expect(200);
  });

  it('/banking/exclude/:id (DELETE)', () => {
    return request(app.getHttpServer())
      .delete(`/banking/exclude/${transactionIds[0]}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/banking/exclude/bulk (DELETE)', () => {
    return request(app.getHttpServer())
      .delete('/banking/exclude/bulk')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({ ids: [transactionIds[1], transactionIds[2]] })
      .expect(200);
  });
});
