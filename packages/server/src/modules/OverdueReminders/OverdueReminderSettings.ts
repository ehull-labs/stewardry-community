import { parseBoolean } from '@/utils/parse-boolean';
import {
  DEFAULT_REMINDER_SCHEDULE,
  ReminderSchedule,
} from './OverdueReminderSchedule';

/** The invoice settings group the overdue reminder settings live in. */
export const REMINDER_SETTINGS_GROUP = 'sales_invoices';

/** Overdue reminder settings keys, in invoice settings. */
export const REMINDER_SETTINGS = {
  enabled: 'overdue_reminders',
  firstAfterDays: 'overdue_reminder_first_after_days',
  everyDays: 'overdue_reminder_every_days',
  limit: 'overdue_reminder_limit',
  subject: 'overdue_reminder_subject',
  message: 'overdue_reminder_message',
  /**
   * The organisation's local date reminders were last turned on. Only
   * invoices due on or after it get a first reminder. Set by the server
   * alone: it is not in the settings options, so a client can't save it.
   */
  since: 'overdue_reminders_since',
} as const;

/** Whether a stored or sent value of the on/off setting means on. */
export const isRemindersOn = (value: unknown): boolean =>
  parseBoolean(value, false) === true;

/**
 * What saving these options does to the date reminders were turned on:
 * today when they go from off to on, blank when they go off, and undefined
 * when the on/off setting doesn't change.
 * @param {{ group: string; key: string; value: unknown }[]} options - The options being saved.
 * @param {boolean} wasOn - Whether reminders were on before the save.
 * @param {string} today - The organisation's local date, YYYY-MM-DD.
 */
export const remindersSinceOnSave = (
  options: { group: string; key: string; value: unknown }[],
  wasOn: boolean,
  today: string,
): string | undefined => {
  const option = options.find(
    (each) =>
      each.group === REMINDER_SETTINGS_GROUP &&
      each.key === REMINDER_SETTINGS.enabled,
  );
  if (!option) return undefined;
  const on = isRemindersOn(option.value);

  if (on && !wasOn) return today;
  if (!on && wasOn) return '';
  return undefined;
};

const wholeNumberIn =
  (min: number, max: number) =>
  (value: string): boolean => {
    // Blank falls back to the default.
    if (value.trim() === '') return true;
    const n = Number(value);
    return Number.isInteger(n) && n >= min && n <= max;
  };

/** Days after the due date, or between reminders: 1 to 365. */
export const isValidReminderDays = wholeNumberIn(1, 365);

/** The most reminders an invoice gets: 1 to 10. */
export const isValidReminderLimit = wholeNumberIn(1, 10);

const numberOr = (
  value: unknown,
  fallback: number,
  valid: (value: string) => boolean,
): number => {
  if (value == null || String(value).trim() === '') return fallback;
  const text = String(value);
  return valid(text) ? Number(text) : fallback;
};

/** The schedule from stored settings; a blank or bad value is its default. */
export const reminderScheduleOf = (
  get: (key: string) => unknown,
): ReminderSchedule => ({
  firstAfterDays: numberOr(
    get(REMINDER_SETTINGS.firstAfterDays),
    DEFAULT_REMINDER_SCHEDULE.firstAfterDays,
    isValidReminderDays,
  ),
  everyDays: numberOr(
    get(REMINDER_SETTINGS.everyDays),
    DEFAULT_REMINDER_SCHEDULE.everyDays,
    isValidReminderDays,
  ),
  limit: numberOr(
    get(REMINDER_SETTINGS.limit),
    DEFAULT_REMINDER_SCHEDULE.limit,
    isValidReminderLimit,
  ),
});
