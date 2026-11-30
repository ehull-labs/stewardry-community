import {
  DEFAULT_REMINDER_SCHEDULE,
  ReminderInvoice,
  ReminderNow,
  overdueReminderDue,
} from './OverdueReminderSchedule';
import { OverdueReminderClock } from './OverdueReminderClock';

/*
 * An invoice due on 1 March 2031. With the default schedule its reminders go
 * on 4 March (day 3), 11 March (day 10) and 18 March (day 17), at 09:00 in
 * the organisation's time zone.
 */
const invoice = (
  overrides: Partial<ReminderInvoice> = {},
): ReminderInvoice => ({
  dueDate: '2031-03-01',
  delivered: true,
  dueAmount: 120,
  writtenOff: false,
  muted: false,
  remindersSent: 0,
  lastReminderOn: null,
  ...overrides,
});

const at = (today: string, hour = 9, enabled = true): ReminderNow => ({
  enabled,
  today,
  hour,
  schedule: DEFAULT_REMINDER_SCHEDULE,
});

describe('overdueReminderDue', () => {
  it('defaults to 3 days after the due date, every 7 days, at most 3', () => {
    expect(DEFAULT_REMINDER_SCHEDULE).toEqual({
      firstAfterDays: 3,
      everyDays: 7,
      limit: 3,
    });
  });

  it('sends nothing before the invoice is 3 days overdue', () => {
    expect(overdueReminderDue(invoice(), at('2031-03-01'))).toEqual({
      send: false,
      reason: 'not_due',
    });
    expect(overdueReminderDue(invoice(), at('2031-03-03', 23))).toEqual({
      send: false,
      reason: 'not_due',
    });
  });

  it('sends the first reminder on day 3', () => {
    expect(overdueReminderDue(invoice(), at('2031-03-04'))).toEqual({
      send: true,
      reminderNumber: 1,
      overdueDays: 3,
    });
  });

  it('sends the second on day 10, and nothing between', () => {
    const afterFirst = invoice({
      remindersSent: 1,
      lastReminderOn: '2031-03-04',
    });
    expect(overdueReminderDue(afterFirst, at('2031-03-10'))).toMatchObject({
      send: false,
      reason: 'not_due',
    });
    expect(overdueReminderDue(afterFirst, at('2031-03-11'))).toEqual({
      send: true,
      reminderNumber: 2,
      overdueDays: 10,
    });
  });

  it('sends the third on day 17', () => {
    const afterSecond = invoice({
      remindersSent: 2,
      lastReminderOn: '2031-03-11',
    });
    expect(overdueReminderDue(afterSecond, at('2031-03-18'))).toEqual({
      send: true,
      reminderNumber: 3,
      overdueDays: 17,
    });
  });

  it('never sends a fourth', () => {
    const afterThird = invoice({
      remindersSent: 3,
      lastReminderOn: '2031-03-18',
    });
    expect(overdueReminderDue(afterThird, at('2031-03-25'))).toEqual({
      send: false,
      reason: 'limit_reached',
    });
    expect(overdueReminderDue(afterThird, at('2032-03-25'))).toEqual({
      send: false,
      reason: 'limit_reached',
    });
  });

  it('waits until 09:00 in the organisation’s time zone', () => {
    expect(overdueReminderDue(invoice(), at('2031-03-04', 8))).toEqual({
      send: false,
      reason: 'before_send_hour',
    });
    expect(overdueReminderDue(invoice(), at('2031-03-04', 9))).toMatchObject({
      send: true,
    });
  });

  it('sends on a later run when the 09:00 run was missed', () => {
    expect(overdueReminderDue(invoice(), at('2031-03-04', 14))).toEqual({
      send: true,
      reminderNumber: 1,
      overdueDays: 3,
    });
  });

  it('sends at most one reminder a day', () => {
    const sentToday = invoice({
      remindersSent: 1,
      lastReminderOn: '2031-03-04',
    });
    expect(overdueReminderDue(sentToday, at('2031-03-04', 15))).toEqual({
      send: false,
      reason: 'sent_today',
    });
  });

  it('catches up a missed reminder, then keeps 7 days between them', () => {
    // Nothing ran for a fortnight: the first goes on day 14 ...
    expect(overdueReminderDue(invoice(), at('2031-03-15'))).toEqual({
      send: true,
      reminderNumber: 1,
      overdueDays: 14,
    });
    // ... and the second a week later, not the next day.
    const caughtUp = invoice({
      remindersSent: 1,
      lastReminderOn: '2031-03-15',
    });
    expect(overdueReminderDue(caughtUp, at('2031-03-16'))).toMatchObject({
      send: false,
      reason: 'not_due',
    });
    expect(overdueReminderDue(caughtUp, at('2031-03-22'))).toMatchObject({
      send: true,
      reminderNumber: 2,
    });
  });

  it('sends nothing for a muted invoice', () => {
    expect(
      overdueReminderDue(invoice({ muted: true }), at('2031-03-04')),
    ).toEqual({ send: false, reason: 'muted' });
  });

  it('stops once the invoice is paid', () => {
    expect(
      overdueReminderDue(invoice({ dueAmount: 0 }), at('2031-03-04')),
    ).toEqual({ send: false, reason: 'paid' });
  });

  it('sends nothing for a void invoice, one never delivered', () => {
    // Invoices have no void status: a draft is the one never sent.
    expect(
      overdueReminderDue(invoice({ delivered: false }), at('2031-03-04')),
    ).toEqual({ send: false, reason: 'not_delivered' });
  });

  it('stops once the invoice is written off', () => {
    // Writing off clears the balance too; either one stops the reminders.
    expect(
      overdueReminderDue(
        invoice({ writtenOff: true, dueAmount: 120 }),
        at('2031-03-04'),
      ),
    ).toEqual({ send: false, reason: 'written_off' });
  });

  it('sends nothing while the setting is off', () => {
    expect(overdueReminderDue(invoice(), at('2031-03-04', 9, false))).toEqual({
      send: false,
      reason: 'disabled',
    });
  });

  it('sends nothing for an invoice with no due date', () => {
    expect(
      overdueReminderDue(invoice({ dueDate: null }), at('2031-03-04')),
    ).toEqual({ send: false, reason: 'not_due' });
  });

  it('sends nothing for an invoice due before reminders were turned on', () => {
    // Turned on on 2 March: the invoice due on 1 March is an old debt.
    expect(
      overdueReminderDue(invoice(), {
        ...at('2031-03-04'),
        since: '2031-03-02',
      }),
    ).toEqual({ send: false, reason: 'due_before_reminders_on' });
  });

  it('reminds an invoice due on the day reminders were turned on', () => {
    expect(
      overdueReminderDue(invoice(), {
        ...at('2031-03-04'),
        since: '2031-03-01',
      }),
    ).toMatchObject({ send: true, reminderNumber: 1 });
  });

  it('carries on with an invoice already reminded before they were turned on again', () => {
    expect(
      overdueReminderDue(
        invoice({ remindersSent: 1, lastReminderOn: '2031-03-04' }),
        { ...at('2031-03-11'), since: '2031-03-08' },
      ),
    ).toMatchObject({ send: true, reminderNumber: 2 });
  });

  it('follows a schedule the organisation sets', () => {
    const now: ReminderNow = {
      ...at('2031-03-02'),
      schedule: { firstAfterDays: 1, everyDays: 2, limit: 1 },
    };
    expect(overdueReminderDue(invoice(), now)).toMatchObject({
      send: true,
      reminderNumber: 1,
    });
    expect(
      overdueReminderDue(
        invoice({ remindersSent: 1, lastReminderOn: '2031-03-02' }),
        { ...now, today: '2031-03-10' },
      ),
    ).toEqual({ send: false, reason: 'limit_reached' });
  });
});

describe('overdueReminderDue at 09:00 in the organisation’s time zone', () => {
  const localAt = (iso: string, timezone: string): ReminderNow => {
    const clock = new OverdueReminderClock();
    clock.now = () => new Date(iso);
    return {
      ...clock.localTime(timezone),
      enabled: true,
      schedule: DEFAULT_REMINDER_SCHEDULE,
    };
  };
  // Due 1 June 2031: the first reminder goes on 4 June.
  const june = invoice({ dueDate: '2031-06-01' });

  it('sends at 09:00 British Summer Time, 08:00 UTC', () => {
    expect(
      overdueReminderDue(
        june,
        localAt('2031-06-04T07:59:00Z', 'Europe/London'),
      ),
    ).toEqual({ send: false, reason: 'before_send_hour' });
    expect(
      overdueReminderDue(
        june,
        localAt('2031-06-04T08:00:00Z', 'Europe/London'),
      ),
    ).toMatchObject({ send: true, reminderNumber: 1 });
  });

  it('counts the day in the organisation’s zone, not UTC', () => {
    // 23:30 UTC on 3 June is 09:30 on 4 June in Sydney.
    expect(
      overdueReminderDue(
        june,
        localAt('2031-06-03T23:30:00Z', 'Australia/Sydney'),
      ),
    ).toEqual({ send: true, reminderNumber: 1, overdueDays: 3 });
    // And 09:30 UTC on 4 June is still 02:30 that morning in Los Angeles.
    expect(
      overdueReminderDue(
        june,
        localAt('2031-06-04T09:30:00Z', 'America/Los_Angeles'),
      ),
    ).toEqual({ send: false, reason: 'before_send_hour' });
  });
});
