import { DateRange } from '@/modules/Organization/FinancialYearStart';

/**
 * Calculate the running balance.
 * @param {number} amount - Transaction amount.
 * @param {number} lastRunningBalance - Last running balance.
 * @param {number} openingBalance - Opening balance.
 * @return {number} Running balance.
 */
export function calculateRunningBalance(
  amount: number,
  lastRunningBalance: number,
): number {
  return amount + lastRunningBalance;
}

export const getGeneralLedgerReportQuery = (period: DateRange) => {
  return {
    // The period asked for falls back to this financial year so far.
    fromDate: period.fromDate,
    toDate: period.toDate,
    basis: 'cash',
    numberFormat: {
      noCents: false,
      divideOn1000: false,
    },
    noneZero: false,
    accountsIds: [],
  };
};
