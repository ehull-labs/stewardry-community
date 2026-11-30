import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';
import { importBankLines } from './_utils/banking';

jest.setTimeout(60_000);

let transactionId: number;

const recognized = () =>
  request(app.getHttpServer())
    .get('/banking/recognized')
    .set('organization-id', orgainzationId)
    .set('Authorization', AuthorizationHeader);

describe('Banking Recognized Transactions (e2e)', () => {
  beforeAll(async () => {
    const lines = await importBankLines([
      { date: '03/11/2026', description: 'BANK INTEREST GROSS', amount: 7.25 },
    ]);
    transactionId = lines.transactionIds[0];

    // A rule created over existing transactions recognises them in a
    // background job.
    await request(app.getHttpServer())
      .post('/banking/rules')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        name: 'Bank interest',
        order: 1,
        applyIfAccountId: lines.accountId,
        applyIfTransactionType: 'deposit',
        conditionsType: 'and',
        conditions: [
          { field: 'description', comparator: 'contains', value: 'INTEREST' },
        ],
        assignCategory: 'InterestIncome',
        assignAccountId: await accountIdByCode('50004'),
      })
      .expect(201);

    const deadline = Date.now() + 30_000;
    for (;;) {
      const res = await recognized().expect(200);
      const rows = res.body.data ?? res.body;
      if (Array.isArray(rows) && rows.length > 0) break;
      if (Date.now() > deadline) {
        throw new Error('The bank rule recognised nothing within 30s.');
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  });

  it('/banking/recognized (GET)', () => {
    return recognized().expect(200);
  });

  it('/banking/recognized/:recognizedTransactionId (GET)', () => {
    return request(app.getHttpServer())
      .get(`/banking/recognized/${transactionId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });
});
