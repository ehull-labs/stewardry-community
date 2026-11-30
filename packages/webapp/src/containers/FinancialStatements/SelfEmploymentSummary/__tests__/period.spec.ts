import { describe, expect, it } from 'vitest';
import { clampPeriodToTaxYear, lastDayForStart } from '../period';

describe('lastDayForStart', () => {
  it("is the last day of the start's tax year", () => {
    expect(lastDayForStart('2026-04-06')).toBe('2027-04-05');
    expect(lastDayForStart('2027-04-05')).toBe('2027-04-05');
    expect(lastDayForStart('2026-04-05')).toBe('2026-04-05');
  });
});

describe('clampPeriodToTaxYear', () => {
  it('keeps a period that is already within one tax year', () => {
    expect(clampPeriodToTaxYear('2026-04-06', '2026-07-05')).toEqual({
      fromDate: '2026-04-06',
      toDate: '2026-07-05',
    });
  });

  it("pulls an end in a later tax year back to the start's last day", () => {
    expect(clampPeriodToTaxYear('2026-01-01', '2026-06-30')).toEqual({
      fromDate: '2026-01-01',
      toDate: '2026-04-05',
    });
  });

  it('moves an end before the start up to the start', () => {
    expect(clampPeriodToTaxYear('2026-07-01', '2026-06-30')).toEqual({
      fromDate: '2026-07-01',
      toDate: '2026-07-01',
    });
  });

  it('takes 5 and 6 April as different tax years', () => {
    expect(clampPeriodToTaxYear('2026-04-05', '2026-04-06')).toEqual({
      fromDate: '2026-04-05',
      toDate: '2026-04-05',
    });
  });

  it('reads dates with a time as their calendar date', () => {
    expect(
      clampPeriodToTaxYear('2026-04-06T00:00:00Z', '2027-04-06 10:00:00'),
    ).toEqual({ fromDate: '2026-04-06', toDate: '2027-04-05' });
  });
});
