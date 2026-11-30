import * as path from 'path';
import { spawnSync } from 'child_process';
import { knex, Knex } from 'knex';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import request = require('supertest');

jest.setTimeout(300_000);
jest.retryTimes(0);

/*
 * The books as the old code left them: applying and refunding never moved a
 * counter, so nothing stopped a credit being spent twice. Written straight to
 * the database, because the API refuses to make this mess today.
 */
let org: OnboardedOrg;
let tenantDb: Knex;

const cli = (...args: string[]) =>
  spawnSync('pnpm', ['cli', ...args], {
    cwd: path.resolve(__dirname, '..'),
    env: process.env,
    encoding: 'utf8',
  });

const checksums = async () => {
  const [rows] = await tenantDb.raw(
    'CHECKSUM TABLE VENDOR_CREDITS, BILLS, VENDOR_CREDIT_APPLIED_BILL',
  );
  return rows;
};

beforeAll(async () => {
  org = await createOnboardedOrg(app);
  tenantDb = knex({
    client: 'mysql',
    connection: {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: `bigcapital_tenant_${org.organizationId}`,
    },
  });
  const vendor = await request(app.getHttpServer())
    .post('/vendors')
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId)
    .send({ displayName: 'Old books vendor' })
    .expect(201);
  const vendorId = vendor.body.id;

  await tenantDb('BILLS').insert({
    ID: 500,
    VENDOR_ID: vendorId,
    BILL_NUMBER: 'B-OLD',
    BILL_DATE: '2026-01-10',
    AMOUNT: 100,
    PAYMENT_AMOUNT: 100,
    CREDITED_AMOUNT: 0,
    CURRENCY_CODE: 'GBP',
    OPENED_AT: '2026-01-10',
  });
  await tenantDb('VENDOR_CREDITS').insert({
    ID: 600,
    VENDOR_ID: vendorId,
    VENDOR_CREDIT_NUMBER: 'VC-OLD',
    VENDOR_CREDIT_DATE: '2026-01-11',
    AMOUNT: 100,
    REFUNDED_AMOUNT: 0,
    INVOICED_AMOUNT: 0,
    CURRENCY_CODE: 'GBP',
    OPENED_AT: '2026-01-11',
  });
  await tenantDb('VENDOR_CREDIT_APPLIED_BILL').insert([
    { BILL_ID: 500, VENDOR_CREDIT_ID: 600, AMOUNT: 70 },
    { BILL_ID: 500, VENDOR_CREDIT_ID: 600, AMOUNT: 40 },
  ]);
  const account = await tenantDb('ACCOUNTS').first('ID');

  await tenantDb('REFUND_VENDOR_CREDIT_TRANSACTIONS').insert({
    VENDOR_CREDIT_ID: 600,
    DATE: '2026-01-12',
    AMOUNT: 30,
    CURRENCY_CODE: 'GBP',
    DEPOSIT_ACCOUNT_ID: account.ID,
  });
}, 300_000);

afterAll(async () => {
  await tenantDb?.destroy();
});

describe('tenants:credit-balances', () => {
  it('lists every affected document with old value, new value and over-use, changing nothing', async () => {
    const before = await checksums();
    const result = cli('tenants:credit-balances', '--org', org.organizationId);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      'vendor credit VC-OLD (id 600): refunded 0 -> 30, applied 0 -> 110, ' +
        'creditable 100, over-used 40',
    );
    expect(result.stdout).toContain(
      'bill B-OLD (id 500): credited 0 -> 110, paid 100, total 100, over-used 110',
    );
    expect(result.stdout).toMatch(
      /2 document\(s\) would change, 2 over-used by 150 in all/,
    );
    expect(await checksums()).toEqual(before);
  });

  it('still shows the over-use once the recompute has run', async () => {
    await tenantDb('VENDOR_CREDITS')
      .where({ ID: 600 })
      .update({ REFUNDED_AMOUNT: 30, INVOICED_AMOUNT: 110 });
    await tenantDb('BILLS').where({ ID: 500 }).update({ CREDITED_AMOUNT: 110 });

    const result = cli('tenants:credit-balances', '--org', org.organizationId);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      'vendor credit VC-OLD (id 600): refunded 30 -> 30, applied 110 -> 110, ' +
        'creditable 100, over-used 40',
    );
    expect(result.stdout).toMatch(
      /0 document\(s\) would change, 2 over-used by 150 in all/,
    );
  });

  it('fails for an organisation it cannot find', () => {
    const result = cli('tenants:credit-balances', '--org', 'no-such-org');
    expect(result.status).not.toBe(0);
  });
});
