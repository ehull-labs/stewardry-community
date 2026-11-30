import moment from 'moment';
import { dateRangeOptions } from './constants';
import type { FinancialYearStartDate } from '@/utils/financial-year';
import { parseDateRangeQuery } from '@/utils';

type MaybeDate = Date | string | null | undefined;
type MaybeFinancialYearStart = FinancialYearStartDate | null | undefined;

const resolves = (
  preset: string,
  financialYearStart: MaybeFinancialYearStart,
): boolean => {
  try {
    parseDateRangeQuery(preset, financialYearStart);
    return true;
  } catch {
    return false;
  }
};

/**
 * The date range presets `parseDateRangeQuery` can actually resolve for an
 * organisation: the financial year presets only once its financial year start
 * is known.
 *
 * `parseDateRangeQuery` throws for any keyword missing from its own lookup, so
 * the options are filtered here. Otherwise adding an option to
 * `dateRangeOptions` without adding it there would throw during render and
 * blank out every financial report.
 * @param {FinancialYearStartDate} financialYearStart - The organisation's.
 * @returns {string[]}
 */
export const dateRangePresets = (
  financialYearStart?: MaybeFinancialYearStart,
): string[] =>
  dateRangeOptions
    .map((option) => option.value)
    .filter((value) => value !== 'custom')
    .filter((value) => resolves(value, financialYearStart));

/**
 * The date range options the select offers: every preset that resolves, then
 * `custom`.
 * @param {FinancialYearStartDate} financialYearStart - The organisation's.
 */
export const dateRangeSelectOptions = (
  financialYearStart?: MaybeFinancialYearStart,
) => {
  const presets = dateRangePresets(financialYearStart);

  return dateRangeOptions.filter(
    (option) => option.value === 'custom' || presets.includes(option.value),
  );
};

const formatDay = (date: MaybeDate): string | null =>
  date ? moment(date).format('YYYY-MM-DD') : null;

/**
 * Whether the preset's range is the given dates.
 *
 * Compared at day granularity so it matches `parseDateRangeQuery`'s `endOf()`
 * timestamps both as generated (23:59:59.999) and after a `YYYY-MM-DD`
 * round-trip through the query string.
 */
const presetMatches = (
  preset: string,
  from: string,
  to: string,
  financialYearStart: MaybeFinancialYearStart,
): boolean => {
  const range = parseDateRangeQuery(preset, financialYearStart);

  return formatDay(range.fromDate) === from && formatDay(range.toDate) === to;
};

/**
 * Derives the preset whose range matches the given dates, otherwise `custom`.
 * When two presets give the same dates, as "This year" and "This financial
 * year" do for a year starting 1 January, the first in the list wins.
 */
export const inferDateRange = (
  fromDate: MaybeDate,
  toDate: MaybeDate,
  financialYearStart?: MaybeFinancialYearStart,
): string => {
  const from = formatDay(fromDate);
  const to = formatDay(toDate);

  if (!from || !to) {
    return 'custom';
  }
  const matched = dateRangePresets(financialYearStart).find((preset) =>
    presetMatches(preset, from, to, financialYearStart),
  );
  return matched || 'custom';
};

/**
 * Resolves the option the date range select should display.
 *
 * `custom` is a mode rather than a range, so an explicit `custom` choice is
 * honoured: deriving alone would snap the select back to whichever preset the
 * dates still match, leaving `custom` impossible to select. A stored preset
 * whose range is still the dates is kept, so picking "This financial year"
 * does not snap to "This year" when both give the same dates. Any other
 * stored value defers to the dates, because `dateRange` does not survive the
 * round-trip back into the form - `transformToForm()` whitelists form keys
 * against each report's default query and none of them declare it - and
 * because the dates can be edited directly, which leaves a stored preset
 * stale.
 */
export const resolveDateRange = (
  dateRange: string | null | undefined,
  fromDate: MaybeDate,
  toDate: MaybeDate,
  financialYearStart?: MaybeFinancialYearStart,
): string => {
  if (dateRange === 'custom') return 'custom';

  const from = formatDay(fromDate);
  const to = formatDay(toDate);
  const stillMatches =
    !!dateRange &&
    !!from &&
    !!to &&
    dateRangePresets(financialYearStart).includes(dateRange) &&
    presetMatches(dateRange, from, to, financialYearStart);

  return stillMatches
    ? dateRange
    : inferDateRange(fromDate, toDate, financialYearStart);
};
