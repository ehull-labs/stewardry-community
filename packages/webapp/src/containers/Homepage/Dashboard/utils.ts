import moment from 'moment';
import type {
  DashboardFinancialYearToDate,
  DashboardMonth,
} from '@/hooks/query/dashboard';
import { financialYearPeriods } from '@/utils/financial-year';

export type DashboardPeriod = 'month' | 'quarter' | 'year';

export interface PeriodTotals {
  income: number;
  expenses: number;
  netProfit: number;
}

export interface PeriodComparison {
  /** Months in the selected period, oldest first. */
  months: DashboardMonth[];
  current: PeriodTotals;
  previous: PeriodTotals;
  /** First and last month (`YYYY-MM`) of the selected period. */
  from: string;
  to: string;
}

const sumMonths = (months: DashboardMonth[]): PeriodTotals =>
  months.reduce(
    (acc, m) => ({
      income: acc.income + m.income,
      expenses: acc.expenses + m.expenses,
      netProfit: acc.netProfit + m.netProfit,
    }),
    { income: 0, expenses: 0, netProfit: 0 },
  );

/**
 * First month of the period that contains `asOf`. The months come whole, so
 * a financial year that starts mid-month highlights from the month it starts
 * in; the start day decides which year `asOf` falls in.
 */
export function periodStart(
  period: DashboardPeriod,
  asOf: moment.Moment,
  fiscalYearStartMonth: number,
  fiscalYearStartDay = 1,
): moment.Moment {
  const month = asOf.clone().startOf('month');

  if (period === 'month') return month;
  if (period === 'quarter') return month.startOf('quarter');

  const { thisFinancialYear } = financialYearPeriods(
    { startMonth: fiscalYearStartMonth, startDay: fiscalYearStartDay },
    asOf.format('YYYY-MM-DD'),
  );
  return moment(thisFinancialYear.fromDate).startOf('month');
}

const totalsOf = ({ income, expenses, netProfit }: PeriodTotals) => ({
  income,
  expenses,
  netProfit,
});

/**
 * Totals for the selected period to date, compared with the period before
 * (the previous month or quarter, or the same stretch of last financial
 * year). The year's totals are the server's `financialYearToDate`, counted
 * from the real start day as the reports are; whole months are the fallback
 * for a summary without them.
 */
export function comparePeriod(
  months: DashboardMonth[],
  period: DashboardPeriod,
  asOfDate: string,
  fiscalYearStartMonth: number,
  fiscalYearStartDay = 1,
  financialYearToDate?: DashboardFinancialYearToDate,
): PeriodComparison {
  const asOf = moment(asOfDate);
  const from = periodStart(
    period,
    asOf,
    fiscalYearStartMonth,
    fiscalYearStartDay,
  );
  const length = asOf.clone().startOf('month').diff(from, 'months') + 1;

  const previousFrom =
    period === 'year'
      ? from.clone().subtract(1, 'year')
      : from.clone().subtract(period === 'month' ? 1 : 3, 'months');
  const previousLength = period === 'quarter' ? 3 : length;

  const within = (start: moment.Moment, count: number) => {
    const keys = new Set(
      Array.from({ length: count }, (_, i) =>
        start.clone().add(i, 'months').format('YYYY-MM'),
      ),
    );
    return months.filter((m) => keys.has(m.month));
  };
  const current = within(from, length);
  const yearTotals =
    period === 'year' && financialYearToDate?.previous
      ? financialYearToDate
      : undefined;

  return {
    months: current,
    current: yearTotals ? totalsOf(yearTotals) : sumMonths(current),
    previous: yearTotals
      ? totalsOf(yearTotals.previous)
      : sumMonths(within(previousFrom, previousLength)),
    from: from.format('YYYY-MM'),
    to: asOf.format('YYYY-MM'),
  };
}

/**
 * Percentage change, or null when there is nothing to compare against.
 */
export function percentChange(current: number, previous: number) {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/**
 * Evenly spaced "nice" axis ticks covering `min`..`max`. Money axes for
 * flows include zero; a balance axis can opt out so it isn't flattened.
 */
export function niceTicks(
  min: number,
  max: number,
  count = 4,
  includeZero = true,
): number[] {
  const floor = includeZero ? Math.min(min, 0) : min;
  const ceil = includeZero ? Math.max(max, 0) : max;
  const raw = Math.max(ceil - floor, 1) / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ??
    10 * magnitude;
  const low = Math.floor(floor / step) * step;
  const high = Math.ceil(ceil / step) * step;
  const ticks: number[] = [];

  for (let v = low; v <= high + step / 2; v += step) ticks.push(v);
  return ticks;
}

/**
 * Money formatter in the organization's base currency.
 */
export function moneyFormatter(currencyCode: string) {
  const make = (options: Intl.NumberFormatOptions) => {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: currencyCode || 'GBP',
        ...options,
      });
    } catch {
      return new Intl.NumberFormat(undefined, options);
    }
  };
  const exact = make({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const whole = make({ maximumFractionDigits: 0 });
  const compact = make({
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });

  return {
    exact: (v: number) => exact.format(v),
    whole: (v: number) => whole.format(v),
    compact: (v: number) => compact.format(v),
  };
}

export type MoneyFormatter = ReturnType<typeof moneyFormatter>;

export interface ActivityRow {
  id: number;
  subject: string;
  action: string;
  summary: string;
  userName: string | null;
  createdAt: string | null;
}

/**
 * Normalises audit-log rows for the activity card. The audit-log hook does
 * not camel-case its response, so rows arrive as `user_name`/`created_at`
 * even though the SDK types describe camelCase; accept either.
 */
export function toActivityRows(rows: unknown): ActivityRow[] {
  if (!Array.isArray(rows)) return [];

  return rows.map((row: Record<string, any>) => ({
    id: row.id,
    subject: row.subject ?? '',
    action: row.action ?? '',
    summary: row.summary ?? '',
    userName: row.userName ?? row.user_name ?? null,
    createdAt: row.createdAt ?? row.created_at ?? null,
  }));
}
