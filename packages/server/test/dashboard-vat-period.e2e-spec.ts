import * as request from 'supertest';
import * as moment from 'moment';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';

jest.setTimeout(180_000);

/*
 * The dashboard VAT card follows the organisation's VAT quarter pattern. The
 * summary is always for today, so the expected period is worked out from the
 * `asOfDate` the response reports.
 */
let organizationId: string;
let accessToken: string;

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);

const setQuarterPattern = (vatQuarterPattern: string | null) =>
  authed(api().put('/organization'))
    .send({ vatRegistered: true, vatQuarterPattern })
    .expect(200);

const getVatPeriod = async () => {
  const res = await authed(api().get('/dashboard/summary')).expect(200);
  const body = res.body;
  const vat = body.vat;
  return {
    asOf: moment(body.asOfDate ?? body.as_of_date),
    from: vat.fromDate ?? vat.from_date,
    to: vat.toDate ?? vat.to_date,
  };
};

describe('Dashboard VAT period (e2e)', () => {
  beforeAll(async () => {
    const org = await createOnboardedOrg(app);
    organizationId = org.organizationId;
    accessToken = org.accessToken;
  }, 300_000);

  it('shows the current month for monthly returns', async () => {
    await setQuarterPattern('monthly');
    const { asOf, from, to } = await getVatPeriod();

    expect(from).toBe(asOf.format('YYYY-MM-01'));
    expect(to).toBe(asOf.clone().endOf('month').format('YYYY-MM-DD'));
  });

  it('shows the quarter ending in January, April, July or October for that pattern', async () => {
    await setQuarterPattern('jan_apr_jul_oct');
    const { asOf, from, to } = await getVatPeriod();

    expect([1, 4, 7, 10]).toContain(moment(to).month() + 1);
    expect(to).toBe(moment(to).endOf('month').format('YYYY-MM-DD'));
    expect(from).toBe(
      moment(to).subtract(2, 'months').startOf('month').format('YYYY-MM-DD'),
    );
    expect(asOf.isBetween(from, to, 'day', '[]')).toBe(true);
  });

  it('falls back to the calendar quarter with no quarter pattern', async () => {
    await setQuarterPattern(null);
    const { asOf, from, to } = await getVatPeriod();

    expect(from).toBe(asOf.clone().startOf('quarter').format('YYYY-MM-DD'));
    expect(to).toBe(asOf.clone().endOf('quarter').format('YYYY-MM-DD'));
  });
});
