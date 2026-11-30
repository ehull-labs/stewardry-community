/**
 * Overdue reminders in invoice settings (#119): the setting, the schedule
 * and the wording, between the stored settings and the form.
 */

/** As the server's DEFAULT_REMINDER_SCHEDULE. */
export const DEFAULT_REMINDER_SCHEDULE = {
  firstAfterDays: 3,
  everyDays: 7,
  limit: 3,
};

/**
 * As the server's DEFAULT_INVOICE_REMINDER_MAIL_SUBJECT and _CONTENT, which
 * it sends while the organisation has saved none.
 */
export const DEFAULT_REMINDER_SUBJECT =
  'Reminder: invoice {Invoice Number} from {Company Name} is overdue';
export const DEFAULT_REMINDER_MESSAGE = `Dear {Customer Name},

You might have missed the payment date: invoice {Invoice Number} is now overdue by {Overdue Days} days.

Invoice: {Invoice Number}
Due date: {Invoice Due Date}
Balance due: {Invoice Due Amount}

You can view and pay it online from the link in this email. If you have already paid, please ignore this reminder.

Regards,
{Company Name}
`;

/** The placeholders a reminder's subject and message can use. */
export const REMINDER_PLACEHOLDERS = [
  '{Customer Name}',
  '{Invoice Number}',
  '{Invoice Date}',
  '{Invoice Due Date}',
  '{Invoice Amount}',
  '{Invoice Due Amount}',
  '{Overdue Days}',
  '{Company Name}',
];

export interface OverdueRemindersFormValues {
  overdueReminders: boolean;
  /** Whole days, as typed; blank is the default. */
  overdueReminderFirstAfterDays: string;
  overdueReminderEveryDays: string;
  overdueReminderLimit: string;
  overdueReminderSubject: string;
  overdueReminderMessage: string;
}

/** The stored settings, camelCased, as the invoice settings query gives them. */
export type OverdueReminderSettings = Partial<
  Record<keyof OverdueRemindersFormValues, unknown>
>;

const isBlank = (value: unknown) =>
  value == null || String(value).trim() === '' || Number.isNaN(value);

const numberToForm = (value: unknown, fallback: number): string =>
  isBlank(value) ? String(fallback) : String(value);

const textToForm = (value: unknown, fallback: string): string =>
  isBlank(value) ? fallback : String(value);

/** The form's values from the stored settings, defaults filled in. */
export const overdueRemindersToForm = (
  settings: OverdueReminderSettings,
): OverdueRemindersFormValues => ({
  overdueReminders: settings.overdueReminders === true,
  overdueReminderFirstAfterDays: numberToForm(
    settings.overdueReminderFirstAfterDays,
    DEFAULT_REMINDER_SCHEDULE.firstAfterDays,
  ),
  overdueReminderEveryDays: numberToForm(
    settings.overdueReminderEveryDays,
    DEFAULT_REMINDER_SCHEDULE.everyDays,
  ),
  overdueReminderLimit: numberToForm(
    settings.overdueReminderLimit,
    DEFAULT_REMINDER_SCHEDULE.limit,
  ),
  overdueReminderSubject: textToForm(
    settings.overdueReminderSubject,
    DEFAULT_REMINDER_SUBJECT,
  ),
  overdueReminderMessage: textToForm(
    settings.overdueReminderMessage,
    DEFAULT_REMINDER_MESSAGE,
  ),
});

/** The settings to save from the form. */
export const overdueRemindersFromForm = (
  values: OverdueRemindersFormValues,
): OverdueRemindersFormValues => ({
  ...values,
  overdueReminders: Boolean(values.overdueReminders),
  overdueReminderFirstAfterDays: values.overdueReminderFirstAfterDays.trim(),
  overdueReminderEveryDays: values.overdueReminderEveryDays.trim(),
  overdueReminderLimit: values.overdueReminderLimit.trim(),
});

/** A whole number from min to max, or blank for the default. */
export const isValidReminderNumber = (
  value: string | undefined,
  min: number,
  max: number,
): boolean => {
  const text = (value ?? '').trim();
  if (text === '') return true;
  if (!/^\d+$/.test(text)) return false;
  const n = Number(text);
  return n >= min && n <= max;
};
