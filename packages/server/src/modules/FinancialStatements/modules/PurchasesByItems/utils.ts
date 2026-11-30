import { DateRange } from '@/modules/Organization/FinancialYearStart';
export const getPurchasesByItemsDefaultQuery = (period: DateRange) => ({
  // The period asked for falls back to this financial year so far.
  fromDate: period.fromDate,
  toDate: period.toDate,
  itemsIds: [],
  numberFormat: {
    precision: 2,
    divideOn1000: false,
    showZero: false,
    formatMoney: 'always',
    negativeFormat: 'mines',
  },
  noneTransactions: true,
  onlyActive: false,
});
