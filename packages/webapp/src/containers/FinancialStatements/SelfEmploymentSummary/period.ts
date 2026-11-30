import { taxYearOf } from '@/utils/tax-year';

/*
 * The self-employment summary covers any period within one tax year: the
 * server refuses one whose ends fall in different tax years. The date range
 * picker keeps the end inside the start's tax year with these.
 */

export interface SummaryPeriod {
  /** `YYYY-MM-DD` */
  fromDate: string;
  /** `YYYY-MM-DD` */
  toDate: string;
}

const calendarDate = (date: string) => String(date).slice(0, 10);

/**
 * The latest end a period starting on this date can have: the last day of
 * its tax year.
 * @param {string} fromDate - `YYYY-MM-DD`, optionally followed by a time.
 * @returns {string} `YYYY-MM-DD`
 */
export function lastDayForStart(fromDate: string): string {
  return taxYearOf(fromDate).end;
}

/**
 * The period with its end kept inside the start's tax year: an end in a later
 * tax year comes back to the last day of the start's, and an end before the
 * start moves up to the start.
 * @param {string} fromDate - `YYYY-MM-DD`, optionally followed by a time.
 * @param {string} toDate - `YYYY-MM-DD`, optionally followed by a time.
 * @returns {SummaryPeriod}
 */
export function clampPeriodToTaxYear(
  fromDate: string,
  toDate: string,
): SummaryPeriod {
  const from = calendarDate(fromDate);
  const to = calendarDate(toDate);
  const last = lastDayForStart(from);

  if (to < from) return { fromDate: from, toDate: from };
  if (to > last) return { fromDate: from, toDate: last };
  return { fromDate: from, toDate: to };
}
