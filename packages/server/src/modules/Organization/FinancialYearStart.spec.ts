import { readFileSync } from 'fs';
import { join } from 'path';
import {
  defaultFinancialYearStart,
  financialYearPeriods,
  financialYearToDate,
  financialYearStartAfterAccountingReferenceDate,
  isFinancialYearStart,
} from './FinancialYearStart';

describe('isFinancialYearStart', () => {
  it.each([
    ['april', 6],
    ['april', 30],
    ['january', 31],
    ['february', 28],
    ['december', 1],
  ])('accepts %s %i', (month, day) => {
    expect(isFinancialYearStart(month, day)).toBe(true);
  });

  it.each([
    ['april', 31],
    ['june', 31],
    ['february', 29],
    ['january', 0],
    ['january', 32],
    ['january', 1.5],
    ['smarch', 1],
  ])('rejects %s %s', (month, day) => {
    expect(isFinancialYearStart(month, day)).toBe(false);
  });
});

describe('financialYearStartAfterAccountingReferenceDate', () => {
  it('starts the day after a 31 March year end, on 1 April', () => {
    expect(financialYearStartAfterAccountingReferenceDate(31, 3)).toEqual({
      fiscalYear: 'april',
      fiscalYearStartDay: 1,
    });
  });

  it('starts the day after a mid-month year end', () => {
    expect(financialYearStartAfterAccountingReferenceDate(5, 4)).toEqual({
      fiscalYear: 'april',
      fiscalYearStartDay: 6,
    });
  });

  it('starts on 1 January after a 31 December year end', () => {
    expect(financialYearStartAfterAccountingReferenceDate(31, 12)).toEqual({
      fiscalYear: 'january',
      fiscalYearStartDay: 1,
    });
  });

  it('starts on 1 March after a February year end, leap or not', () => {
    expect(financialYearStartAfterAccountingReferenceDate(28, 2)).toEqual({
      fiscalYear: 'march',
      fiscalYearStartDay: 1,
    });
    expect(financialYearStartAfterAccountingReferenceDate(29, 2)).toEqual({
      fiscalYear: 'march',
      fiscalYearStartDay: 1,
    });
  });

  it('has no start for a date that does not exist', () => {
    expect(financialYearStartAfterAccountingReferenceDate(31, 13)).toBeNull();
    expect(financialYearStartAfterAccountingReferenceDate(0, 3)).toBeNull();
    expect(financialYearStartAfterAccountingReferenceDate(31, 4)).toBeNull();
  });
});

describe('defaultFinancialYearStart', () => {
  it('starts a sole trader or partnership on 6 April, like the tax year', () => {
    const sixthOfApril = { fiscalYear: 'april', fiscalYearStartDay: 6 };

    expect(defaultFinancialYearStart('sole_trader')).toEqual(sixthOfApril);
    expect(defaultFinancialYearStart('partnership')).toEqual(sixthOfApril);
  });

  it('starts a verified company or LLP the day after its Companies House year end', () => {
    const profile = { accountingReferenceDay: 30, accountingReferenceMonth: 6 };
    const firstOfJuly = { fiscalYear: 'july', fiscalYearStartDay: 1 };

    expect(defaultFinancialYearStart('limited_company', profile)).toEqual(
      firstOfJuly,
    );
    expect(defaultFinancialYearStart('llp', profile)).toEqual(firstOfJuly);
  });

  it('has no default for a company that has not verified', () => {
    expect(defaultFinancialYearStart('limited_company')).toBeNull();
    expect(
      defaultFinancialYearStart('llp', {
        accountingReferenceDay: null,
        accountingReferenceMonth: null,
      }),
    ).toBeNull();
  });

  it('has no default without a business type', () => {
    expect(defaultFinancialYearStart(null)).toBeNull();
    expect(defaultFinancialYearStart(undefined)).toBeNull();
  });

  it('ignores a Companies House profile for a sole trader', () => {
    expect(
      defaultFinancialYearStart('sole_trader', {
        accountingReferenceDay: 31,
        accountingReferenceMonth: 12,
      }),
    ).toEqual({ fiscalYear: 'april', fiscalYearStartDay: 6 });
  });
});

describe('financialYearPeriods', () => {
  const sixthOfApril = { fiscalYear: 'april', fiscalYearStartDay: 6 };

  it('runs a 6 April year to 5 April the next year', () => {
    expect(financialYearPeriods(sixthOfApril, '2026-11-19')).toEqual({
      thisFinancialYear: { fromDate: '2026-04-06', toDate: '2027-04-05' },
      lastFinancialYear: { fromDate: '2025-04-06', toDate: '2026-04-05' },
    });
  });

  it('is still in the year begun last April on 5 April', () => {
    expect(
      financialYearPeriods(sixthOfApril, '2026-04-05').thisFinancialYear,
    ).toEqual({ fromDate: '2025-04-06', toDate: '2026-04-05' });
  });

  it('gives the calendar year for a year starting 1 January', () => {
    expect(
      financialYearPeriods(
        { fiscalYear: 'january', fiscalYearStartDay: 1 },
        '2026-11-19',
      ).thisFinancialYear,
    ).toEqual({ fromDate: '2026-01-01', toDate: '2026-12-31' });
  });
});

describe('financialYearToDate', () => {
  it('runs from the start of this financial year to the given day', () => {
    expect(
      financialYearToDate(
        { fiscalYear: 'april', fiscalYearStartDay: 6 },
        '2026-11-19',
      ),
    ).toEqual({ fromDate: '2026-04-06', toDate: '2026-11-19' });
  });

  it('starts on 1 January when the organisation has no start stored', () => {
    expect(financialYearToDate(null, '2026-11-19')).toEqual({
      fromDate: '2026-01-01',
      toDate: '2026-11-19',
    });
  });
});

/*
 * The cases the webapp's twin (packages/webapp/src/utils/financial-year.ts)
 * runs too, from one fixture, so the two cannot drift apart silently.
 */
describe('the financial year cases shared with the webapp', () => {
  const cases = JSON.parse(
    readFileSync(
      join(
        __dirname,
        '../../../../../shared/fixtures/financial-year-cases.json',
      ),
      'utf8',
    ),
  );

  it.each(cases.defaultFinancialYearStart)(
    'defaults a $businessType with $companyProfile to $expected',
    ({ businessType, companyProfile, expected }) => {
      expect(defaultFinancialYearStart(businessType, companyProfile)).toEqual(
        expected,
      );
    },
  );

  it.each(cases.financialYearPeriods)(
    'gives the years of a $start.fiscalYear $start.fiscalYearStartDay start on $asOf',
    ({ start, asOf, expected }) => {
      expect(financialYearPeriods(start, asOf)).toEqual(expected);
    },
  );
});
