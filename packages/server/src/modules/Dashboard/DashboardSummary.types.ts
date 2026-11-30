export type AgingBucketKey = 'current' | '1-30' | '31-60' | '61-90' | '90+';

export interface IDashboardAgingBucket {
  key: AgingBucketKey;
  amount: number;
}

export interface IDashboardMonth {
  /** Month in `YYYY-MM` format. */
  month: string;
  income: number;
  expenses: number;
  netProfit: number;
}

export interface IDashboardPeriodTotals {
  income: number;
  expenses: number;
  netProfit: number;
}

/** Totals dated from `fromDate` to `toDate`, both included. */
export interface IDashboardPeriod extends IDashboardPeriodTotals {
  fromDate: string;
  toDate: string;
}

export interface IDashboardBalancePoint {
  date: string;
  balance: number;
}

export interface IDashboardBankAccount {
  id: number;
  name: string;
  code: string;
  accountType: string;
  currencyCode: string;
  balance: number;
  uncategorizedCount: number;
}

export interface IDashboardOverdueInvoice {
  id: number;
  invoiceNo: string;
  customerName: string;
  dueDate: string;
  dueAmount: number;
  overdueDays: number;
}

export interface IDashboardRankedAmount {
  id: number;
  name: string;
  amount: number;
}

export interface IDashboardSummary {
  asOfDate: string;
  currencyCode: string;
  /** First month of the financial year, 1 = January. */
  fiscalYearStartMonth: number;
  /** Day of that month the financial year starts on, 1 to 31. */
  fiscalYearStartDay: number;
  months: IDashboardMonth[];
  /**
   * This financial year so far, from its real start date: the period a
   * report opens on. `previous` is the same stretch of last financial year.
   */
  financialYearToDate: IDashboardPeriod & { previous: IDashboardPeriod };
  cash: {
    balance: number;
    uncategorizedCount: number;
    history: IDashboardBalancePoint[];
    forecast: IDashboardBalancePoint[];
    accounts: IDashboardBankAccount[];
  };
  receivables: {
    total: number;
    count: number;
    aging: IDashboardAgingBucket[];
    overdueCount: number;
    overdueAmount: number;
    overdueInvoices: IDashboardOverdueInvoice[];
    draftCount: number;
  };
  payables: {
    total: number;
    count: number;
    aging: IDashboardAgingBucket[];
    dueSoonCount: number;
    dueSoonAmount: number;
  };
  vat: {
    fromDate: string;
    toDate: string;
    dueDate: string;
    outputTax: number;
    inputTax: number;
    netTax: number;
    salesExcludingTax: number;
    hasActivity: boolean;
  };
  topExpenses: IDashboardRankedAmount[];
  topItems: (IDashboardRankedAmount & { quantity: number })[];
}
