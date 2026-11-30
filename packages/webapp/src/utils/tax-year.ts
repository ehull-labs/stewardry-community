/*
 * The tax year (GLOSSARY.md, "Tax year"): HMRC's year, always 6 April to
 * 5 April. Not the financial year, which is the business's own
 * (./financial-year.ts).
 *
 * Worked out on the calendar date alone: no time of day, no time zone. A date
 * written with a time or an offset (`2026-04-05 23:59:59`,
 * `2026-04-05T23:30:00Z`) is read as the calendar date it starts with, so a
 * date on 5 or 6 April lands in the same tax year whatever time zone the
 * browser is in.
 *
 * The server's twin is packages/server/src/utils/tax-year.ts. Both are checked
 * against the same expected cases, shared/fixtures/tax-year-cases.json: change
 * the two together, and add the case to the fixture.
 */

/** A tax year as `YYYY-MM-DD` strings, both ends included. */
export interface TaxYear {
  start: string;
  end: string;
}

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * The tax year the calendar date falls in.
 * @param {string} date - `YYYY-MM-DD`, optionally followed by a time.
 * @returns {TaxYear}
 */
export function taxYearOf(date: string): TaxYear {
  const match = CALENDAR_DATE.exec(String(date));
  if (!match) {
    throw new RangeError(`Not a calendar date: ${date}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const startYear = month > 4 || (month === 4 && day >= 6) ? year : year - 1;

  return { start: `${startYear}-04-06`, end: `${startYear + 1}-04-05` };
}
