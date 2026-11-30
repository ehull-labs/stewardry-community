import * as request from 'supertest';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';

jest.setTimeout(180_000);
// The journeys add up in one set of books; a retry would claim them again.
jest.retryTimes(0);

/*
 * The 10,000-mile threshold counts the miles claimed in a tax year (6 April
 * to 5 April). A journey on 5 April belongs to the tax year ending that day
 * and one on 6 April to the tax year starting then, read from the calendar
 * date alone. This spec builds its own sole trader so no other journeys count.
 */
let organizationId: string;
let accessToken: string;
let accountIds: Record<string, number>;

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);

const quote = async (paymentDate: string) => {
  const res = await authed(api().get('/expenses/mileage/quote'))
    .query({ paymentDate, vehicleType: 'car_van', miles: 10 })
    .expect(200);
  return res.body;
};

const claimJourney = (paymentDate: string, miles: number) =>
  authed(api().post('/expenses/mileage'))
    .send({
      paymentDate,
      vehicleType: 'car_van',
      miles,
      expenseAccountId: accountIds['40011'],
      paymentAccountId: accountIds['30005'],
      publish: true,
    })
    .expect(201);

describe('Mileage tax year (e2e)', () => {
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

  it('counts a journey on 5 April towards the tax year ending that day', async () => {
    await claimJourney('2026-04-05', 120);

    const endOfYear = await quote('2026-04-05');
    expect(endOfYear.tax_year).toEqual({
      start: '2025-04-06',
      end: '2026-04-05',
    });
    expect(endOfYear.miles_already_claimed).toBe(120);

    const startOfYear = await quote('2025-04-06');
    expect(startOfYear.miles_already_claimed).toBe(120);

    const nextYear = await quote('2026-04-06');
    expect(nextYear.miles_already_claimed).toBe(0);
  });

  it('counts a journey on 6 April towards the tax year starting that day', async () => {
    await claimJourney('2026-04-06', 75);

    const startOfYear = await quote('2026-04-06');
    expect(startOfYear.tax_year).toEqual({
      start: '2026-04-06',
      end: '2027-04-05',
    });
    expect(startOfYear.miles_already_claimed).toBe(75);

    const endOfYear = await quote('2027-04-05');
    expect(endOfYear.miles_already_claimed).toBe(75);

    const lastYear = await quote('2026-04-05');
    expect(lastYear.miles_already_claimed).toBe(120);
  });
});
