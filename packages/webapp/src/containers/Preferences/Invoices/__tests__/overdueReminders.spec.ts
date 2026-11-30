import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REMINDER_MESSAGE,
  DEFAULT_REMINDER_SUBJECT,
  isValidReminderNumber,
  overdueRemindersFromForm,
  overdueRemindersToForm,
} from '../overdueReminders';

describe('overdueRemindersToForm', () => {
  it('starts off, on the default schedule and wording', () => {
    expect(overdueRemindersToForm({})).toEqual({
      overdueReminders: false,
      overdueReminderFirstAfterDays: '3',
      overdueReminderEveryDays: '7',
      overdueReminderLimit: '3',
      overdueReminderSubject: DEFAULT_REMINDER_SUBJECT,
      overdueReminderMessage: DEFAULT_REMINDER_MESSAGE,
    });
  });

  it('shows what the organisation saved', () => {
    expect(
      overdueRemindersToForm({
        overdueReminders: true,
        overdueReminderFirstAfterDays: 5,
        overdueReminderEveryDays: 14,
        overdueReminderLimit: 2,
        overdueReminderSubject: 'Chasing {Invoice Number}',
        overdueReminderMessage: 'Please pay.',
      }),
    ).toEqual({
      overdueReminders: true,
      overdueReminderFirstAfterDays: '5',
      overdueReminderEveryDays: '14',
      overdueReminderLimit: '2',
      overdueReminderSubject: 'Chasing {Invoice Number}',
      overdueReminderMessage: 'Please pay.',
    });
  });

  it('falls back to the defaults for a blank saved value', () => {
    const form = overdueRemindersToForm({
      overdueReminderEveryDays: null,
      overdueReminderSubject: '  ',
    });
    expect(form.overdueReminderEveryDays).toBe('7');
    expect(form.overdueReminderSubject).toBe(DEFAULT_REMINDER_SUBJECT);
  });
});

describe('overdueRemindersFromForm', () => {
  it('saves trimmed numbers, and the wording as typed', () => {
    expect(
      overdueRemindersFromForm({
        overdueReminders: true,
        overdueReminderFirstAfterDays: ' 4 ',
        overdueReminderEveryDays: '10',
        overdueReminderLimit: '1',
        overdueReminderSubject: 'Subject',
        overdueReminderMessage: 'Body\n',
      }),
    ).toEqual({
      overdueReminders: true,
      overdueReminderFirstAfterDays: '4',
      overdueReminderEveryDays: '10',
      overdueReminderLimit: '1',
      overdueReminderSubject: 'Subject',
      overdueReminderMessage: 'Body\n',
    });
  });
});

describe('isValidReminderNumber', () => {
  it('takes whole numbers in range, and blank for the default', () => {
    expect(isValidReminderNumber('', 1, 365)).toBe(true);
    expect(isValidReminderNumber('7', 1, 365)).toBe(true);
    expect(isValidReminderNumber('0', 1, 365)).toBe(false);
    expect(isValidReminderNumber('2.5', 1, 365)).toBe(false);
    expect(isValidReminderNumber('11', 1, 10)).toBe(false);
    expect(isValidReminderNumber('abc', 1, 10)).toBe(false);
  });
});
