import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(180_000);
jest.retryTimes(0);

let org: OnboardedOrg;
let vendorId: number;
let itemId: number;
let bankAccountId: number;
let vat20: number;

const authed = (req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);
const api = () => request(app.getHttpServer());

const lines = (rate: number, taxed = false) => [
  {
    index: 1,
    itemId,
    quantity: 1,
    rate,
    ...(taxed ? { taxRateId: vat20 } : {}),
  },
];

const billBody = (rate: number, billNumber: string, taxed = false) => ({
  vendorId,
  billDate: '2026-02-01',
  dueDate: '2026-02-01',
  billNumber,
  open: true,
  entries: lines(rate, taxed),
});

const createBill = async (rate: number, taxed = false) => {
  const billNumber = faker.string.alphanumeric(10);
  const res = await authed(api().post('/bills'))
    .send(billBody(rate, billNumber, taxed))
    .expect(201);
  return { id: res.body.id, billNumber };
};

const pay = (billId: number, amount: number) =>
  authed(api().post('/bill-payments'))
    .send({
      vendorId,
      paymentDate: '2026-02-02',
      paymentAccountId: bankAccountId,
      paymentNumber: faker.string.alphanumeric(10),
      amount,
      entries: [{ billId, paymentAmount: amount }],
    })
    .expect(201);

const credit = async (billId: number, amount: number) => {
  const res = await authed(api().post('/vendor-credits'))
    .send({
      vendorId,
      vendorCreditDate: '2026-02-03',
      vendorCreditNumber: faker.string.alphanumeric(10),
      open: true,
      entries: lines(amount),
    })
    .expect(201);
  await authed(api().post(`/vendor-credits/${res.body.id}/apply-to-bills`))
    .send({ date: '2026-02-04', entries: [{ billId, amount }] })
    .expect(201);
};

beforeAll(async () => {
  org = await createOnboardedOrg(app);

  const vendor = await authed(api().post('/vendors'))
    .send({ displayName: 'Settled Vendor', currencyCode: 'GBP' })
    .expect(201);
  vendorId = vendor.body.id;

  const accounts = await authed(api().get('/accounts')).expect(200);
  const list = accounts.body.accounts ?? accounts.body;
  const byCode = (code: string) => list.find((a) => a.code === code).id;
  bankAccountId = byCode('10001');

  const item = await authed(api().post('/items'))
    .send({
      name: 'Settled Item',
      type: 'service',
      purchasable: true,
      sellable: true,
      sellAccountId: byCode('50002'),
      costAccountId: byCode('40002'),
    })
    .expect(201);
  itemId = parseInt(item.body.id, 10);

  const taxRate = await authed(api().post('/tax-rates'))
    .send({
      name: 'VAT 20%',
      rate: 20,
      code: faker.string.alphanumeric(8),
      active: true,
    })
    .expect(201);
  vat20 = taxRate.body.id;
}, 300_000);

describe('Editing a settled bill', () => {
  it('refuses an amount below what was paid and credited together', async () => {
    const { id, billNumber } = await createBill(1000);
    await pay(id, 300);
    await credit(id, 600);

    const res = await authed(api().put(`/bills/${id}`)).send(
      billBody(800, billNumber),
    );

    expect(res.status).toBe(400);
    expect(res.body.errors[0].type).toBe(
      'BILL_AMOUNT_SMALLER_THAN_PAID_AMOUNT',
    );
  });

  it('allows an amount that still covers them, down to the penny', async () => {
    const { id, billNumber } = await createBill(1000);
    await pay(id, 300);
    await credit(id, 600);

    await authed(api().put(`/bills/${id}`))
      .send(billBody(900, billNumber))
      .expect(200);
  });

  it('measures against the total with its VAT, not the amount before it', async () => {
    // 100 + 20 VAT, paid 120 in full. Saving it unchanged must stay possible.
    const { id, billNumber } = await createBill(100, true);
    await pay(id, 120);

    await authed(api().put(`/bills/${id}`))
      .send(billBody(100, billNumber, true))
      .expect(200);
  });
});
