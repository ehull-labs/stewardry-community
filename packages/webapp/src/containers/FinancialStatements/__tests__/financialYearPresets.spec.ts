import moment from 'moment';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dateRangePresets,
  inferDateRange,
  resolveDateRange,
} from '../dateRange';
import { parseDateRangeQuery } from '@/utils';

/*
 * "This financial year" and "Last financial year" follow the organisation's
 * financial year start (GLOSSARY.md, "Financial year"); "This year" stays the
 * calendar year.
 */
const SIXTH_OF_APRIL = { startMonth: 4, startDay: 6 };
const FIRST_OF_JANUARY = { startMonth: 1, startDay: 1 };
const FIRST_OF_JULY = { startMonth: 7, startDay: 1 };

const asDays = (range: { fromDate: Date; toDate: Date }) => ({
  fromDate: moment(range.fromDate).format('YYYY-MM-DD'),
  toDate: moment(range.toDate).format('YYYY-MM-DD'),
});
const day = (value: string) => moment(value, 'YYYY-MM-DD').toDate();

describe('financial year presets', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 19, 12, 0, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives this financial year from 6 April to 5 April', () => {
    expect(
      asDays(parseDateRangeQuery('this_financial_year', SIXTH_OF_APRIL)),
    ).toEqual({ fromDate: '2026-04-06', toDate: '2027-04-05' });
  });

  it('gives last financial year from 6 April to 5 April a year earlier', () => {
    expect(
      asDays(parseDateRangeQuery('last_financial_year', SIXTH_OF_APRIL)),
    ).toEqual({ fromDate: '2025-04-06', toDate: '2026-04-05' });
  });

  it('gives a financial year starting 1 January as the calendar year', () => {
    expect(
      asDays(parseDateRangeQuery('this_financial_year', FIRST_OF_JANUARY)),
    ).toEqual({ fromDate: '2026-01-01', toDate: '2026-12-31' });
    expect(
      asDays(parseDateRangeQuery('last_financial_year', FIRST_OF_JANUARY)),
    ).toEqual({ fromDate: '2025-01-01', toDate: '2025-12-31' });
  });

  it('still counts the year begun last April on 5 April', () => {
    vi.setSystemTime(new Date(2026, 3, 5, 12, 0, 0));

    expect(
      asDays(parseDateRangeQuery('this_financial_year', SIXTH_OF_APRIL)),
    ).toEqual({ fromDate: '2025-04-06', toDate: '2026-04-05' });
    expect(
      asDays(parseDateRangeQuery('last_financial_year', SIXTH_OF_APRIL)),
    ).toEqual({ fromDate: '2024-04-06', toDate: '2025-04-05' });
  });

  it('keeps this year as 1 January to 31 December', () => {
    expect(asDays(parseDateRangeQuery('this_year', SIXTH_OF_APRIL))).toEqual({
      fromDate: '2026-01-01',
      toDate: '2026-12-31',
    });
  });

  it('offers both financial year presets once the start is known', () => {
    expect(dateRangePresets(SIXTH_OF_APRIL)).toEqual(
      expect.arrayContaining([
        'this_year',
        'this_financial_year',
        'last_financial_year',
      ]),
    );
  });

  it('recognises a range as this or last financial year', () => {
    expect(
      inferDateRange(day('2026-07-01'), day('2027-06-30'), FIRST_OF_JULY),
    ).toBe('this_financial_year');
    expect(
      inferDateRange(day('2025-07-01'), day('2026-06-30'), FIRST_OF_JULY),
    ).toBe('last_financial_year');
  });

  it('keeps the preset picked when two presets give the same dates', () => {
    expect(
      resolveDateRange(
        'this_financial_year',
        day('2026-01-01'),
        day('2026-12-31'),
        FIRST_OF_JANUARY,
      ),
    ).toBe('this_financial_year');
    expect(
      resolveDateRange(
        'this_year',
        day('2026-01-01'),
        day('2026-12-31'),
        FIRST_OF_JANUARY,
      ),
    ).toBe('this_year');
  });
});
