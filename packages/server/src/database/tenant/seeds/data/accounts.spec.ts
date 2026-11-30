import {
  taxCategoryFitsAccountType,
  taxCategoryKindForAccountType,
} from '@/modules/SelfAssessment/TaxCategories';
import { AccountsData, chartFor } from './accounts';

const typeOf = (account: any) => account.account_type ?? account.accountType;
const names = (chart: any[]) => chart.map((a) => a.name);

const OWNER_ACCOUNTS = ['Capital Introduced', 'Drawings', "Owner's Equity"];
const COMPANY_ACCOUNTS = [
  'Share Capital',
  'Dividends',
  "Director's Loan",
  'Corporation Tax',
];
const LLP_ACCOUNTS = ["Members' Capital", "Members' Drawings", "Members' Loan"];

const charts = [
  ['a sole trader', chartFor('sole_trader')],
  ['a partnership', chartFor('partnership')],
  ['a limited company', chartFor('limited_company')],
  ['an LLP', chartFor('llp')],
  ['an organisation with no business type', chartFor(null)],
] as const;

describe('the chart of accounts a new organisation is seeded with', () => {
  describe.each(charts)('for %s', (_label, chart) => {
    it('gives every account its own code', () => {
      const codes = chart.map((a: any) => a.code);
      const duplicates = codes.filter((c, i) => codes.indexOf(c) !== i);
      expect(duplicates).toEqual([]);
    });

    it('gives every account its own slug', () => {
      const slugs = chart.map((a: any) => a.slug);
      const duplicates = slugs.filter((s, i) => slugs.indexOf(s) !== i);
      expect(duplicates).toEqual([]);
    });

    it('keeps Retained Earnings', () => {
      expect(names(chart)).toContain('Retained Earnings');
    });
  });

  it.each([['sole_trader' as const], ['partnership' as const]])(
    'gives a %s the owner accounts and none of the company accounts',
    (type) => {
      const chart = names(chartFor(type));

      expect(chart).toEqual(expect.arrayContaining(OWNER_ACCOUNTS));
      COMPANY_ACCOUNTS.forEach((name) => expect(chart).not.toContain(name));
    },
  );

  it('gives a limited company the company accounts and none of the owner or LLP accounts', () => {
    const chart = names(chartFor('limited_company'));

    expect(chart).toEqual(expect.arrayContaining(COMPANY_ACCOUNTS));
    [...OWNER_ACCOUNTS, ...LLP_ACCOUNTS].forEach((name) =>
      expect(chart).not.toContain(name),
    );
  });

  it("gives an LLP members' capital, drawings and loan, and none of the owner or company accounts", () => {
    const chart = chartFor('llp');

    expect(
      chart
        .filter((a: any) => LLP_ACCOUNTS.includes(a.name))
        .map((a: any) => [a.name, a.code, a.slug, typeOf(a)]),
    ).toEqual([
      ["Members' Capital", '30008', 'members-capital', 'equity'],
      ["Members' Drawings", '30009', 'members-drawings', 'equity'],
      ["Members' Loan", '20009', 'members-loan', 'other-current-liability'],
    ]);
    [...OWNER_ACCOUNTS, ...COMPANY_ACCOUNTS].forEach((name) =>
      expect(names(chart)).not.toContain(name),
    );
  });

  it('never gives two different accounts the same code or slug, across every business type', () => {
    const accounts = new Map<string, any>();
    for (const [, chart] of charts) {
      for (const a of chart as any[]) accounts.set(`${a.code} ${a.slug}`, a);
    }
    const codes = [...accounts.values()].map((a) => a.code);
    const slugs = [...accounts.values()].map((a) => a.slug);

    expect(codes.filter((c, i) => codes.indexOf(c) !== i)).toEqual([]);
    expect(slugs.filter((s, i) => slugs.indexOf(s) !== i)).toEqual([]);
  });

  it("gives an organisation with no business type today's chart", () => {
    const chart = names(chartFor(null));

    expect(chart).toEqual(
      expect.arrayContaining(["Owner's Equity", 'Drawings']),
    );
    expect(chart).not.toContain('Capital Introduced');
    COMPANY_ACCOUNTS.forEach((name) => expect(chart).not.toContain(name));
  });

  it("builds every type's chart on today's other accounts", () => {
    const today = AccountsData.map((a: any) => a.slug).filter(
      (slug) => !['owner-equity', 'drawings'].includes(slug),
    );
    for (const [, chart] of charts) {
      expect(chart.map((a: any) => a.slug)).toEqual(
        expect.arrayContaining(today),
      );
    }
  });

  it('keeps drawings in equity only, described as money the owner takes out', () => {
    const drawings = AccountsData.filter((a: any) => /drawings/i.test(a.name));
    expect(drawings.map((a: any) => [a.name, typeOf(a)])).toEqual([
      ['Drawings', 'equity'],
    ]);
    expect(drawings[0].description).toBe(
      'Money and goods the owner takes out of the business for personal use.',
    );
  });

  it('seeds the loan account under its own slug', () => {
    const loan = AccountsData.find((a: any) => a.name === 'Loan');
    expect(loan.slug).toBe('loan');
    expect(typeOf(loan)).toBe('other-current-liability');
  });

  describe.each([['sole_trader' as const], ['partnership' as const]])(
    'for a %s',
    (type) => {
      const chart = chartFor(type) as any[];
      const byCode = (code: string) => chart.find((a) => a.code === code);

      it('gives every income and expense account a tax category that fits its type', () => {
        const misfits = chart
          .filter((a) => taxCategoryKindForAccountType(typeOf(a)) !== null)
          .filter(
            (a) =>
              !a.tax_category ||
              !taxCategoryFitsAccountType(a.tax_category, typeOf(a)),
          )
          .map((a) => [a.code, a.name, a.tax_category]);

        expect(misfits).toEqual([]);
      });

      it('gives balance sheet accounts no tax category', () => {
        const categorised = chart
          .filter((a) => taxCategoryKindForAccountType(typeOf(a)) === null)
          .filter((a) => a.tax_category);

        expect(categorised).toEqual([]);
      });

      it('adds an expense account for every SA103F box the chart lacked', () => {
        expect(
          [
            '40012',
            '40013',
            '40014',
            '40015',
            '40016',
            '40017',
            '40018',
            '40019',
          ].map((code) => [
            code,
            typeOf(byCode(code)),
            byCode(code).tax_category,
          ]),
        ).toEqual([
          ['40012', 'expense', 'staff_costs'],
          ['40013', 'expense', 'travel'],
          ['40014', 'expense', 'repairs'],
          ['40015', 'expense', 'advertising'],
          ['40016', 'expense', 'interest'],
          ['40017', 'expense', 'bad_debts'],
          ['40018', 'expense', 'professional_fees'],
          ['40019', 'expense', 'use_of_home'],
        ]);
      });

      it('puts sales in turnover, rent in premises costs and depreciation in its own box', () => {
        expect(
          ['50001', '50002', '40004', '40003', '40006', '40007', '40011'].map(
            (code) => byCode(code).tax_category,
          ),
        ).toEqual([
          'turnover',
          'turnover',
          'premises_costs',
          'office_costs',
          'financial_charges',
          'depreciation',
          'other_expenses',
        ]);
      });

      it('makes Depreciation disallowable and every other account allowable', () => {
        expect(chart.filter((a) => a.disallowable).map((a) => a.code)).toEqual([
          '40007',
        ]);
      });
    },
  );

  it.each([['limited_company' as const], ['llp' as const], [null]])(
    'gives a %s no tax categories and none of the self-employment accounts',
    (type) => {
      const chart = chartFor(type) as any[];

      expect(chart.filter((a) => a.tax_category)).toEqual([]);
      expect(chart.filter((a) => a.disallowable)).toEqual([]);
      expect(chart.map((a) => a.code)).not.toContain('40012');
      expect(chart.map((a) => a.code)).not.toContain('40019');
    },
  );
});
