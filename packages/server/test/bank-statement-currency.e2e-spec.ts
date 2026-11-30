import * as path from 'path';
import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';

// Uploads are stored under the static folder, which main.ts sets up.
global.__static_dirname = path.join(__dirname, '../static');
jest.setTimeout(60_000);

const api = () => request(app.getHttpServer());
const as = (req: request.Test) =>
  req
    .set('organization-id', orgainzationId)
    .set('Authorization', AuthorizationHeader);

const newBankAccount = async () => {
  const res = await as(api().post('/accounts'))
    .send({
      name: `Currency ${Date.now()}-${faker.string.alphanumeric(4)}`,
      accountType: 'bank',
      code: faker.string.alphanumeric({ length: 6 }).toUpperCase(),
    })
    .expect(201);
  const id = res.body.data?.id ?? res.body.id;
  const account = await as(api().get(`/accounts/${id}`)).expect(200);
  return { id, currencyCode: account.body.currency_code };
};

/** Uploads a statement, applies the mapping if one is needed, and imports it. */
const importStatement = async (
  accountId: number,
  file: Buffer,
  name: string,
  mapping?: { from: string; to: string }[],
) => {
  const upload = await as(api().post('/import/file'))
    .field('resource', 'uncategorized_bank_transaction')
    .field('params', JSON.stringify({ accountId }))
    .attach('file', file, name)
    .expect(200);
  const importId = upload.body.import.import_id;
  if (mapping) {
    await as(api().post(`/import/${importId}/mapping`))
      .send({ mapping })
      .expect(200);
  }
  return (await as(api().post(`/import/${importId}/import`)).expect(201)).body;
};

const lineCurrencies = async (accountId: number) => {
  const lines = await as(
    api().get(`/banking/uncategorized/accounts/${accountId}`),
  ).expect(200);
  return lines.body.data.map((line) => line.currency_code);
};

const ofx = (curdef: string) =>
  Buffer.from(
    `OFXHEADER:100\n\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>${curdef}` +
      `<BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261113<TRNAMT>-45.00` +
      `<FITID>${faker.string.alphanumeric(12)}<NAME>TESCO</STMTTRN></BANKTRANLIST>` +
      `</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`,
  );

describe('Bank statement import currency (e2e)', () => {
  it("stores the account's currency on every CSV line", async () => {
    const account = await newBankAccount();
    const result = await importStatement(
      account.id,
      Buffer.from('Date,Amount\n13/11/2026,-12.50\n14/11/2026,40.00\n'),
      'statement.csv',
      [
        { from: 'Date', to: 'date' },
        { from: 'Amount', to: 'amount' },
      ],
    );

    expect(result.errors).toEqual([]);
    expect(await lineCurrencies(account.id)).toEqual([
      account.currencyCode,
      account.currencyCode,
    ]);
  });

  it("stores an OFX statement's CURDEF when it matches the account", async () => {
    const account = await newBankAccount();
    const result = await importStatement(
      account.id,
      ofx(account.currencyCode),
      'statement.ofx',
    );

    expect(result.errors).toEqual([]);
    expect(await lineCurrencies(account.id)).toEqual([account.currencyCode]);
  });

  it('refuses OFX lines in a different currency from the account', async () => {
    const account = await newBankAccount();
    const other = account.currencyCode === 'JPY' ? 'CHF' : 'JPY';
    const result = await importStatement(
      account.id,
      ofx(other),
      'statement.ofx',
    );

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].error_message).toContain(
      `This line is in ${other}`,
    );
    expect(await lineCurrencies(account.id)).toEqual([]);
  });
});
