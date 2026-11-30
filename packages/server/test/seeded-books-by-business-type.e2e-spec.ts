import * as request from 'supertest';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(900_000);

/*
 * A new organisation's business type decides the chart of accounts and the
 * accounting basis it starts with. Changing the type later changes neither
 * (ADR 0005), so each case builds its own organisation.
 */
const api = () => request(app.getHttpServer());
const as = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const chartOf = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/accounts')).expect(200);
  const accounts = res.body.accounts ?? res.body.data ?? res.body;

  return accounts.map((a: any) => ({
    name: a.name,
    code: a.code,
    slug: a.slug,
    accountType: a.account_type ?? a.accountType,
    taxCategory: a.tax_category ?? a.taxCategory ?? null,
  }));
};

const accountingBasisOf = async (org: OnboardedOrg) => {
  const res = await as(org, api().get('/settings')).expect(200);
  const settings = res.body.settings ?? res.body.data ?? res.body;
  const setting = settings.find(
    (s: any) => s.group === 'organization' && s.key === 'accounting_basis',
  );

  return setting?.value;
};

const namesOf = (chart: { name: string }[]) => chart.map((a) => a.name);

const OWNER_ACCOUNTS = ['Capital Introduced', 'Drawings', "Owner's Equity"];
const COMPANY_ACCOUNTS = [
  'Share Capital',
  'Dividends',
  "Director's Loan",
  'Corporation Tax',
];
const LLP_ACCOUNTS = ["Members' Capital", "Members' Drawings", "Members' Loan"];
const SELF_EMPLOYMENT_CODES = [
  '40012',
  '40013',
  '40014',
  '40015',
  '40016',
  '40017',
  '40018',
  '40019',
];
const INCOME_AND_EXPENSE_TYPES = [
  'income',
  'other-income',
  'cost-of-goods-sold',
  'expense',
  'other-expense',
];

/** A company's or LLP's chart: no self-employment accounts, no categories. */
const expectNoSelfEmploymentBooks = (chart: any[]) => {
  SELF_EMPLOYMENT_CODES.forEach((code) =>
    expect(chart.map((a) => a.code)).not.toContain(code),
  );
  expect(chart.filter((a) => a.taxCategory)).toEqual([]);
};

describe('Seeded books by business type (e2e)', () => {
  describe.each([['sole_trader'], ['partnership']])('a new %s', (type) => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, { build: { businessType: type } });
    });

    it('starts with the owner accounts and none of the company accounts', async () => {
      const chart = await chartOf(org);

      expect(chart).toEqual(
        expect.arrayContaining([
          {
            name: 'Capital Introduced',
            code: '30005',
            slug: 'capital-introduced',
            accountType: 'equity',
            taxCategory: null,
          },
          {
            name: 'Drawings',
            code: '30004',
            slug: 'drawings',
            accountType: 'equity',
            taxCategory: null,
          },
          {
            name: "Owner's Equity",
            code: '30003',
            slug: 'owner-equity',
            accountType: 'equity',
            taxCategory: null,
          },
          {
            name: 'Retained Earnings',
            code: '30001',
            slug: 'retained-earnings',
            accountType: 'equity',
            taxCategory: null,
          },
        ]),
      );
      COMPANY_ACCOUNTS.forEach((name) =>
        expect(namesOf(chart)).not.toContain(name),
      );
    });

    it('starts with an account for every SA103F box it lacked, each with its tax category', async () => {
      const chart = await chartOf(org);

      expect(chart).toEqual(
        expect.arrayContaining(
          [
            ['Staff Costs', '40012', 'staff-costs', 'staff_costs'],
            [
              'Travel and Vehicle Costs',
              '40013',
              'travel-and-vehicle-costs',
              'travel',
            ],
            [
              'Repairs and Maintenance',
              '40014',
              'repairs-and-maintenance',
              'repairs',
            ],
            ['Advertising', '40015', 'advertising', 'advertising'],
            ['Loan Interest', '40016', 'loan-interest', 'interest'],
            ['Bad Debts', '40017', 'bad-debts', 'bad_debts'],
            [
              'Professional Fees',
              '40018',
              'professional-fees',
              'professional_fees',
            ],
            ['Use of Home', '40019', 'use-of-home', 'use_of_home'],
          ].map(([name, code, slug, taxCategory]) => ({
            name,
            code,
            slug,
            accountType: 'expense',
            taxCategory,
          })),
        ),
      );
    });

    it('starts with a tax category on every income and expense account', async () => {
      const chart = await chartOf(org);
      const byCode = (code: string) =>
        chart.find((a: any) => a.code === code)?.taxCategory;

      expect(
        chart.filter(
          (a: any) =>
            INCOME_AND_EXPENSE_TYPES.includes(a.accountType) && !a.taxCategory,
        ),
      ).toEqual([]);
      expect(
        ['50001', '50004', '40002', '40004', '40003', '40006', '40007'].map(
          byCode,
        ),
      ).toEqual([
        'turnover',
        'other_business_income',
        'cost_of_goods',
        'premises_costs',
        'office_costs',
        'financial_charges',
        'depreciation',
      ]);
      expect(
        chart.filter(
          (a: any) =>
            !INCOME_AND_EXPENSE_TYPES.includes(a.accountType) && a.taxCategory,
        ),
      ).toEqual([]);
    });

    it('starts on cash basis', async () => {
      expect(await accountingBasisOf(org)).toBe('cash');
    });
  });

  describe('a new sole trader working in Arabic', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { businessType: 'sole_trader', language: 'ar' },
      });
    });

    it('names the self-employment accounts in Arabic', async () => {
      const chart = await chartOf(org);
      const nameOf = (code: string) =>
        chart.find((a: any) => a.code === code)?.name;

      expect(nameOf('40012')).toBe('تكاليف الموظفين');
      expect(nameOf('40019')).toBe('استخدام المنزل');
    });
  });

  describe('a new limited company', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { businessType: 'limited_company' },
      });
    });

    it('starts with the company accounts and none of the owner or LLP accounts', async () => {
      const chart = await chartOf(org);

      expect(chart).toEqual(
        expect.arrayContaining([
          {
            name: 'Share Capital',
            code: '30006',
            slug: 'share-capital',
            accountType: 'equity',
            taxCategory: null,
          },
          {
            name: 'Dividends',
            code: '30007',
            slug: 'dividends',
            accountType: 'equity',
            taxCategory: null,
          },
          {
            name: "Director's Loan",
            code: '20007',
            slug: 'directors-loan',
            accountType: 'other-current-liability',
            taxCategory: null,
          },
          {
            name: 'Corporation Tax',
            code: '20008',
            slug: 'corporation-tax',
            accountType: 'other-current-liability',
            taxCategory: null,
          },
          {
            name: 'Retained Earnings',
            code: '30001',
            slug: 'retained-earnings',
            accountType: 'equity',
            taxCategory: null,
          },
        ]),
      );
      [...OWNER_ACCOUNTS, ...LLP_ACCOUNTS].forEach((name) =>
        expect(namesOf(chart)).not.toContain(name),
      );
    });

    it('starts with no self-employment accounts and no tax categories', async () => {
      expectNoSelfEmploymentBooks(await chartOf(org));
    });

    it('starts on accrual basis', async () => {
      expect(await accountingBasisOf(org)).toBe('accrual');
    });
  });

  describe('a new LLP', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, { build: { businessType: 'llp' } });
    });

    it("starts with members' capital, drawings and loan, and none of the owner or company accounts", async () => {
      const chart = await chartOf(org);

      expect(chart).toEqual(
        expect.arrayContaining([
          {
            name: "Members' Capital",
            code: '30008',
            slug: 'members-capital',
            accountType: 'equity',
            taxCategory: null,
          },
          {
            name: "Members' Drawings",
            code: '30009',
            slug: 'members-drawings',
            accountType: 'equity',
            taxCategory: null,
          },
          {
            name: "Members' Loan",
            code: '20009',
            slug: 'members-loan',
            accountType: 'other-current-liability',
            taxCategory: null,
          },
          {
            name: 'Retained Earnings',
            code: '30001',
            slug: 'retained-earnings',
            accountType: 'equity',
            taxCategory: null,
          },
        ]),
      );
      [...OWNER_ACCOUNTS, ...COMPANY_ACCOUNTS].forEach((name) =>
        expect(namesOf(chart)).not.toContain(name),
      );
    });

    it('starts with no self-employment accounts and no tax categories', async () => {
      expectNoSelfEmploymentBooks(await chartOf(org));
    });

    it('starts on accrual basis', async () => {
      expect(await accountingBasisOf(org)).toBe('accrual');
    });
  });

  describe('a new organisation with no business type', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: {
          baseCurrency: 'USD',
          location: 'US',
          fiscalYear: 'january',
          timezone: 'America/New_York',
        },
      });
    });

    it("starts with today's chart", async () => {
      const chart = namesOf(await chartOf(org));

      expect(chart).toEqual(
        expect.arrayContaining([
          'Retained Earnings',
          "Owner's Equity",
          'Drawings',
        ]),
      );
      expect(chart).not.toContain('Capital Introduced');
      [...COMPANY_ACCOUNTS, ...LLP_ACCOUNTS].forEach((name) =>
        expect(chart).not.toContain(name),
      );
    });

    it('starts on accrual basis', async () => {
      expect(await accountingBasisOf(org)).toBe('accrual');
    });
  });

  describe('changing business type in Preferences', () => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, {
        build: { businessType: 'sole_trader' },
      });
    });

    it('leaves the chart and the accounting basis as they were', async () => {
      const chartBefore = await chartOf(org);

      await as(org, api().put('/organization'))
        .send({ businessType: 'limited_company' })
        .expect(200);

      const metadata = (
        await as(org, api().get('/organization/current')).expect(200)
      ).body.metadata;
      expect(metadata.business_type).toBe('limited_company');
      // A company shows no tax categories, so compare the accounts alone.
      const withoutCategories = (chart: any[]) =>
        chart.map(({ taxCategory: _taxCategory, ...account }) => account);
      expect(withoutCategories(await chartOf(org))).toEqual(
        withoutCategories(chartBefore),
      );
      expect(namesOf(chartBefore)).toContain('Capital Introduced');
      expect(namesOf(chartBefore)).not.toContain('Share Capital');
      expect(await accountingBasisOf(org)).toBe('cash');
    });
  });
});
