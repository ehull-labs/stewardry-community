import * as moment from 'moment';
import { ACCOUNT_TYPE } from '@/constants/accounts';
import {
  AgingBucketKey,
  IDashboardAgingBucket,
  IDashboardBalancePoint,
  IDashboardMonth,
} from './DashboardSummary.types';
import { VatQuarterPattern } from '../Organization/VatRegistration';
import {
  DateRange,
  FinancialYearStart,
  financialYearPeriods,
} from '../Organization/FinancialYearStart';

const DATE_FORMAT = 'YYYY-MM-DD';

export const INCOME_ACCOUNT_TYPES = [
  ACCOUNT_TYPE.INCOME,
  ACCOUNT_TYPE.OTHER_INCOME,
];
export const EXPENSE_ACCOUNT_TYPES = [
  ACCOUNT_TYPE.COST_OF_GOODS_SOLD,
  ACCOUNT_TYPE.EXPENSE,
  ACCOUNT_TYPE.OTHER_EXPENSE,
];
export const CASH_ACCOUNT_TYPES = [ACCOUNT_TYPE.BANK, ACCOUNT_TYPE.CASH];

export const AGING_BUCKETS: AgingBucketKey[] = [
  'current',
  '1-30',
  '31-60',
  '61-90',
  '90+',
];

export const roundMoney = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Days past the due date as of `asOf`; zero or negative means not yet due.
 */
export const getOverdueDays = (
  dueDate: moment.MomentInput,
  asOf: moment.Moment,
) => asOf.clone().startOf('day').diff(moment(dueDate).startOf('day'), 'days');

export const getAgingBucket = (overdueDays: number): AgingBucketKey => {
  if (overdueDays <= 0) return 'current';
  if (overdueDays <= 30) return '1-30';
  if (overdueDays <= 60) return '31-60';
  if (overdueDays <= 90) return '61-90';
  return '90+';
};

/**
 * Sums the due amounts of documents into aging buckets by their due date.
 */
export const buildAging = (
  documents: { dueDate: moment.MomentInput; amount: number }[],
  asOf: moment.Moment,
): IDashboardAgingBucket[] => {
  const totals = new Map<AgingBucketKey, number>(
    AGING_BUCKETS.map((key) => [key, 0]),
  );
  documents.forEach(({ dueDate, amount }) => {
    const key = getAgingBucket(getOverdueDays(dueDate, asOf));
    totals.set(key, totals.get(key) + amount);
  });
  return AGING_BUCKETS.map((key) => ({
    key,
    amount: roundMoney(totals.get(key)),
  }));
};

/**
 * Folds per-account monthly ledger sums into income/expense totals for each
 * of the `count` months ending with the month of `asOf`. Months without
 * entries are zero-filled.
 */
export const buildMonthlySeries = (
  rows: { date: string; accountId: number; credit: number; debit: number }[],
  accountTypes: Map<number, string>,
  asOf: moment.Moment,
  count: number,
): IDashboardMonth[] => {
  const months = new Map<string, { income: number; expenses: number }>();
  const first = asOf
    .clone()
    .startOf('month')
    .subtract(count - 1, 'months');

  for (let i = 0; i < count; i++) {
    const key = first.clone().add(i, 'months').format('YYYY-MM');
    months.set(key, { income: 0, expenses: 0 });
  }
  rows.forEach((row) => {
    const month = months.get(row.date);
    const accountType = accountTypes.get(row.accountId);
    if (!month || !accountType) return;

    if (INCOME_ACCOUNT_TYPES.includes(accountType)) {
      month.income += row.credit - row.debit;
    } else if (EXPENSE_ACCOUNT_TYPES.includes(accountType)) {
      month.expenses += row.debit - row.credit;
    }
  });
  return Array.from(months.entries()).map(([month, { income, expenses }]) => ({
    month,
    income: roundMoney(income),
    expenses: roundMoney(expenses),
    netProfit: roundMoney(income - expenses),
  }));
};

/**
 * Income, expenses and net profit from per-account ledger sums. Accounts that
 * are neither income nor expense are left out.
 */
export const sumProfitLoss = (
  rows: { accountId: number; credit: number; debit: number }[],
  accountTypes: Map<number, string>,
) => {
  let income = 0;
  let expenses = 0;

  rows.forEach((row) => {
    const accountType = accountTypes.get(row.accountId);
    if (INCOME_ACCOUNT_TYPES.includes(accountType)) {
      income += row.credit - row.debit;
    } else if (EXPENSE_ACCOUNT_TYPES.includes(accountType)) {
      expenses += row.debit - row.credit;
    }
  });
  return {
    income: roundMoney(income),
    expenses: roundMoney(expenses),
    netProfit: roundMoney(income - expenses),
  };
};

/**
 * The same stretch of last financial year as `period` (this financial year so
 * far): from last financial year's start to the same date a year earlier.
 * @param {FinancialYearStart} start - The organisation's financial year start.
 * @param {DateRange} period - This financial year so far.
 * @returns {DateRange}
 */
export const sameStretchOfLastFinancialYear = (
  start: FinancialYearStart,
  period: DateRange,
): DateRange => ({
  fromDate: financialYearPeriods(start, period.toDate).lastFinancialYear
    .fromDate,
  toDate: moment(period.toDate).subtract(1, 'year').format(DATE_FORMAT),
});

/**
 * Running daily balance from an opening balance and per-day movements,
 * covering `days` days ending on `asOf`.
 */
export const buildDailyBalances = (
  openingBalance: number,
  movements: Map<string, number>,
  asOf: moment.Moment,
  days: number,
): IDashboardBalancePoint[] => {
  const first = asOf
    .clone()
    .startOf('day')
    .subtract(days - 1, 'days');
  const points: IDashboardBalancePoint[] = [];
  let balance = openingBalance;

  for (let i = 0; i < days; i++) {
    const date = first.clone().add(i, 'days').format(DATE_FORMAT);
    balance += movements.get(date) || 0;
    points.push({ date, balance: roundMoney(balance) });
  }
  return points;
};

/**
 * Projects the balance forward day by day, applying each expected movement
 * on its date. Point zero is `asOf` itself at the starting balance.
 */
export const buildForecast = (
  startBalance: number,
  movements: { date: moment.MomentInput; amount: number }[],
  asOf: moment.Moment,
  days: number,
): IDashboardBalancePoint[] => {
  const byDate = new Map<string, number>();
  movements.forEach(({ date, amount }) => {
    const key = moment(date).format(DATE_FORMAT);
    byDate.set(key, (byDate.get(key) || 0) + amount);
  });
  const start = asOf.clone().startOf('day');
  const points: IDashboardBalancePoint[] = [];
  let balance = startBalance;

  for (let i = 0; i <= days; i++) {
    const date = start.clone().add(i, 'days').format(DATE_FORMAT);
    if (i > 0) balance += byDate.get(date) || 0;
    points.push({ date, balance: roundMoney(balance) });
  }
  return points;
};

/*
 * The zero-based month a quarter pattern's first quarter ends in.
 */
const QUARTER_END_MONTH: Record<string, number> = {
  jan_apr_jul_oct: 0,
  feb_may_aug_nov: 1,
  mar_jun_sep_dec: 2,
};

/**
 * The VAT period containing `asOf` for the organisation's VAT quarter
 * pattern, and its Making Tax Digital deadline: one calendar month and seven
 * days after the period ends. Monthly returns give the month; no (or an
 * unknown) pattern gives the calendar quarter.
 */
export const getVatPeriod = (
  asOf: moment.Moment,
  quarterPattern?: VatQuarterPattern | string | null,
) => {
  const month = asOf.clone().startOf('month');
  let from: moment.Moment;
  let to: moment.Moment;

  if (quarterPattern === 'monthly') {
    from = month;
    to = month.clone().endOf('month');
  } else {
    const endMonth = QUARTER_END_MONTH[quarterPattern] ?? 2;
    const monthsToEnd = (((endMonth - month.month()) % 3) + 3) % 3;
    to = month.clone().add(monthsToEnd, 'months').endOf('month');
    from = to.clone().subtract(2, 'months').startOf('month');
  }
  to = to.startOf('day');
  const due = to.clone().add(1, 'month').endOf('month').add(7, 'days');

  return {
    fromDate: from.format(DATE_FORMAT),
    toDate: to.format(DATE_FORMAT),
    dueDate: due.format(DATE_FORMAT),
  };
};

export const fiscalYearStartMonth = (fiscalYear?: string) => {
  const index = moment
    .months()
    .findIndex(
      (month) => month.toLowerCase() === `${fiscalYear}`.toLowerCase(),
    );
  return index === -1 ? 1 : index + 1;
};

export const topN = <T extends { amount: number }>(rows: T[], n: number) =>
  rows
    .filter((row) => row.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n)
    .map((row) => ({ ...row, amount: roundMoney(row.amount) }));
