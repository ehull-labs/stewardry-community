import {
  isRemindersOn,
  REMINDER_SETTINGS,
  REMINDER_SETTINGS_GROUP,
  remindersSinceOnSave,
} from './OverdueReminderSettings';

const TODAY = '2031-03-02';
const switchTo = (value: unknown) => [
  { group: REMINDER_SETTINGS_GROUP, key: REMINDER_SETTINGS.enabled, value },
];

describe('isRemindersOn', () => {
  it('reads the stored and sent forms of on and off', () => {
    expect(isRemindersOn(true)).toBe(true);
    expect(isRemindersOn('true')).toBe(true);
    expect(isRemindersOn('1')).toBe(true);
    expect(isRemindersOn(false)).toBe(false);
    expect(isRemindersOn('false')).toBe(false);
    expect(isRemindersOn('0')).toBe(false);
    expect(isRemindersOn(undefined)).toBe(false);
    expect(isRemindersOn('')).toBe(false);
  });
});

describe('remindersSinceOnSave', () => {
  it('records today when reminders go from off to on', () => {
    expect(remindersSinceOnSave(switchTo(true), false, TODAY)).toBe(TODAY);
    expect(remindersSinceOnSave(switchTo('1'), false, TODAY)).toBe(TODAY);
  });

  it('keeps the date when reminders are saved on again', () => {
    expect(remindersSinceOnSave(switchTo(true), true, TODAY)).toBeUndefined();
  });

  it('clears the date when reminders go off', () => {
    expect(remindersSinceOnSave(switchTo(false), true, TODAY)).toBe('');
  });

  it('changes nothing when the on/off setting is not saved', () => {
    expect(
      remindersSinceOnSave(
        [
          {
            group: REMINDER_SETTINGS_GROUP,
            key: REMINDER_SETTINGS.limit,
            value: 5,
          },
        ],
        true,
        TODAY,
      ),
    ).toBeUndefined();
    expect(
      remindersSinceOnSave(
        [
          {
            group: 'sales_estimates',
            key: REMINDER_SETTINGS.enabled,
            value: true,
          },
        ],
        false,
        TODAY,
      ),
    ).toBeUndefined();
  });
});
