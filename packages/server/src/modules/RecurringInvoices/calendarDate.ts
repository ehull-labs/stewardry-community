import * as moment from 'moment';

/**
 * A DATE column as a calendar date. The driver hands DATE columns back as a
 * Date at local midnight, so local getters read the day it holds.
 */
export const calendarDateOf = (value: unknown): string | null => {
  if (value == null || value === '') return null;
  if (value instanceof Date) return moment(value).format('YYYY-MM-DD');
  return String(value).slice(0, 10);
};

/** Converts the named DATE columns of a row read from the database. */
export const parseCalendarDates = <T extends Record<string, unknown>>(
  json: T,
  columns: string[],
): T => {
  for (const column of columns) {
    if (column in json) {
      (json as Record<string, unknown>)[column] = calendarDateOf(json[column]);
    }
  }
  return json;
};
