import { DateRange } from '@/modules/Organization/FinancialYearStart';
import { merge } from 'lodash';
import { IProfitLossSheetQuery } from './ProfitLossSheet.types';

/**
 * Default sheet filter query.
 * @return {IBalanceSheetQuery}
 */
export const getDefaultPLQuery = (
  period: DateRange,
): IProfitLossSheetQuery => ({
  // The period asked for falls back to this financial year so far.
  fromDate: period.fromDate,
  toDate: period.toDate,

  numberFormat: {
    divideOn1000: false,
    negativeFormat: 'mines',
    showZero: false,
    formatMoney: 'total',
    precision: 2,
  },
  basis: 'accrual',

  noneZero: false,
  noneTransactions: false,

  displayColumnsType: 'total',
  displayColumnsBy: 'month',

  accountsIds: [],

  percentageColumn: false,
  percentageRow: false,

  percentageIncome: false,
  percentageExpense: false,

  previousPeriod: false,
  previousPeriodAmountChange: false,
  previousPeriodPercentageChange: false,

  previousYear: false,
  previousYearAmountChange: false,
  previousYearPercentageChange: false,
});

/**
 *
 * @param query
 * @returns
 */
export const mergeQueryWithDefaults = (
  query: IProfitLossSheetQuery,
  period: DateRange,
): IProfitLossSheetQuery => {
  return merge(getDefaultPLQuery(period), query);
};
