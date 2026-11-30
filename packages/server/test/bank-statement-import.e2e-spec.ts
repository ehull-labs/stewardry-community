import * as path from 'path';
import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';

// Uploads are stored under the static folder, which main.ts sets up.
global.__static_dirname = path.join(__dirname, '../static');
jest.setTimeout(240_000);

// A fresh organisation, so the file doesn't depend on a seeded user.
let organizationId: string;
let authorization: string;

beforeAll(async () => {
  const org = await createOnboardedOrg(app);
  organizationId = org.organizationId;
  authorization = org.authorization;
});

const api = () => request(app.getHttpServer());
const as = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', authorization);

describe('Bank statement import (e2e)', () => {
  it('imports a line over £999,999.99 and reads it back exactly', async () => {
    const account = await as(api().post('/accounts'))
      .send({
        name: `Big amounts ${Date.now()}`,
        accountType: 'bank',
        code: faker.string.alphanumeric({ length: 6 }).toUpperCase(),
      })
      .expect(201);
    const accountId = account.body.data?.id ?? account.body.id;

    const csv = Buffer.from(
      'Date,Description,Amount\n13/11/2026,Property sale completion,1250000.00\n',
    );
    const upload = await as(api().post('/import/file'))
      .field('resource', 'uncategorized_bank_transaction')
      .field('params', JSON.stringify({ accountId }))
      .attach('file', csv, 'statement.csv')
      .expect(200);
    const importId = upload.body.import.import_id;

    await as(api().post(`/import/${importId}/mapping`))
      .send({
        mapping: [
          { from: 'Date', to: 'date' },
          { from: 'Description', to: 'description' },
          { from: 'Amount', to: 'amount' },
        ],
      })
      .expect(200);
    const result = await as(api().post(`/import/${importId}/import`)).expect(
      201,
    );
    expect(result.body.errors).toEqual([]);

    const lines = await as(
      api().get(`/banking/uncategorized/accounts/${accountId}`),
    ).expect(200);
    const amounts = lines.body.data.map((line) => Number(line.amount));
    expect(amounts).toEqual([1250000]);
  });

  it('keeps the statement type and warns about a gap in the running balance (#8)', async () => {
    const account = await as(api().post('/accounts'))
      .send({
        name: `Running balance ${Date.now()}`,
        accountType: 'bank',
        code: faker.string.alphanumeric({ length: 6 }).toUpperCase(),
      })
      .expect(201);
    const accountId = account.body.data?.id ?? account.body.id;

    // Newest first, as NatWest exports it, with the 2 Mar salary missing.
    const csv = Buffer.from(
      [
        'Date,Type,Description,Value,Balance',
        '05/03/2026,DD,British Gas,-154.70,2000.00',
        '02/03/2026,DEB,Coffee,-0.10,2154.70',
        '01/03/2026,FPO,Rent,-45.20,954.80',
      ].join('\n') + '\n',
    );
    const upload = await as(api().post('/import/file'))
      .field('resource', 'uncategorized_bank_transaction')
      .field('params', JSON.stringify({ accountId }))
      .attach('file', csv, 'statement.csv')
      .expect(200);
    const importId = upload.body.import.import_id;

    await as(api().post(`/import/${importId}/mapping`))
      .send({
        mapping: [
          { from: 'Date', to: 'date' },
          { from: 'Type', to: 'statementType' },
          { from: 'Description', to: 'description' },
          { from: 'Value', to: 'amount' },
          { from: 'Balance', to: 'balance' },
        ],
      })
      .expect(200);

    const preview = await as(api().get(`/import/${importId}/preview`)).expect(
      200,
    );
    expect(preview.body.created_count).toBe(3);
    expect(preview.body.warnings).toEqual([
      expect.objectContaining({ row_number: 2 }),
    ]);
    expect(preview.body.warnings[0].message).toMatch(/missing or repeated/);
    expect(preview.body.notes[0]).toMatch(/newest first/);

    // A warning never stops the import.
    await as(api().post(`/import/${importId}/import`)).expect(201);

    const lines = await as(
      api().get(`/banking/uncategorized/accounts/${accountId}`),
    ).expect(200);
    const types = lines.body.data.map((line) => line.statement_type).sort();
    expect(types).toEqual(['DD', 'DEB', 'FPO']);
    expect(lines.body.data[0]).not.toHaveProperty('balance');
  });
});
