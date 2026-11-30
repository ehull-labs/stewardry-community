import { DateRange } from '@/modules/Organization/FinancialYearStart';

export const getTrialBalanceSheetDefaultQuery = (period: DateRange) => ({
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
  noneTransactions: true,
  onlyActive: false,
  accountIds: [],
});
