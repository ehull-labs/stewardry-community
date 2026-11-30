import * as request from 'supertest';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(300_000);

/*
 * Reports work in financial years (GLOSSARY.md, "Financial year"): a report
 * asked for without dates covers this financial year so far, from the
 * organisation's financial year start to today. Reports read at a single date
 * (ageing, balances, inventory valuation) stay at today.
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization)
    .set('Accept', 'application/json');

const pad = (value: number) => String(value).padStart(2, '0');

/** Today, as the server sees it. */
const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/**
 * The start of this financial year for a year starting on the given month
 * and day: this calendar year's start once it has passed, else last year's.
 */
const thisFinancialYearStart = (month: number, day: number) => {
  const now = today();
  const year = Number(now.slice(0, 4));
  const startThisYear = `${year}-${pad(month)}-${pad(day)}`;
  return now >= startThisYear
    ? startThisYear
    : `${year - 1}-${pad(month)}-${pad(day)}`;
};

const PERIOD_REPORTS = [
  '/reports/profit-loss-sheet',
  '/reports/balance-sheet',
  '/reports/trial-balance-sheet',
  '/reports/cashflow-statement',
  '/reports/general-ledger',
  '/reports/journal',
  '/reports/sales-by-items',
  '/reports/purchases-by-items',
  '/reports/transactions-by-customers',
  '/reports/transactions-by-vendors',
  '/reports/inventory-item-details',
];

const defaultPeriod = async (org: OnboardedOrg, path: string) => {
  const res = await as(org, api().get(path)).expect(200);
  return {
    fromDate: String(res.body.query.from_date).slice(0, 10),
    toDate: String(res.body.query.to_date).slice(0, 10),
  };
};

describe('Report default period (e2e)', () => {
  describe('a sole trader whose financial year starts on 6 April', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { businessType: 'sole_trader', fiscalYear: undefined },
      });
    });

    it.each(PERIOD_REPORTS)(
      '%s covers this financial year so far',
      async (path) => {
        expect(await defaultPeriod(org, path)).toEqual({
          fromDate: thisFinancialYearStart(4, 6),
          toDate: today(),
        });
      },
    );

    it('keeps the dates a report is asked for', async () => {
      const res = await as(
        org,
        api()
          .get('/reports/profit-loss-sheet')
          .query({ fromDate: '2025-01-01', toDate: '2025-12-31' }),
      ).expect(200);

      expect(String(res.body.query.from_date).slice(0, 10)).toBe('2025-01-01');
      expect(String(res.body.query.to_date).slice(0, 10)).toBe('2025-12-31');
    });

    it('still reads the receivable ageing at today', async () => {
      const res = await as(
        org,
        api().get('/reports/receivable-aging-summary'),
      ).expect(200);

      expect(String(res.body.query.as_date).slice(0, 10)).toBe(today());
    });
  });

  describe('a company whose financial year starts on 1 January', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { businessType: 'limited_company', fiscalYear: 'january' },
      });
    });

    it.each(PERIOD_REPORTS)(
      '%s covers the calendar year so far',
      async (path) => {
        expect(await defaultPeriod(org, path)).toEqual({
          fromDate: thisFinancialYearStart(1, 1),
          toDate: today(),
        });
      },
    );
  });
});
