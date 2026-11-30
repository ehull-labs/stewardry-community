/**
 * The schedule of a Recurring Profile, worked out on plain calendar dates
 * (`YYYY-MM-DD`): no time of day and no time zone, so an occurrence date never
 * shifts with the server's clock.
 *
 * Every occurrence is counted from the start date, never from the one before
 * it. That is what lets a month-end date return to its original day: a profile
 * starting 31 January runs 28 February, then 31 March, not 28 March.
 */

export type RecurrenceUnit = 'week' | 'month' | 'year';

export interface RecurringSchedule {
  /** The first occurrence date. */
  startDate: string;
  unit: RecurrenceUnit;
  /** Every how many units: 1 is weekly or monthly, 3 months is quarterly. */
  interval: number;
  /** No occurrence after this date, if set. */
  endDate?: string | null;
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const parts = (date: string): [number, number, number] => {
  const match = DATE.exec(date);
  if (!match) throw new Error(`Not a calendar date: ${date}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

const pad = (value: number, width = 2) => String(value).padStart(width, '0');

const format = (year: number, month: number, day: number) =>
  `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Whether the string is a real calendar date. */
export const isCalendarDate = (date: string): boolean => {
  const match = DATE.exec(date);
  if (!match) return false;
  const [year, month, day] = parts(date);
  return (
    month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
  );
};

/** The calendar date a number of days after (or before) the given one. */
export const addDays = (date: string, days: number): string => {
  const [year, month, day] = parts(date);
  const moved = new Date(Date.UTC(year, month - 1, day + days));
  return format(
    moved.getUTCFullYear(),
    moved.getUTCMonth() + 1,
    moved.getUTCDate(),
  );
};

/**
 * Months later, on the same day of the month, or the month's last day when
 * that month is shorter.
 */
const addMonths = (date: string, months: number): string => {
  const [year, month, day] = parts(date);
  const index = year * 12 + (month - 1) + months;
  const toYear = Math.floor(index / 12);
  const toMonth = (index % 12) + 1;
  return format(toYear, toMonth, Math.min(day, daysInMonth(toYear, toMonth)));
};

/** The date of the nth occurrence, counting the start date as 0. */
export const occurrenceDate = (
  schedule: Pick<RecurringSchedule, 'startDate' | 'unit' | 'interval'>,
  n: number,
): string => {
  const steps = n * schedule.interval;
  switch (schedule.unit) {
    case 'week':
      return addDays(schedule.startDate, steps * 7);
    case 'month':
      return addMonths(schedule.startDate, steps);
    case 'year':
      return addMonths(schedule.startDate, steps * 12);
  }
};

/** Whether the nth occurrence falls on or before the end date, if any. */
export const occurrenceAllowed = (
  schedule: RecurringSchedule,
  n: number,
): boolean =>
  !schedule.endDate || occurrenceDate(schedule, n) <= schedule.endDate;

/**
 * The first occurrence on or after a date, as its index and date, or null
 * when the schedule has ended by then.
 */
export const firstOccurrenceOnOrAfter = (
  schedule: RecurringSchedule,
  date: string,
): { index: number; date: string } | null => {
  // Jump close to the date, then step: a weekly profile years old must not
  // walk every week since it started.
  const [fromYear, fromMonth] = parts(schedule.startDate);
  const [toYear, toMonth] = parts(date);
  const monthsApart = (toYear - fromYear) * 12 + (toMonth - fromMonth);
  const unitsApart =
    schedule.unit === 'week'
      ? Math.floor(
          (Date.UTC(...toUtc(date)) - Date.UTC(...toUtc(schedule.startDate))) /
            (7 * 86_400_000),
        )
      : schedule.unit === 'month'
        ? monthsApart
        : Math.floor(monthsApart / 12);
  let index = Math.max(0, Math.floor(unitsApart / schedule.interval) - 1);

  while (occurrenceDate(schedule, index) < date) index += 1;
  if (!occurrenceAllowed(schedule, index)) return null;
  return { index, date: occurrenceDate(schedule, index) };
};

const toUtc = (date: string): [number, number, number] => {
  const [year, month, day] = parts(date);
  return [year, month - 1, day];
};

/**
 * Whether a profile has made its last invoice: it has made its set number of
 * invoices, or its next occurrence would fall after the end date. Resuming a
 * paused profile skips occurrences without making invoices, so the count is
 * of invoices made, not of occurrences passed.
 */
export const scheduleFinished = (
  schedule: RecurringSchedule & { invoicesLimit?: number | null },
  nextIndex: number,
  invoicesMade: number,
): boolean =>
  (schedule.invoicesLimit != null && invoicesMade >= schedule.invoicesLimit) ||
  !occurrenceAllowed(schedule, nextIndex);
