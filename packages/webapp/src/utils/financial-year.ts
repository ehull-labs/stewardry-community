import { usesSelfAssessment } from '@/components/Organization/businessType';

/*
 * The financial year (GLOSSARY.md, "Financial year"): the business's own
 * twelve-month accounting period, which can start on any day. It is stored as
 * a start month (`fiscal_year`, a lowercase month name) and a start day
 * (`fiscal_year_start_day`). Not the tax year, which is always HMRC's 6 April
 * to 5 April.
 *
 * The server's twin is packages/server/src/modules/Organization/
 * FinancialYearStart.ts. Both are checked against the same expected cases,
 * shared/fixtures/financial-year-cases.json: change the two together, and add
 * the case to the fixture.
 */

export const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

/** Days of each month in a common year: no year starts on 29 February. */
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export interface FinancialYearStartDate {
  /** 1 = January. */
  startMonth: number;
  /** Day of the start month, 1 to 31. */
  startDay: number;
}

/** A date range as `YYYY-MM-DD` strings, both ends included. */
export interface DateRange {
  fromDate: string;
  toDate: string;
}

export interface FinancialYearPeriods {
  thisFinancialYear: DateRange;
  lastFinancialYear: DateRange;
}

/** The form fields: the stored month name and day. */
export interface FinancialYearStart {
  fiscalYear: string;
  fiscalYearStartDay: number;
}

type Maybe<T> = T | null | undefined;

const pad = (value: number) => String(value).padStart(2, '0');

const isoDate = (date: Date) =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
    date.getUTCDate(),
  )}`;

const lastDayOfMonth = (year: number, monthIndex: number) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

/** The financial year start date in the given calendar year. */
const startInYear = (
  { startMonth, startDay }: FinancialYearStartDate,
  year: number,
) => {
  const monthIndex = startMonth - 1;
  const day = Math.min(startDay, lastDayOfMonth(year, monthIndex));
  return new Date(Date.UTC(year, monthIndex, day));
};

const yearStartingIn = (
  start: FinancialYearStartDate,
  year: number,
): DateRange => {
  const next = startInYear(start, year + 1);
  next.setUTCDate(next.getUTCDate() - 1);

  return { fromDate: isoDate(startInYear(start, year)), toDate: isoDate(next) };
};

/**
 * This and last financial year for a business whose year starts on the given
 * month and day. "This" is the one containing `asOf`: on the day before the
 * start day, a business is still in the year that began the year before.
 * @param {FinancialYearStartDate} start
 * @param {string} asOf - `YYYY-MM-DD`, usually today.
 * @returns {FinancialYearPeriods}
 */
export function financialYearPeriods(
  start: FinancialYearStartDate,
  asOf: string,
): FinancialYearPeriods {
  const [year, month, day] = asOf.slice(0, 10).split('-').map(Number);
  const today = new Date(Date.UTC(year, month - 1, day));
  const startYear = today < startInYear(start, year) ? year - 1 : year;

  return {
    thisFinancialYear: yearStartingIn(start, startYear),
    lastFinancialYear: yearStartingIn(start, startYear - 1),
  };
}

/**
 * The number of the stored start month, 1 = January; January when unknown,
 * as the server does.
 * @param {string} fiscalYear - Lowercase month name.
 * @returns {number}
 */
export function financialYearStartMonth(fiscalYear: Maybe<string>): number {
  const index = MONTHS.indexOf(
    `${fiscalYear ?? ''}`.toLowerCase() as (typeof MONTHS)[number],
  );
  return index === -1 ? 1 : index + 1;
}

/**
 * The last day a financial year can start on in the month, as the server
 * checks it: February stops at the 28th.
 * @param {string} fiscalYear - Lowercase month name.
 * @returns {number}
 */
export function daysInFinancialYearStartMonth(
  fiscalYear: Maybe<string>,
): number {
  return DAYS_IN_MONTH[financialYearStartMonth(fiscalYear) - 1];
}

/**
 * This financial year so far: from its start to `asOf`. What every report
 * opens on, and what the dashboard's year shows.
 * @param {FinancialYearStartDate} start
 * @param {string} asOf - `YYYY-MM-DD`, usually today.
 * @returns {DateRange}
 */
export function financialYearToDate(
  start: FinancialYearStartDate,
  asOf: string,
): DateRange {
  const { thisFinancialYear } = financialYearPeriods(start, asOf);
  return { fromDate: thisFinancialYear.fromDate, toDate: asOf.slice(0, 10) };
}

/**
 * The financial year start of an organisation from its stored month name and
 * day: the 1st of January when unknown, as the server does.
 * @param {object} metadata - The organisation's `fiscalYear` and start day.
 * @returns {FinancialYearStartDate}
 */
export function financialYearStartDate(
  metadata: Maybe<{
    fiscalYear?: Maybe<string>;
    fiscalYearStartDay?: Maybe<number>;
  }>,
): FinancialYearStartDate {
  return {
    startMonth: financialYearStartMonth(metadata?.fiscalYear),
    startDay: Number(metadata?.fiscalYearStartDay) || 1,
  };
}

interface AccountingReferenceDate {
  accountingReferenceDay?: Maybe<number>;
  accountingReferenceMonth?: Maybe<number>;
}

/**
 * The start setup offers before anyone chooses: 6 April for a sole trader or
 * partnership; for a limited company or LLP verified with Companies House,
 * the day after its accounting reference date (the year end). Null leaves the
 * month to be chosen, as it does for a reference date that does not exist,
 * exactly as the server's `defaultFinancialYearStart`.
 * @param {string} businessType
 * @param {AccountingReferenceDate} companyProfile - The verified profile, if any.
 * @returns {FinancialYearStart | null}
 */
export function defaultFinancialYearStart(
  businessType: Maybe<string>,
  companyProfile?: Maybe<AccountingReferenceDate>,
): FinancialYearStart | null {
  if (usesSelfAssessment(businessType)) {
    return { fiscalYear: 'april', fiscalYearStartDay: 6 };
  }
  if (businessType !== 'limited_company' && businessType !== 'llp') {
    return null;
  }
  const day = companyProfile?.accountingReferenceDay;
  const month = companyProfile?.accountingReferenceMonth;
  if (!day || !month || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  const index = month - 1;
  // A reference date that does not exist has no default: February ends on
  // the 29th at most, every other month on its own last day.
  const lastDay = index === 1 ? 29 : DAYS_IN_MONTH[index];
  if (!Number.isInteger(day) || day < 1 || day > lastDay) return null;

  return day >= DAYS_IN_MONTH[index]
    ? { fiscalYear: MONTHS[(index + 1) % 12], fiscalYearStartDay: 1 }
    : { fiscalYear: MONTHS[index], fiscalYearStartDay: day + 1 };
}

const sameStart = (
  a: Maybe<FinancialYearStart>,
  b: Maybe<FinancialYearStart>,
) =>
  !!a &&
  !!b &&
  a.fiscalYear === b.fiscalYear &&
  Number(a.fiscalYearStartDay) === Number(b.fiscalYearStartDay);

/**
 * What setup should change the financial year start to when the default for
 * the business changes (a business type chosen, a company verified), or null
 * to leave it. A default only replaces a start nobody has chosen: an empty
 * month, or the default it put there itself. A default that no longer applies
 * empties the month again, so it is chosen.
 * @param {FinancialYearStart} current - The form's start now.
 * @param {FinancialYearStart | null} lastApplied - The default last put there.
 * @param {FinancialYearStart | null} nextDefault - The default now.
 * @returns {FinancialYearStart | null}
 */
export function financialYearStartToApply(
  current: FinancialYearStart,
  lastApplied: Maybe<FinancialYearStart>,
  nextDefault: Maybe<FinancialYearStart>,
): FinancialYearStart | null {
  const unchosen = !current.fiscalYear || sameStart(current, lastApplied);
  if (!unchosen) return null;

  const next = nextDefault ?? { fiscalYear: '', fiscalYearStartDay: 1 };
  return sameStart(current, next) ? null : next;
}
