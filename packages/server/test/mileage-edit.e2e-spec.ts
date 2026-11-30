import * as request from 'supertest';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';

jest.setTimeout(180_000);
// The journeys add up in one set of books; a retry would claim them again.
jest.retryTimes(0);

/*
 * A mileage claim changes only through its own endpoint: its date, journey
 * and miles can be edited, and the allowance is worked out again at the
 * rates for the claim's tax year, given the miles of every other journey
 * claimed that year. The miles counted towards the 10,000-mile threshold
 * follow the edit, including into another tax year.
 */
let organizationId: string;
let accessToken: string;
let accountIds: Record<string, number>;

// The API sends dates as instants in the server's time zone; read them back
// as the calendar date they were saved on (the test shares that time zone).
const calendarDate = (value: string) => {
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);

const journey = (
  paymentDate: string,
  miles: number,
  extra: Record<string, unknown> = {},
) => ({
  paymentDate,
  vehicleType: 'car_van',
  miles,
  expenseAccountId: accountIds['40013'] ?? accountIds['40011'],
  paymentAccountId: accountIds['30005'],
  publish: true,
  ...extra,
});

const claim = async (paymentDate: string, miles: number) =>
  (
    await authed(api().post('/expenses/mileage'))
      .send(journey(paymentDate, miles))
      .expect(201)
  ).body.id as number;

const edit = (id: number, body: Record<string, unknown>) =>
  authed(api().put(`/expenses/mileage/${id}`)).send(body);

const milesClaimed = async (paymentDate: string) =>
  (
    await authed(api().get('/expenses/mileage/quote'))
      .query({ paymentDate, vehicleType: 'car_van', miles: 1 })
      .expect(200)
  ).body.miles_already_claimed;

const getExpense = async (id: number) =>
  (await authed(api().get(`/expenses/${id}`)).expect(200)).body;

const bandsOf = (expense: any) =>
  expense.categories.map((l: any) => ({
    miles: Number(l.quantity),
    rate: Number(l.unit_rate),
  }));

describe('Editing a mileage claim (e2e)', () => {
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

  // Tax year 2024-25 is used only by this block.
  describe('within a tax year', () => {
    it('changes the date, journey details and miles', async () => {
      const id = await claim('2024-05-10', 100);

      await edit(
        id,
        journey('2024-05-12', 150, {
          description: 'Client visit, Leeds',
          referenceNo: 'TRIP-1',
        }),
      ).expect(200);

      const expense = await getExpense(id);
      expect(calendarDate(expense.payment_date)).toBe('2024-05-12');
      expect(expense.description).toBe('Client visit, Leeds');
      expect(expense.reference_no).toBe('TRIP-1');
      expect(expense.total_amount).toBe(67.5);
      expect(bandsOf(expense)).toEqual([{ miles: 150, rate: 0.45 }]);
      expect(await milesClaimed('2024-06-01')).toBe(150);
    });

    it('splits the claim when the edit takes it across the 10,000-mile threshold', async () => {
      // 150 miles are already claimed this year by the journey above.
      const other = await claim('2024-06-01', 9750);
      const id = await claim('2024-07-01', 50);
      expect((await getExpense(id)).total_amount).toBe(22.5);

      await edit(id, journey('2024-07-01', 300)).expect(200);

      const expense = await getExpense(id);
      // 10,000 - (150 + 9,750) = 100 miles left at 45p, the rest at 25p.
      expect(bandsOf(expense)).toEqual([
        { miles: 100, rate: 0.45 },
        { miles: 200, rate: 0.25 },
      ]);
      expect(expense.total_amount).toBe(95);
      expect(await milesClaimed('2024-08-01')).toBe(150 + 9750 + 300);

      // Back under the threshold: the whole journey at 45p again.
      await edit(id, journey('2024-07-01', 80)).expect(200);
      expect(bandsOf(await getExpense(id))).toEqual([
        { miles: 80, rate: 0.45 },
      ]);
      expect(await milesClaimed('2024-08-01')).toBe(150 + 9750 + 80);
      expect(other).toBeDefined();
    });

    it('changes the vehicle and pays its rate', async () => {
      const id = await claim('2024-09-01', 100);
      await edit(
        id,
        journey('2024-09-01', 100, { vehicleType: 'bicycle' }),
      ).expect(200);

      const expense = await getExpense(id);
      expect(expense.total_amount).toBe(20);
      expect(expense.categories[0].allowance_type).toBe('bicycle');
    });
  });

  describe('into another tax year', () => {
    it('moves the miles to the new tax year and pays its rates', async () => {
      // Tax year 2022-23 is past the threshold; 2023-24 is empty.
      await claim('2022-05-01', 10000);
      const id = await claim('2022-06-01', 100);
      expect((await getExpense(id)).total_amount).toBe(25);

      await edit(id, journey('2023-06-01', 100)).expect(200);

      expect(await milesClaimed('2022-07-01')).toBe(10000);
      expect(await milesClaimed('2023-07-01')).toBe(100);
      const expense = await getExpense(id);
      expect(bandsOf(expense)).toEqual([{ miles: 100, rate: 0.45 }]);
      expect(expense.total_amount).toBe(45);
    });

    it('counts 5 April in the tax year ending that day', async () => {
      const id = await claim('2023-06-02', 10);
      await edit(id, journey('2023-04-05', 10)).expect(200);

      expect(await milesClaimed('2023-04-05')).toBe(10000 + 10);
      expect((await getExpense(id)).total_amount).toBe(2.5);
    });
  });

  describe('the quote while editing', () => {
    it('leaves the claim being edited out of the miles already claimed', async () => {
      const id = await claim('2021-05-01', 400);
      const res = await authed(api().get('/expenses/mileage/quote'))
        .query({
          paymentDate: '2021-05-01',
          vehicleType: 'car_van',
          miles: 400,
          expenseId: id,
        })
        .expect(200);
      expect(res.body.miles_already_claimed).toBe(0);
    });
  });

  it('refuses an expense that is not a mileage claim', async () => {
    const ordinary = await authed(api().post('/expenses'))
      .send({
        paymentDate: '2024-05-10',
        paymentAccountId: accountIds['30005'],
        publish: true,
        categories: [
          { index: 1, expenseAccountId: accountIds['40011'], amount: 10 },
        ],
      })
      .expect(201);

    const res = await edit(ordinary.body.id, journey('2024-05-10', 10)).expect(
      400,
    );
    expect(res.body.errors[0].type).toBe('EXPENSE_IS_NOT_MILEAGE_CLAIM');
  });
});
