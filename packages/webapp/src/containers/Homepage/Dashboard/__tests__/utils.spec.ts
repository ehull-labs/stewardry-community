// @ts-nocheck
import moment from 'moment';
import {
  comparePeriod,
  niceTicks,
  percentChange,
  periodStart,
  toActivityRows,
} from '../utils';

const month = (m: string, income: number, expenses: number) => ({
  month: m,
  income,
  expenses,
  netProfit: income - expenses,
});

// Oct 2024 .. Sep 2026, income = month index, expenses = 0.
const months = Array.from({ length: 24 }, (_, i) =>
  month(moment('2024-10-01').add(i, 'months').format('YYYY-MM'), i + 1, 0),
);

describe('periodStart', () => {
  const asOf = moment('2026-09-30');

  it('starts the financial year in the most recent start month', () => {
    expect(periodStart('year', asOf, 4).format('YYYY-MM')).toBe('2026-04');
    expect(periodStart('year', asOf, 10).format('YYYY-MM')).toBe('2025-10');
    expect(periodStart('year', asOf, 9).format('YYYY-MM')).toBe('2026-09');
    expect(periodStart('year', asOf, 1).format('YYYY-MM')).toBe('2026-01');
  });

  it('honours a start day after the 1st', () => {
    // A 6 April year: on 5 April 2026 the year began in April 2025.
    expect(
      periodStart('year', moment('2026-04-05'), 4, 6).format('YYYY-MM'),
    ).toBe('2025-04');
    expect(
      periodStart('year', moment('2026-04-06'), 4, 6).format('YYYY-MM'),
    ).toBe('2026-04');
  });

  it('starts the quarter and month on calendar boundaries', () => {
    expect(periodStart('quarter', asOf, 4).format('YYYY-MM')).toBe('2026-07');
    expect(periodStart('month', asOf, 4).format('YYYY-MM')).toBe('2026-09');
  });
});

describe('comparePeriod', () => {
  it('compares financial year to date with the same months last year', () => {
    const result = comparePeriod(months, 'year', '2026-09-30', 4);
    // Apr..Sep 2026 are indexes 19..24; Apr..Sep 2025 are 7..12.
    expect(result.months.map((m) => m.month)).toEqual([
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
    ]);
    expect(result.current.income).toBe(19 + 20 + 21 + 22 + 23 + 24);
    expect(result.previous.income).toBe(7 + 8 + 9 + 10 + 11 + 12);
  });

  it('compares from the start month of a mid-month financial year', () => {
    // A 15 September year, on 10 September 2026: Sep 2025..Sep 2026 are 12..24.
    const result = comparePeriod(months, 'year', '2026-09-10', 9, 15);
    expect(result.from).toBe('2025-09');
    expect(result.to).toBe('2026-09');
  });

  it('takes a 6 April year from its start day, not the 1st of April', () => {
    // The server's totals: 5 April 2026 (last year) is out, 6 April 2026 in.
    const financialYearToDate = {
      fromDate: '2026-04-06',
      toDate: '2026-09-30',
      income: 250,
      expenses: 70,
      netProfit: 180,
      previous: {
        fromDate: '2025-04-06',
        toDate: '2025-09-30',
        income: 100,
        expenses: 40,
        netProfit: 60,
      },
    };
    const result = comparePeriod(
      months,
      'year',
      '2026-09-30',
      4,
      6,
      financialYearToDate,
    );
    expect(result.current).toEqual({
      income: 250,
      expenses: 70,
      netProfit: 180,
    });
    expect(result.previous).toEqual({
      income: 100,
      expenses: 40,
      netProfit: 60,
    });
    expect(result.from).toBe('2026-04');
  });

  it('keeps whole months for the quarter even with year totals', () => {
    const result = comparePeriod(months, 'quarter', '2026-08-15', 4, 6, {
      fromDate: '2026-04-06',
      toDate: '2026-08-15',
      income: 1,
      expenses: 0,
      netProfit: 1,
      previous: {
        fromDate: '2025-04-06',
        toDate: '2025-08-15',
        income: 1,
        expenses: 0,
        netProfit: 1,
      },
    });
    expect(result.current.income).toBe(45);
  });

  it('compares the quarter to date with the whole previous quarter', () => {
    const result = comparePeriod(months, 'quarter', '2026-08-15', 1);
    expect(result.from).toBe('2026-07');
    // Jul..Aug 2026 = 22 + 23; Apr..Jun 2026 = 19 + 20 + 21.
    expect(result.current.income).toBe(45);
    expect(result.previous.income).toBe(60);
  });

  it('compares the month with the previous month', () => {
    const result = comparePeriod(months, 'month', '2026-09-30', 1);
    expect(result.current.income).toBe(24);
    expect(result.previous.income).toBe(23);
  });
});

describe('percentChange', () => {
  it('returns null without a baseline', () => {
    expect(percentChange(10, 0)).toBeNull();
  });

  it('measures change against the size of a negative baseline', () => {
    expect(percentChange(50, -100)).toBe(150);
  });
});

describe('niceTicks', () => {
  it('covers the maximum with round steps', () => {
    expect(niceTicks(0, 53800)).toEqual([0, 20000, 40000, 60000]);
  });

  it('extends below zero for losses', () => {
    expect(niceTicks(-1200, 3000)).toEqual([-2000, 0, 2000, 4000]);
  });
});

describe('niceTicks without zero', () => {
  it('keeps a balance axis close to its data', () => {
    expect(niceTicks(38000, 56000, 3, false)).toEqual([
      30000, 40000, 50000, 60000,
    ]);
  });
});

describe('toActivityRows', () => {
  it('reads the snake_case rows the audit-log hook actually returns', () => {
    expect(
      toActivityRows([
        {
          id: 7,
          subject: 'SaleInvoice',
          action: 'Created',
          summary: 'Invoice INV-00001',
          user_name: 'Eulah Franey',
          created_at: '2026-09-30T19:54:06.000Z',
        },
      ]),
    ).toEqual([
      {
        id: 7,
        subject: 'SaleInvoice',
        action: 'Created',
        summary: 'Invoice INV-00001',
        userName: 'Eulah Franey',
        createdAt: '2026-09-30T19:54:06.000Z',
      },
    ]);
  });

  it('also accepts camelCase rows and missing fields', () => {
    const [row] = toActivityRows([{ id: 1, userName: 'A', createdAt: 'x' }]);
    expect(row).toMatchObject({ userName: 'A', createdAt: 'x', action: '' });
    expect(toActivityRows([{ id: 2 }])[0]).toMatchObject({
      userName: null,
      createdAt: null,
    });
  });

  it('returns nothing for a non-array body', () => {
    expect(toActivityRows(undefined)).toEqual([]);
    expect(toActivityRows({ data: [] })).toEqual([]);
  });
});
