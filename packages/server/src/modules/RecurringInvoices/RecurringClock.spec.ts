import { RecurringClock } from './RecurringClock';

describe('RecurringClock', () => {
  const at = (iso: string) => {
    const clock = new RecurringClock();
    clock.now = () => new Date(iso);
    return clock;
  };

  it('tells the date and hour in the organisation’s time zone', () => {
    expect(at('2026-12-31T23:30:00Z').localTime('Asia/Dubai')).toEqual({
      today: '2027-01-01',
      hour: 3,
    });
  });

  it('follows British Summer Time', () => {
    expect(at('2027-06-01T05:30:00Z').localTime('Europe/London')).toEqual({
      today: '2027-06-01',
      hour: 6,
    });
  });

  it('falls back to London for an unknown zone', () => {
    expect(at('2027-01-10T08:00:00Z').localTime('Mars/Olympus')).toEqual({
      today: '2027-01-10',
      hour: 8,
    });
  });
});
