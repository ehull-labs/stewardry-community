import * as path from 'path';
import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';

// Uploads are stored under the static folder, which main.ts sets up.
global.__static_dirname = path.join(__dirname, '../static');
jest.setTimeout(180_000);
jest.retryTimes(0);

/*
 * The miles counted towards the 10,000-mile threshold are kept on mileage
 * expense lines. Only the mileage endpoint may set or change them: the
 * generic expense endpoints and the expense import refuse mileage fields and
 * refuse to edit a mileage claim.
 */
let organizationId: string;
let accessToken: string;
let accountIds: Record<string, number>;

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);

const expenseBody = (line: Record<string, unknown> = {}) => ({
  paymentDate: '2026-11-10',
  paymentAccountId: accountIds['30005'],
  referenceNo: faker.string.alphanumeric(10),
  publish: true,
  categories: [
    {
      index: 1,
      expenseAccountId: accountIds['40011'],
      amount: 45,
      description: 'Travel',
      ...line,
    },
  ],
});

const recordMileage = async (miles: number) => {
  const res = await authed(api().post('/expenses/mileage'))
    .send({
      paymentDate: '2026-11-10',
      vehicleType: 'car_van',
      miles,
      expenseAccountId: accountIds['40011'],
      paymentAccountId: accountIds['30005'],
      publish: true,
    })
    .expect(201);
  return res.body.id;
};

const milesAlreadyClaimed = async () => {
  const res = await authed(api().get('/expenses/mileage/quote'))
    .query({ paymentDate: '2026-11-10', vehicleType: 'car_van', miles: 1 })
    .expect(200);
  return res.body.milesAlreadyClaimed ?? res.body.miles_already_claimed;
};

describe('Mileage expenses change only through the mileage dialog (e2e)', () => {
  beforeAll(async () => {
    const org = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader' },
    });
    organizationId = org.organizationId;
    accessToken = org.accessToken;

    const res = await authed(api().get('/accounts')).expect(200);
    const accounts = res.body.accounts ?? res.body.data ?? res.body;
    accountIds = Object.fromEntries(accounts.map((a: any) => [a.code, a.id]));
  }, 300_000);

  describe('the generic expense endpoint refuses mileage fields', () => {
    it.each([
      ['allowanceType', { allowanceType: 'car_van' }],
      ['quantity', { quantity: 100 }],
      ['unitRate', { unitRate: 0.45 }],
      [
        'all three',
        { allowanceType: 'car_van', quantity: 100, unitRate: 0.45 },
      ],
    ])('on create (%s)', async (_name, line) => {
      const res = await authed(api().post('/expenses'))
        .send(expenseBody(line))
        .expect(400);
      expect(JSON.stringify(res.body)).toMatch(/mileage/i);
    });

    it('on edit', async () => {
      const created = await authed(api().post('/expenses'))
        .send(expenseBody())
        .expect(201);

      const res = await authed(api().put(`/expenses/${created.body.id}`))
        .send(expenseBody({ allowanceType: 'car_van', quantity: 9000 }))
        .expect(400);
      expect(JSON.stringify(res.body)).toMatch(/mileage/i);
    });

    it('still creates and edits an ordinary expense', async () => {
      const created = await authed(api().post('/expenses'))
        .send(expenseBody())
        .expect(201);

      await authed(api().put(`/expenses/${created.body.id}`))
        .send(expenseBody({ amount: 60 }))
        .expect(200);
    });
  });

  describe('a mileage claim', () => {
    it('cannot be edited through the generic expense endpoint', async () => {
      const before = await milesAlreadyClaimed();
      const expenseId = await recordMileage(120);

      const res = await authed(api().put(`/expenses/${expenseId}`))
        .send(expenseBody({ amount: 10 }))
        .expect(400);
      expect(res.body.errors[0].type).toBe('EXPENSE_IS_MILEAGE_CLAIM');
      expect(res.body.errors[0].message).toMatch(/mileage dialog/i);

      expect(await milesAlreadyClaimed()).toBe(before + 120);
    });

    it('is still recorded through the mileage endpoint, banded on the miles already claimed', async () => {
      const before = await milesAlreadyClaimed();
      const expenseId = await recordMileage(50);

      const res = await authed(api().get(`/expenses/${expenseId}`)).expect(200);
      const lines = res.body.categories;
      expect(lines.length).toBeGreaterThan(0);
      expect(
        lines.reduce((sum: number, l: any) => sum + Number(l.quantity), 0),
      ).toBe(50);
      expect(await milesAlreadyClaimed()).toBe(before + 50);
    });
  });

  describe('the expense import', () => {
    const uploadSheet = async (csv: string) => {
      const upload = await authed(api().post('/import/file'))
        .field('resource', 'Expense')
        .attach('file', Buffer.from(csv), 'expenses.csv')
        .expect(200);
      return upload.body.import.import_id;
    };

    it.each(['allowanceType', 'quantity', 'unitRate'])(
      'refuses a sheet column mapped to the mileage field %s',
      async (field) => {
        const importId = await uploadSheet(
          'Payment Date,Payment Account,Expense Account,Amount,Mileage\n' +
            '2026-11-10,Capital Introduced,Other Expenses,45,100\n',
        );
        await authed(api().post(`/import/${importId}/mapping`))
          .send({
            mapping: [
              { from: 'Payment Date', to: 'paymentDate' },
              { from: 'Payment Account', to: 'paymentAccountId' },
              {
                from: 'Expense Account',
                to: 'expenseAccountId',
                group: 'categories',
              },
              { from: 'Amount', to: 'amount', group: 'categories' },
              { from: 'Mileage', to: field, group: 'categories' },
            ],
          })
          .expect(400);
      },
    );

    it('records no miles from a sheet that carries a mileage column', async () => {
      const before = await milesAlreadyClaimed();
      const importId = await uploadSheet(
        'Payment Date,Payment Account,Expense Account,Amount,quantity\n' +
          '2026-11-10,Capital Introduced,Other Expenses,45,9000\n',
      );
      await authed(api().post(`/import/${importId}/mapping`))
        .send({
          mapping: [
            { from: 'Payment Date', to: 'paymentDate' },
            { from: 'Payment Account', to: 'paymentAccountId' },
            {
              from: 'Expense Account',
              to: 'expenseAccountId',
              group: 'categories',
            },
            { from: 'Amount', to: 'amount', group: 'categories' },
          ],
        })
        .expect(200);
      await authed(api().post(`/import/${importId}/import`)).expect(201);

      expect(await milesAlreadyClaimed()).toBe(before);
    });
  });
});
