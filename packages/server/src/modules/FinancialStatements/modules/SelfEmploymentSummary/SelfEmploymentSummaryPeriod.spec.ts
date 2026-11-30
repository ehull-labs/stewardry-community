import { selfEmploymentSummaryPeriod } from './SelfEmploymentSummaryPeriod';

describe('selfEmploymentSummaryPeriod', () => {
  const today = '2026-11-20';

  it('is this tax year so far when no period is given', () => {
    expect(selfEmploymentSummaryPeriod({}, today)).toEqual({
      fromDate: '2026-04-06',
      toDate: '2026-11-20',
    });
  });

  it('starts on 6 April of the previous year when today is 5 April', () => {
    expect(selfEmploymentSummaryPeriod({}, '2027-04-05')).toEqual({
      fromDate: '2026-04-06',
      toDate: '2027-04-05',
    });
  });

  it("starts a period given only its end at the start of the end's tax year", () => {
    expect(
      selfEmploymentSummaryPeriod({ toDate: '2025-06-30' }, today),
    ).toEqual({ fromDate: '2025-04-06', toDate: '2025-06-30' });
  });

  it("ends a past period given only its start on its tax year's last day", () => {
    expect(
      selfEmploymentSummaryPeriod({ fromDate: '2024-07-01' }, today),
    ).toEqual({ fromDate: '2024-07-01', toDate: '2025-04-05' });
  });

  it('ends a current period given only its start today', () => {
    expect(
      selfEmploymentSummaryPeriod({ fromDate: '2026-07-01' }, today),
    ).toEqual({ fromDate: '2026-07-01', toDate: '2026-11-20' });
  });

  it('reads dates with a time as their calendar date', () => {
    expect(
      selfEmploymentSummaryPeriod(
        { fromDate: '2026-04-06T00:00:00Z', toDate: '2027-04-05 23:59:59' },
        today,
      ),
    ).toEqual({ fromDate: '2026-04-06', toDate: '2027-04-05' });
  });

  it('refuses a period across two tax years', () => {
    expect(() =>
      selfEmploymentSummaryPeriod(
        { fromDate: '2026-04-05', toDate: '2026-04-06' },
        today,
      ),
    ).toThrow(
      expect.objectContaining({
        errorType: 'self_employment_summary_period_crosses_tax_years',
      }),
    );
  });

  it('refuses a start after the end', () => {
    expect(() =>
      selfEmploymentSummaryPeriod(
        { fromDate: '2026-06-02', toDate: '2026-06-01' },
        today,
      ),
    ).toThrow(
      expect.objectContaining({
        errorType: 'self_employment_summary_period_start_after_end',
      }),
    );
  });
});
