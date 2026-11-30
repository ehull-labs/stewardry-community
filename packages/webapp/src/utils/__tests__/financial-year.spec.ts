import { describe, expect, it } from 'vitest';
import cases from '../../../../../shared/fixtures/financial-year-cases.json';
import {
  daysInFinancialYearStartMonth,
  defaultFinancialYearStart,
  financialYearPeriods,
  financialYearStartDate,
  financialYearToDate,
  financialYearStartMonth,
  financialYearStartToApply,
} from '../financial-year';

describe('financialYearPeriods', () => {
  it('runs a 6 April year to 5 April the next year', () => {
    expect(
      financialYearPeriods({ startMonth: 4, startDay: 6 }, '2026-11-19'),
    ).toEqual({
      thisFinancialYear: { fromDate: '2026-04-06', toDate: '2027-04-05' },
      lastFinancialYear: { fromDate: '2025-04-06', toDate: '2026-04-05' },
    });
  });

  it('starts this financial year on its start day', () => {
    expect(
      financialYearPeriods({ startMonth: 4, startDay: 6 }, '2026-04-06')
        .thisFinancialYear,
    ).toEqual({ fromDate: '2026-04-06', toDate: '2027-04-05' });
  });

  it('is still in last year’s financial year the day before the start day', () => {
    expect(
      financialYearPeriods({ startMonth: 4, startDay: 6 }, '2026-04-05'),
    ).toEqual({
      thisFinancialYear: { fromDate: '2025-04-06', toDate: '2026-04-05' },
      lastFinancialYear: { fromDate: '2024-04-06', toDate: '2025-04-05' },
    });
  });

  it('runs a 1 April year to 31 March', () => {
    expect(
      financialYearPeriods({ startMonth: 4, startDay: 1 }, '2026-11-19'),
    ).toEqual({
      thisFinancialYear: { fromDate: '2026-04-01', toDate: '2027-03-31' },
      lastFinancialYear: { fromDate: '2025-04-01', toDate: '2026-03-31' },
    });
  });

  it('runs a mid-month start that crosses the calendar year', () => {
    expect(
      financialYearPeriods({ startMonth: 10, startDay: 15 }, '2026-03-02'),
    ).toEqual({
      thisFinancialYear: { fromDate: '2025-10-15', toDate: '2026-10-14' },
      lastFinancialYear: { fromDate: '2024-10-15', toDate: '2025-10-14' },
    });
  });

  it('runs a 1 January year as the calendar year', () => {
    expect(
      financialYearPeriods({ startMonth: 1, startDay: 1 }, '2026-11-19'),
    ).toEqual({
      thisFinancialYear: { fromDate: '2026-01-01', toDate: '2026-12-31' },
      lastFinancialYear: { fromDate: '2025-01-01', toDate: '2025-12-31' },
    });
  });

  it('ends a 1 March year on 29 February in a leap year', () => {
    expect(
      financialYearPeriods({ startMonth: 3, startDay: 1 }, '2027-06-01')
        .thisFinancialYear,
    ).toEqual({ fromDate: '2027-03-01', toDate: '2028-02-29' });
  });
});

describe('financialYearStartMonth', () => {
  it('turns the stored month name into its number', () => {
    expect(financialYearStartMonth('january')).toBe(1);
    expect(financialYearStartMonth('april')).toBe(4);
    expect(financialYearStartMonth('December')).toBe(12);
  });

  it('falls back to January for a month it does not know', () => {
    expect(financialYearStartMonth('')).toBe(1);
    expect(financialYearStartMonth(undefined)).toBe(1);
  });
});

describe('daysInFinancialYearStartMonth', () => {
  it('offers the days every year of the month has', () => {
    expect(daysInFinancialYearStartMonth('april')).toBe(30);
    expect(daysInFinancialYearStartMonth('january')).toBe(31);
    expect(daysInFinancialYearStartMonth('february')).toBe(28);
  });
});

describe('defaultFinancialYearStart', () => {
  it('starts a sole trader or partnership on 6 April', () => {
    expect(defaultFinancialYearStart('sole_trader')).toEqual({
      fiscalYear: 'april',
      fiscalYearStartDay: 6,
    });
    expect(defaultFinancialYearStart('partnership')).toEqual({
      fiscalYear: 'april',
      fiscalYearStartDay: 6,
    });
  });

  it('starts a verified company the day after its accounting reference date', () => {
    expect(
      defaultFinancialYearStart('limited_company', {
        accountingReferenceDay: 31,
        accountingReferenceMonth: 3,
      }),
    ).toEqual({ fiscalYear: 'april', fiscalYearStartDay: 1 });
    expect(
      defaultFinancialYearStart('llp', {
        accountingReferenceDay: 31,
        accountingReferenceMonth: 12,
      }),
    ).toEqual({ fiscalYear: 'january', fiscalYearStartDay: 1 });
    expect(
      defaultFinancialYearStart('limited_company', {
        accountingReferenceDay: 5,
        accountingReferenceMonth: 4,
      }),
    ).toEqual({ fiscalYear: 'april', fiscalYearStartDay: 6 });
  });

  it('leaves an unverified company, or no business type, to choose', () => {
    expect(defaultFinancialYearStart('limited_company')).toBeNull();
    expect(defaultFinancialYearStart('')).toBeNull();
  });
});

describe('financialYearStartToApply', () => {
  const sixthOfApril = { fiscalYear: 'april', fiscalYearStartDay: 6 };
  const firstOfJuly = { fiscalYear: 'july', fiscalYearStartDay: 1 };
  const unchosen = { fiscalYear: '', fiscalYearStartDay: 1 };

  it('fills an unchosen start with the default', () => {
    expect(financialYearStartToApply(unchosen, null, sixthOfApril)).toEqual(
      sixthOfApril,
    );
  });

  it('follows the default while nobody has changed it', () => {
    expect(
      financialYearStartToApply(sixthOfApril, sixthOfApril, firstOfJuly),
    ).toEqual(firstOfJuly);
  });

  it('clears a default that no longer applies, so the month is chosen', () => {
    expect(financialYearStartToApply(sixthOfApril, sixthOfApril, null)).toEqual(
      unchosen,
    );
  });

  it('keeps a start someone chose', () => {
    const chosen = { fiscalYear: 'october', fiscalYearStartDay: 1 };

    expect(
      financialYearStartToApply(chosen, sixthOfApril, firstOfJuly),
    ).toBeNull();
    expect(financialYearStartToApply(chosen, null, sixthOfApril)).toBeNull();
  });

  it('does nothing when the start already is the default', () => {
    expect(
      financialYearStartToApply(sixthOfApril, null, sixthOfApril),
    ).toBeNull();
  });
});

describe('financialYearToDate', () => {
  it('runs from the start of this financial year to the given day', () => {
    expect(
      financialYearToDate({ startMonth: 4, startDay: 6 }, '2026-11-19'),
    ).toEqual({ fromDate: '2026-04-06', toDate: '2026-11-19' });
  });

  it('runs from 1 January for a year starting then', () => {
    expect(
      financialYearToDate({ startMonth: 1, startDay: 1 }, '2026-11-19'),
    ).toEqual({ fromDate: '2026-01-01', toDate: '2026-11-19' });
  });

  it('runs from last April on 5 April', () => {
    expect(
      financialYearToDate({ startMonth: 4, startDay: 6 }, '2026-04-05'),
    ).toEqual({ fromDate: '2025-04-06', toDate: '2026-04-05' });
  });
});

describe('financialYearStartDate', () => {
  it('reads the stored month name and day', () => {
    expect(
      financialYearStartDate({ fiscalYear: 'april', fiscalYearStartDay: 6 }),
    ).toEqual({ startMonth: 4, startDay: 6 });
  });

  it('starts on the 1st of January when nothing is stored, as the server does', () => {
    expect(financialYearStartDate(undefined)).toEqual({
      startMonth: 1,
      startDay: 1,
    });
    expect(financialYearStartDate({ fiscalYear: 'july' })).toEqual({
      startMonth: 7,
      startDay: 1,
    });
  });
});

/*
 * The cases the server's twin
 * (packages/server/src/modules/Organization/FinancialYearStart.ts) runs too,
 * from one fixture, so the two cannot drift apart silently.
 */
describe('the financial year cases shared with the server', () => {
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
      expect(financialYearPeriods(financialYearStartDate(start), asOf)).toEqual(
        expected,
      );
    },
  );
});
