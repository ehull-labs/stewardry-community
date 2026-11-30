import * as moment from 'moment';

/** Overdue reminders go at 09:00 in the organisation's time zone. */
export const REMINDER_HOUR = 9;

/** When an organisation's overdue reminders go, in days after the due date. */
export interface ReminderSchedule {
  /** Days after the due date the first reminder goes. */
  firstAfterDays: number;
  /** Days between one reminder and the next. */
  everyDays: number;
  /** The most reminders one invoice gets. */
  limit: number;
}

export const DEFAULT_REMINDER_SCHEDULE: ReminderSchedule = {
  firstAfterDays: 3,
  everyDays: 7,
  limit: 3,
};

/** What the schedule needs to know about an invoice. Dates are YYYY-MM-DD. */
export interface ReminderInvoice {
  dueDate: string | null;
  delivered: boolean;
  dueAmount: number;
  writtenOff: boolean;
  muted: boolean;
  remindersSent: number;
  lastReminderOn: string | null;
}

/** The organisation's setting, schedule and local date and hour. */
export interface ReminderNow {
  enabled: boolean;
  today: string;
  hour: number;
  schedule: ReminderSchedule;
  /**
   * The local date reminders were turned on. An invoice due before it gets
   * no first reminder, so turning them on doesn't email every old debt.
   */
  since?: string | null;
}

export type ReminderSkipReason =
  | 'disabled'
  | 'before_send_hour'
  | 'not_delivered'
  | 'written_off'
  | 'paid'
  | 'muted'
  | 'limit_reached'
  | 'sent_today'
  | 'due_before_reminders_on'
  | 'not_due';

export type ReminderDecision =
  | { send: true; reminderNumber: number; overdueDays: number }
  | { send: false; reason: ReminderSkipReason };

const addDays = (date: string, days: number) =>
  moment(date, 'YYYY-MM-DD').add(days, 'days').format('YYYY-MM-DD');

const daysBetween = (from: string, to: string) =>
  moment(to, 'YYYY-MM-DD').diff(moment(from, 'YYYY-MM-DD'), 'days');

/**
 * Whether an invoice gets an overdue reminder now.
 *
 * Reminder n is due `firstAfterDays + (n - 1) × everyDays` after the due
 * date, and never sooner than `everyDays` after the last one, so a reminder
 * caught up late does not bring the next one forward. One goes on the first
 * run at or after 09:00 local time, at most one an invoice a day. An invoice
 * due before reminders were turned on gets none.
 */
export const overdueReminderDue = (
  invoice: ReminderInvoice,
  now: ReminderNow,
): ReminderDecision => {
  const skip = (reason: ReminderSkipReason): ReminderDecision => ({
    send: false,
    reason,
  });
  const { schedule } = now;

  if (!now.enabled) return skip('disabled');
  if (now.hour < REMINDER_HOUR) return skip('before_send_hour');
  if (!invoice.delivered) return skip('not_delivered');
  if (invoice.writtenOff) return skip('written_off');
  if (!(invoice.dueAmount > 0)) return skip('paid');
  if (invoice.muted) return skip('muted');
  if (invoice.remindersSent >= schedule.limit) return skip('limit_reached');
  if (invoice.lastReminderOn === now.today) return skip('sent_today');
  if (!invoice.dueDate) return skip('not_due');
  // One already reminded carries on: reminders were on when it fell due.
  if (invoice.remindersSent === 0 && now.since && invoice.dueDate < now.since)
    return skip('due_before_reminders_on');

  const sent = invoice.remindersSent;
  let dueOn = addDays(
    invoice.dueDate,
    schedule.firstAfterDays + sent * schedule.everyDays,
  );
  if (sent > 0 && invoice.lastReminderOn) {
    const spaced = addDays(invoice.lastReminderOn, schedule.everyDays);
    if (spaced > dueOn) dueOn = spaced;
  }
  if (now.today < dueOn) return skip('not_due');

  return {
    send: true,
    reminderNumber: sent + 1,
    overdueDays: daysBetween(invoice.dueDate, now.today),
  };
};
