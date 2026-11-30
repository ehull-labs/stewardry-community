import { DateRange } from '@/modules/Organization/FinancialYearStart';

export const getTransactionsByCustomerDefaultQuery = (period: DateRange) => {
  return {
    // The period asked for falls back to this financial year so far.
    fromDate: period.fromDate,
    toDate: period.toDate,
    numberFormat: {
      precision: 2,
      divideOn1000: false,
      showZero: false,
      formatMoney: 'total',
      negativeFormat: 'mines',
    },
    comparison: {
      percentageOfColumn: true,
    },
    noneZero: false,
    noneTransactions: true,
    customersIds: [],
  };
};
