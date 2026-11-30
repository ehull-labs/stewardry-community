import {
  buildUseOfHomeExpenseDto,
  calculateUseOfHomeAllowance,
  claimMonthDates,
} from './UseOfHomeAllowance';

describe('calculateUseOfHomeAllowance', () => {
  it.each([
    [25, 10],
    [50, 10],
    [51, 18],
    [100, 18],
    [101, 26],
    [744, 26],
  ])('pays the flat amount for %i hours: £%i', (hours, amount) => {
    expect(calculateUseOfHomeAllowance(hours)).toEqual({
      hours,
      eligible: true,
      amount,
    });
  });

  it.each([0, 1, 24])('gives no claim for %i hours', (hours) => {
    expect(calculateUseOfHomeAllowance(hours)).toEqual({
      hours,
      eligible: false,
      amount: 0,
    });
  });
});

describe('claimMonthDates', () => {
  it('runs from the first to the last calendar day of the month', () => {
    expect(claimMonthDates('2026-11')).toEqual({
      start: '2026-11-01',
      end: '2026-11-30',
    });
    expect(claimMonthDates('2028-02')).toEqual({
      start: '2028-02-01',
      end: '2028-02-29',
    });
    expect(claimMonthDates('2027-02').end).toBe('2027-02-28');
    expect(claimMonthDates('2026-12').end).toBe('2026-12-31');
  });

  it('refuses something that is not a month', () => {
    expect(() => claimMonthDates('2026-13')).toThrow();
    expect(() => claimMonthDates('November')).toThrow();
  });
});

describe('buildUseOfHomeExpenseDto', () => {
  it('posts one line to the use of home account dated the last day of the month, recording the month and hours', () => {
    const dto = buildUseOfHomeExpenseDto(
      { month: '2026-11', hours: 60, paymentAccountId: 3, publish: true },
      7,
      { hours: 60, eligible: true, amount: 18 },
    );
    expect(dto).toEqual({
      paymentDate: '2026-11-30',
      paymentAccountId: 3,
      description: 'Use of home: 60 hours in November 2026',
      referenceNo: undefined,
      branchId: undefined,
      publish: true,
      useOfHomeMonth: '2026-11',
      useOfHomeHours: 60,
      categories: [
        {
          index: 1,
          expenseAccountId: 7,
          amount: 18,
          description: 'Use of home flat rate, 51 to 100 hours',
        },
      ],
    });
  });

  it('keeps a description the user wrote', () => {
    const dto = buildUseOfHomeExpenseDto(
      { month: '2026-04', hours: 25, paymentAccountId: 3, description: 'Mine' },
      7,
      { hours: 25, eligible: true, amount: 10 },
    );
    expect(dto.description).toBe('Mine');
    expect(dto.publish).toBe(false);
    expect(dto.categories[0].description).toBe(
      'Use of home flat rate, 25 to 50 hours',
    );
  });
});
