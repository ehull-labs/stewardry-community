import * as request from 'supertest';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(300_000);

/*
 * The purchases by items report works with only a date range: its two
 * optional flags default to false, as on the sales by items report.
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization)
    .set('Accept', 'application/json');

const dates = { fromDate: '2025-04-06', toDate: '2026-04-05' };

describe('Purchases by items optional flags (e2e)', () => {
  let org: OnboardedOrg;

  beforeAll(async () => {
    org = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader', fiscalYear: undefined },
    });
  });

  it('answers 200 with only a date range', async () => {
    await as(org, api().get('/reports/purchases-by-items').query(dates)).expect(
      200,
    );
  });

  it.each(['noneTransactions', 'onlyActive'])(
    'accepts %s on its own',
    async (flag) => {
      await as(
        org,
        api()
          .get('/reports/purchases-by-items')
          .query({ ...dates, [flag]: 'true' }),
      ).expect(200);
    },
  );

  it('accepts both flags', async () => {
    await as(
      org,
      api()
        .get('/reports/purchases-by-items')
        .query({ ...dates, noneTransactions: 'true', onlyActive: 'false' }),
    ).expect(200);
  });
});
