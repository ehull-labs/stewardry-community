import * as moment from 'moment';
import {
  buildAging,
  buildDailyBalances,
  buildForecast,
  buildMonthlySeries,
  fiscalYearStartMonth,
  getAgingBucket,
  getVatPeriod,
  sameStretchOfLastFinancialYear,
  sumProfitLoss,
  topN,
} from './DashboardSummary.utils';

const asOf = moment('2026-09-30');

describe('DashboardSummary utils', () => {
  describe('getAgingBucket', () => {
    it.each([
      [-5, 'current'],
      [0, 'current'],
      [1, '1-30'],
      [30, '1-30'],
      [31, '31-60'],
      [60, '31-60'],
      [61, '61-90'],
      [90, '61-90'],
      [91, '90+'],
    ])('puts %i days overdue in %s', (days, bucket) => {
      expect(getAgingBucket(days)).toBe(bucket);
    });
  });

  it('buildAging sums due amounts by days past the due date', () => {
    const aging = buildAging(
      [
        { dueDate: '2026-10-14', amount: 100 },
        { dueDate: '2026-09-30', amount: 50 },
        { dueDate: '2026-09-18', amount: 200 },
        { dueDate: '2026-06-25', amount: 815 },
      ],
      asOf,
    );
    expect(aging).toEqual([
      { key: 'current', amount: 150 },
      { key: '1-30', amount: 200 },
      { key: '31-60', amount: 0 },
      { key: '61-90', amount: 0 },
      { key: '90+', amount: 815 },
    ]);
  });

  it('buildMonthlySeries zero-fills months and nets income against expenses', () => {
    const types = new Map([
      [1, 'income'],
      [2, 'cost-of-goods-sold'],
      [3, 'expense'],
      [4, 'bank'],
    ]);
    const series = buildMonthlySeries(
      [
        { date: '2026-09', accountId: 1, credit: 1000, debit: 50 },
        { date: '2026-09', accountId: 2, credit: 0, debit: 300 },
        { date: '2026-09', accountId: 3, credit: 20, debit: 220 },
        { date: '2026-09', accountId: 4, credit: 0, debit: 9999 },
        { date: '2026-07', accountId: 1, credit: 400, debit: 0 },
        { date: '2025-01', accountId: 1, credit: 400, debit: 0 },
      ],
      types,
      asOf,
      3,
    );
    expect(series).toEqual([
      { month: '2026-07', income: 400, expenses: 0, netProfit: 400 },
      { month: '2026-08', income: 0, expenses: 0, netProfit: 0 },
      { month: '2026-09', income: 950, expenses: 500, netProfit: 450 },
    ]);
  });

  it('buildDailyBalances carries the running balance across quiet days', () => {
    const points = buildDailyBalances(
      1000,
      new Map([
        ['2026-09-28', 250],
        ['2026-09-30', -100],
      ]),
      asOf,
      3,
    );
    expect(points).toEqual([
      { date: '2026-09-28', balance: 1250 },
      { date: '2026-09-29', balance: 1250 },
      { date: '2026-09-30', balance: 1150 },
    ]);
  });

  it('buildForecast starts at today and applies movements on their due dates', () => {
    const points = buildForecast(
      1000,
      [
        { date: '2026-10-01', amount: 300 },
        { date: '2026-10-02', amount: -200 },
        { date: '2026-10-02', amount: 50 },
      ],
      asOf,
      2,
    );
    expect(points).toEqual([
      { date: '2026-09-30', balance: 1000 },
      { date: '2026-10-01', balance: 1300 },
      { date: '2026-10-02', balance: 1150 },
    ]);
  });

  it.each([
    ['2026-09-30', '2026-07-01', '2026-09-30', '2026-11-07'],
    ['2026-11-15', '2026-10-01', '2026-12-31', '2027-02-07'],
    ['2026-02-01', '2026-01-01', '2026-03-31', '2026-05-07'],
    ['2026-05-20', '2026-04-01', '2026-06-30', '2026-08-07'],
  ])(
    'with no VAT quarter pattern, the VAT period on %s is the calendar quarter %s to %s, due %s',
    (date, from, to, due) => {
      expect(getVatPeriod(moment(date))).toEqual({
        fromDate: from,
        toDate: to,
        dueDate: due,
      });
      expect(getVatPeriod(moment(date), null)).toEqual({
        fromDate: from,
        toDate: to,
        dueDate: due,
      });
    },
  );

  it.each([
    // Quarters end in January, April, July and October.
    ['jan_apr_jul_oct', '2026-11-19', '2026-11-01', '2027-01-31', '2027-03-07'],
    ['jan_apr_jul_oct', '2026-11-01', '2026-11-01', '2027-01-31', '2027-03-07'],
    ['jan_apr_jul_oct', '2027-01-31', '2026-11-01', '2027-01-31', '2027-03-07'],
    ['jan_apr_jul_oct', '2026-10-31', '2026-08-01', '2026-10-31', '2026-12-07'],
    ['jan_apr_jul_oct', '2026-02-01', '2026-02-01', '2026-04-30', '2026-06-07'],
    // Quarters end in February, May, August and November.
    ['feb_may_aug_nov', '2026-11-19', '2026-09-01', '2026-11-30', '2027-01-07'],
    ['feb_may_aug_nov', '2026-11-30', '2026-09-01', '2026-11-30', '2027-01-07'],
    ['feb_may_aug_nov', '2026-12-01', '2026-12-01', '2027-02-28', '2027-04-07'],
    ['feb_may_aug_nov', '2028-02-29', '2027-12-01', '2028-02-29', '2028-04-07'],
    ['feb_may_aug_nov', '2026-03-01', '2026-03-01', '2026-05-31', '2026-07-07'],
    // Quarters end in March, June, September and December.
    ['mar_jun_sep_dec', '2026-09-30', '2026-07-01', '2026-09-30', '2026-11-07'],
    ['mar_jun_sep_dec', '2026-10-01', '2026-10-01', '2026-12-31', '2027-02-07'],
    ['mar_jun_sep_dec', '2026-01-01', '2026-01-01', '2026-03-31', '2026-05-07'],
    // Monthly returns: the VAT period is the month.
    ['monthly', '2026-11-19', '2026-11-01', '2026-11-30', '2027-01-07'],
    ['monthly', '2026-11-01', '2026-11-01', '2026-11-30', '2027-01-07'],
    ['monthly', '2026-02-28', '2026-02-01', '2026-02-28', '2026-04-07'],
    ['monthly', '2026-12-31', '2026-12-01', '2026-12-31', '2027-02-07'],
  ])(
    'with VAT quarter pattern %s, the VAT period on %s runs %s to %s, due %s',
    (pattern, date, from, to, due) => {
      expect(getVatPeriod(moment(date), pattern)).toEqual({
        fromDate: from,
        toDate: to,
        dueDate: due,
      });
    },
  );

  it('fiscalYearStartMonth maps the stored month name', () => {
    expect(fiscalYearStartMonth('april')).toBe(4);
    expect(fiscalYearStartMonth('January')).toBe(1);
    expect(fiscalYearStartMonth(undefined)).toBe(1);
  });

  it('topN drops non-positive rows and keeps the largest', () => {
    expect(
      topN(
        [
          { id: 1, amount: 5 },
          { id: 2, amount: -3 },
          { id: 3, amount: 9.005 },
          { id: 4, amount: 7 },
        ],
        2,
      ),
    ).toEqual([
      { id: 3, amount: 9.01 },
      { id: 4, amount: 7 },
    ]);
  });

  describe('sameStretchOfLastFinancialYear', () => {
    it("starts on last year's 6 April and stops a year before today", () => {
      expect(
        sameStretchOfLastFinancialYear(
          { fiscalYear: 'april', fiscalYearStartDay: 6 },
          { fromDate: '2026-04-06', toDate: '2026-11-19' },
        ),
      ).toEqual({ fromDate: '2025-04-06', toDate: '2025-11-19' });
    });

    it('is still the year before on 5 April', () => {
      expect(
        sameStretchOfLastFinancialYear(
          { fiscalYear: 'april', fiscalYearStartDay: 6 },
          { fromDate: '2025-04-06', toDate: '2026-04-05' },
        ),
      ).toEqual({ fromDate: '2024-04-06', toDate: '2025-04-05' });
    });

    it('stops on 28 February when a year ago had no 29th', () => {
      expect(
        sameStretchOfLastFinancialYear(
          { fiscalYear: 'january', fiscalYearStartDay: 1 },
          { fromDate: '2028-01-01', toDate: '2028-02-29' },
        ),
      ).toEqual({ fromDate: '2027-01-01', toDate: '2027-02-28' });
    });
  });

  it('sumProfitLoss nets income against expenses and ignores other accounts', () => {
    const types = new Map([
      [1, 'income'],
      [2, 'cost-of-goods-sold'],
      [3, 'expense'],
      [4, 'bank'],
    ]);
    expect(
      sumProfitLoss(
        [
          { accountId: 1, credit: 250.1, debit: 0.1 },
          { accountId: 2, credit: 0, debit: 30 },
          { accountId: 3, credit: 5, debit: 45.2 },
          { accountId: 4, credit: 0, debit: 999 },
        ],
        types,
      ),
    ).toEqual({ income: 250, expenses: 70.2, netProfit: 179.8 });
  });
});
