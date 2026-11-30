import { ServiceError } from '@/modules/Items/ServiceError';
import { DateRange } from '@/modules/Organization/FinancialYearStart';
import { taxYearOf } from '@/utils/tax-year';
import { ERRORS } from './constants';

/**
 * The period a self-employment summary covers: any period within one tax
 * year. With neither end given it is this tax year so far. A missing start is
 * the start of the end's tax year; a missing end is today, or the last day of
 * the start's tax year when that comes first.
 *
 * Throws when the two ends fall in different tax years or the start is after
 * the end: HMRC would not recognise such a period.
 * @param {{ fromDate?: string; toDate?: string }} query - `YYYY-MM-DD`, optionally followed by a time.
 * @param {string} today - `YYYY-MM-DD`
 * @returns {DateRange}
 */
export const selfEmploymentSummaryPeriod = (
  query: { fromDate?: string | null; toDate?: string | null },
  today: string,
): DateRange => {
  const given = (date?: string | null) => (date ? date.slice(0, 10) : null);
  let fromDate = given(query.fromDate);
  let toDate = given(query.toDate);

  if (!fromDate) {
    fromDate = taxYearOf(toDate ?? today).start;
  }
  if (!toDate) {
    const end = taxYearOf(fromDate).end;
    toDate = today < end ? today : end;
    // A start in the future has no "so far": the period is that one day.
    if (toDate < fromDate) toDate = fromDate;
  }
  if (fromDate > toDate) {
    throw new ServiceError(ERRORS.PERIOD_START_AFTER_END);
  }
  if (taxYearOf(fromDate).start !== taxYearOf(toDate).start) {
    throw new ServiceError(ERRORS.PERIOD_CROSSES_TAX_YEARS);
  }
  return { fromDate, toDate };
};

/**
 * The part of a tax year whose turnover decides the suggested layout: the
 * tax year the date is in, from its 6 April to its 5 April or today,
 * whichever is earlier. Null when that tax year has not started yet.
 * @param {string} date - `YYYY-MM-DD`, a day of the period.
 * @param {string} today - `YYYY-MM-DD`
 * @returns {DateRange | null}
 */
export const layoutTurnoverPeriod = (
  date: string,
  today: string,
): DateRange | null => {
  const { start, end } = taxYearOf(date);
  const toDate = today < end ? today : end;

  return toDate < start ? null : { fromDate: start, toDate };
};
