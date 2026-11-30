import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';
import { importBankLines } from './_utils/banking';

let transactionIds: number[];

const categorize = async (uncategorizedTransactionIds: number[]) =>
  request(app.getHttpServer())
    .post('/banking/categorize')
    .set('organization-id', orgainzationId)
    .set('Authorization', AuthorizationHeader)
    .send({
      uncategorizedTransactionIds,
      date: '2026-11-03',
      transactionType: 'other_income',
      creditAccountId: await accountIdByCode('50004'),
    });

describe('Banking Categorize (e2e)', () => {
  beforeAll(async () => {
    ({ transactionIds } = await importBankLines([
      { date: '03/11/2026', description: 'Interest', amount: 3.5 },
      { date: '04/11/2026', description: 'Interest', amount: 4.5 },
      { date: '05/11/2026', description: 'Interest', amount: 5.5 },
    ]));
  });

  it('/banking/categorize (POST)', async () => {
    const res = await categorize([transactionIds[0]]);
    // A plain @Post(), so 201, as Swagger documents.
    expect(res.status).toBe(201);
  });

  it('/banking/categorize/:id (DELETE)', () => {
    return request(app.getHttpServer())
      .delete(`/banking/categorize/${transactionIds[0]}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/banking/categorize/bulk (DELETE)', async () => {
    const ids = [transactionIds[1], transactionIds[2]];
    expect((await categorize(ids)).status).toBe(201);

    return request(app.getHttpServer())
      .delete('/banking/categorize/bulk')
      .query(ids.map((id) => `uncategorizedTransactionIds[]=${id}`).join('&'))
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
