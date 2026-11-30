import { MONTHS } from './Organization/constants';
import { BusinessType, usesSelfAssessment } from './BusinessType';

/*
 * When a financial year starts (GLOSSARY.md, "Financial year"): a month,
 * stored as its lowercase name in `fiscal_year`, and a day of that month in
 * `fiscal_year_start_day`. Every organisation that existed before the day was
 * stored starts on the 1st.
 *
 * The webapp's twin is packages/webapp/src/utils/financial-year.ts. Both are
 * checked against the same expected cases, shared/fixtures/
 * financial-year-cases.json: change the two together, and add the case to the
 * fixture.
 */
export interface FinancialYearStart {
  fiscalYear: string;
  fiscalYearStartDay: number;
}

/** The first day of every financial year until a business says otherwise. */
export const DEFAULT_FINANCIAL_YEAR_START_DAY = 1;

/*
 * Days in each month of a common year. A financial year cannot start on
 * 29 February, because most years have none.
 */
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** A sole trader's or partnership's year lines up with the tax year. */
const TAX_YEAR_START: FinancialYearStart = {
  fiscalYear: 'april',
  fiscalYearStartDay: 6,
};

/**
 * Whether the month and day make a financial year start: a known month and
 * a whole day that the month has in every year.
 * @param {string} month - Lowercase month name, as `fiscal_year` stores it.
 * @param {number} day
 * @returns {boolean}
 */
export const isFinancialYearStart = (month: string, day: number): boolean => {
  const index = MONTHS.indexOf(`${month}`.toLowerCase());
  return (
    index !== -1 &&
    Number.isInteger(day) &&
    day >= 1 &&
    day <= DAYS_IN_MONTH[index]
  );
};

/**
 * The financial year start that follows a Companies House accounting
 * reference date, which is the year END: a 31 March reference date starts the
 * year on 1 April. A February year end, 28th or 29th, starts on 1 March.
 * @param {number} day - Accounting reference day.
 * @param {number} month - Accounting reference month, 1 to 12.
 * @returns {FinancialYearStart | null} Null for a date that does not exist.
 */
export const financialYearStartAfterAccountingReferenceDate = (
  day: number,
  month: number,
): FinancialYearStart | null => {
  const index = month - 1;
  if (!Number.isInteger(index) || index < 0 || index > 11) return null;

  const lastDay = index === 1 ? 29 : DAYS_IN_MONTH[index];
  if (!Number.isInteger(day) || day < 1 || day > lastDay) return null;

  return day >= DAYS_IN_MONTH[index]
    ? { fiscalYear: MONTHS[(index + 1) % 12], fiscalYearStartDay: 1 }
    : { fiscalYear: MONTHS[index], fiscalYearStartDay: day + 1 };
};

interface AccountingReferenceDate {
  accountingReferenceDay?: number | null;
  accountingReferenceMonth?: number | null;
}

/**
 * The financial year a new organisation starts with when it does not choose
 * one: 6 April for a sole trader or partnership; for a limited company or LLP
 * verified with Companies House, the day after its accounting reference date.
 * Anyone else chooses the month.
 * @param {BusinessType | null | undefined} businessType
 * @param {AccountingReferenceDate} companyProfile - The verified profile, if any.
 * @returns {FinancialYearStart | null}
 */
export const defaultFinancialYearStart = (
  businessType: BusinessType | null | undefined,
  companyProfile?: AccountingReferenceDate | null,
): FinancialYearStart | null => {
  if (usesSelfAssessment(businessType)) {
    return { ...TAX_YEAR_START };
  }
  if (businessType === 'limited_company' || businessType === 'llp') {
    const day = companyProfile?.accountingReferenceDay;
    const month = companyProfile?.accountingReferenceMonth;

    return day && month
      ? financialYearStartAfterAccountingReferenceDate(day, month)
      : null;
  }
  return null;
};

/**
 * The financial year start a new organisation is built with: the month and
 * day it chose (the 1st when it chose only the month), or, when it chose
 * neither, the default for its business type.
 * @param {object} chosen - The build's fiscalYear, start day and business type.
 * @param {AccountingReferenceDate} companyProfile - The verified profile, if any.
 * @returns {FinancialYearStart | null} Null when there is nothing to fall back on.
 */
export const financialYearStartForBuild = (
  chosen: {
    fiscalYear?: string | null;
    fiscalYearStartDay?: number | null;
    businessType?: BusinessType | null;
  },
  companyProfile?: AccountingReferenceDate | null,
): FinancialYearStart | null => {
  if (chosen.fiscalYear) {
    return {
      fiscalYear: chosen.fiscalYear,
      fiscalYearStartDay:
        chosen.fiscalYearStartDay ?? DEFAULT_FINANCIAL_YEAR_START_DAY,
    };
  }
  if (chosen.fiscalYearStartDay) return null;

  return defaultFinancialYearStart(chosen.businessType, companyProfile);
};

/** A date range as `YYYY-MM-DD` strings, both ends included. */
export interface DateRange {
  fromDate: string;
  toDate: string;
}

export interface FinancialYearPeriods {
  thisFinancialYear: DateRange;
  lastFinancialYear: DateRange;
}

const pad = (value: number) => String(value).padStart(2, '0');

const isoDate = (date: Date) =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
    date.getUTCDate(),
  )}`;

const lastDayOfMonth = (year: number, monthIndex: number) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

/** The financial year start date in the given calendar year. */
const startInYear = (start: FinancialYearStart, year: number) => {
  const monthIndex = Math.max(
    MONTHS.indexOf(`${start.fiscalYear}`.toLowerCase()),
    0,
  );
  const day = Math.min(
    start.fiscalYearStartDay || DEFAULT_FINANCIAL_YEAR_START_DAY,
    lastDayOfMonth(year, monthIndex),
  );
  return new Date(Date.UTC(year, monthIndex, day));
};

const yearStartingIn = (start: FinancialYearStart, year: number): DateRange => {
  const next = startInYear(start, year + 1);
  next.setUTCDate(next.getUTCDate() - 1);

  return { fromDate: isoDate(startInYear(start, year)), toDate: isoDate(next) };
};

/**
 * This and last financial year for an organisation whose year starts on the
 * given month and day. "This" is the one containing `asOf`: on the day before
 * the start day, it is still the year that began the year before. The
 * webapp's `financialYearPeriods` (packages/webapp/src/utils/financial-year.ts)
 * is the same calculation for the browser; the shared fixture keeps the two
 * in step.
 * @param {FinancialYearStart} start - An unknown month counts as January.
 * @param {string} asOf - `YYYY-MM-DD`, usually today.
 * @returns {FinancialYearPeriods}
 */
export const financialYearPeriods = (
  start: FinancialYearStart,
  asOf: string,
): FinancialYearPeriods => {
  const [year, month, day] = asOf.slice(0, 10).split('-').map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const startYear = today < startInYear(start, year) ? year - 1 : year;

  return {
    thisFinancialYear: yearStartingIn(start, startYear),
    lastFinancialYear: yearStartingIn(start, startYear - 1),
  };
};

/**
 * This financial year so far: from its start to `asOf`. The period every
 * report covers when it is not asked for one.
 * @param {FinancialYearStart} start - The organisation's; null starts on 1 January.
 * @param {string} asOf - `YYYY-MM-DD`, usually today.
 * @returns {DateRange}
 */
export const financialYearToDate = (
  start: Partial<FinancialYearStart> | null | undefined,
  asOf: string,
): DateRange => {
  const { thisFinancialYear } = financialYearPeriods(
    {
      fiscalYear: start?.fiscalYear || MONTHS[0],
      fiscalYearStartDay:
        start?.fiscalYearStartDay || DEFAULT_FINANCIAL_YEAR_START_DAY,
    },
    asOf,
  );
  return { fromDate: thisFinancialYear.fromDate, toDate: asOf.slice(0, 10) };
};
