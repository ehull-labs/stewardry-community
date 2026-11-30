import * as path from 'path';
import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from '../init-app-test';

// Uploads are stored under the static folder, which main.ts sets up.
global.__static_dirname = path.join(__dirname, '../../static');

const as = (req: request.Test) =>
  req
    .set('organization-id', orgainzationId)
    .set('Authorization', AuthorizationHeader);

export interface BankLine {
  /** dd/mm/yyyy, as a UK statement writes it. */
  date: string;
  description: string;
  /** Positive for money in, negative for money out. */
  amount: number;
}

/**
 * A new bank account in the spec file's organisation with these statement
 * lines imported into it as uncategorised transactions, the way a user
 * imports a bank statement.
 * @param {BankLine[]} lines
 * @returns {Promise<{ accountId: number; transactionIds: number[] }>}
 */
export const importBankLines = async (
  lines: BankLine[],
): Promise<{ accountId: number; transactionIds: number[] }> => {
  const server = app.getHttpServer();
  const account = await as(request(server).post('/accounts'))
    .send({
      name: `Statement ${Date.now()}-${faker.string.alphanumeric(4)}`,
      accountType: 'bank',
      code: faker.string.alphanumeric({ length: 6 }).toUpperCase(),
    })
    .expect(201);
  const accountId = account.body.data?.id ?? account.body.id;

  const csv = Buffer.from(
    [
      'Date,Description,Amount',
      ...lines.map((l) => `${l.date},${l.description},${l.amount.toFixed(2)}`),
    ].join('\n') + '\n',
  );
  const upload = await as(request(server).post('/import/file'))
    .field('resource', 'uncategorized_bank_transaction')
    .field('params', JSON.stringify({ accountId }))
    .attach('file', csv, 'statement.csv')
    .expect(200);
  const importId = upload.body.import.import_id;

  await as(request(server).post(`/import/${importId}/mapping`))
    .send({
      mapping: [
        { from: 'Date', to: 'date' },
        { from: 'Description', to: 'description' },
        { from: 'Amount', to: 'amount' },
      ],
    })
    .expect(200);
  const result = await as(
    request(server).post(`/import/${importId}/import`),
  ).expect(201);
  if (result.body.errors?.length) {
    throw new Error(
      `Bank statement import failed: ${JSON.stringify(result.body.errors)}`,
    );
  }
  const imported = await as(
    request(server).get(`/banking/uncategorized/accounts/${accountId}`),
  ).expect(200);
  return {
    accountId,
    transactionIds: imported.body.data.map((line) => line.id),
  };
};
