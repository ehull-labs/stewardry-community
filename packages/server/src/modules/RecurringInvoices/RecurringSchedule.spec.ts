import {
  addDays,
  firstOccurrenceOnOrAfter,
  isCalendarDate,
  occurrenceDate,
  RecurringSchedule,
  scheduleFinished,
} from './RecurringSchedule';

const dates = (schedule: RecurringSchedule, count: number) =>
  Array.from({ length: count }, (_, n) => occurrenceDate(schedule, n));

describe('occurrenceDate', () => {
  it('runs weekly from the start date', () => {
    expect(
      dates({ startDate: '2026-12-28', unit: 'week', interval: 1 }, 3),
    ).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
  });

  it('runs every two weeks', () => {
    expect(
      dates({ startDate: '2026-11-20', unit: 'week', interval: 2 }, 3),
    ).toEqual(['2026-11-20', '2026-12-04', '2026-12-18']);
  });

  it('uses the last day of a shorter month, then returns to the original day', () => {
    expect(
      dates({ startDate: '2027-01-31', unit: 'month', interval: 1 }, 4),
    ).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  });

  it('lands on 29 February in a leap year', () => {
    expect(
      dates({ startDate: '2027-12-31', unit: 'month', interval: 2 }, 2),
    ).toEqual(['2027-12-31', '2028-02-29']);
  });

  it('runs quarterly as every three months', () => {
    expect(
      dates({ startDate: '2026-11-30', unit: 'month', interval: 3 }, 4),
    ).toEqual(['2026-11-30', '2027-02-28', '2027-05-30', '2027-08-30']);
  });

  it('runs yearly, keeping 29 February for leap years', () => {
    expect(
      dates({ startDate: '2028-02-29', unit: 'year', interval: 1 }, 5),
    ).toEqual([
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
      '2032-02-29',
    ]);
  });
});

describe('firstOccurrenceOnOrAfter', () => {
  const monthly: RecurringSchedule = {
    startDate: '2027-01-31',
    unit: 'month',
    interval: 1,
  };

  it('is the start date until it has passed', () => {
    expect(firstOccurrenceOnOrAfter(monthly, '2026-12-01')).toEqual({
      index: 0,
      date: '2027-01-31',
    });
  });

  it('counts the date itself', () => {
    expect(firstOccurrenceOnOrAfter(monthly, '2027-02-28')).toEqual({
      index: 1,
      date: '2027-02-28',
    });
  });

  it('skips to the next one after the date', () => {
    expect(firstOccurrenceOnOrAfter(monthly, '2027-03-01')).toEqual({
      index: 2,
      date: '2027-03-31',
    });
  });

  it('finds a weekly occurrence years on', () => {
    expect(
      firstOccurrenceOnOrAfter(
        { startDate: '2026-11-20', unit: 'week', interval: 1 },
        '2031-06-01',
      ),
    ).toEqual({ index: 237, date: '2031-06-06' });
  });

  it('is null once the end date has passed', () => {
    expect(
      firstOccurrenceOnOrAfter(
        { ...monthly, endDate: '2027-03-15' },
        '2027-03-01',
      ),
    ).toBeNull();
  });
});

describe('scheduleFinished', () => {
  const schedule: RecurringSchedule = {
    startDate: '2027-01-01',
    unit: 'month',
    interval: 1,
  };

  it('runs on with no end', () => {
    expect(scheduleFinished(schedule, 500, 500)).toBe(false);
  });

  it('finishes once its set number of invoices is made', () => {
    expect(scheduleFinished({ ...schedule, invoicesLimit: 3 }, 3, 2)).toBe(
      false,
    );
    expect(scheduleFinished({ ...schedule, invoicesLimit: 3 }, 3, 3)).toBe(
      true,
    );
  });

  it('finishes when the next occurrence is after the end date', () => {
    const ending = { ...schedule, endDate: '2027-03-01' };
    expect(scheduleFinished(ending, 2, 2)).toBe(false);
    expect(scheduleFinished(ending, 3, 3)).toBe(true);
  });
});

describe('calendar dates', () => {
  it('adds days across a year end', () => {
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
  });

  it('accepts real dates only', () => {
    expect(isCalendarDate('2028-02-29')).toBe(true);
    expect(isCalendarDate('2027-02-29')).toBe(false);
    expect(isCalendarDate('2027-13-01')).toBe(false);
    expect(isCalendarDate('27-01-01')).toBe(false);
  });
});
