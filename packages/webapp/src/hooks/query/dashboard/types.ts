export type AgingBucketKey = 'current' | '1-30' | '31-60' | '61-90' | '90+';

export interface DashboardAgingBucket {
  key: AgingBucketKey;
  amount: number;
}

export interface DashboardMonth {
  month: string;
  income: number;
  expenses: number;
  netProfit: number;
}

export interface DashboardPeriodTotals {
  /** First and last day (`YYYY-MM-DD`), both included. */
  fromDate: string;
  toDate: string;
  income: number;
  expenses: number;
  netProfit: number;
}

/**
 * This financial year so far from its real start date, the period a report
 * opens on, and the same stretch of last financial year.
 */
export interface DashboardFinancialYearToDate extends DashboardPeriodTotals {
  previous: DashboardPeriodTotals;
}

export interface DashboardBalancePoint {
  date: string;
  balance: number;
}

export interface DashboardSummary {
  asOfDate: string;
  currencyCode: string;
  fiscalYearStartMonth: number;
  /** Day of that month the financial year starts on; 1 before it was sent. */
  fiscalYearStartDay?: number;
  months: DashboardMonth[];
  /** Missing from a server older than the start-day fix. */
  financialYearToDate?: DashboardFinancialYearToDate;
  cash: {
    balance: number;
    uncategorizedCount: number;
    history: DashboardBalancePoint[];
    forecast: DashboardBalancePoint[];
    accounts: {
      id: number;
      name: string;
      code: string;
      accountType: string;
      currencyCode: string;
      balance: number;
      uncategorizedCount: number;
    }[];
  };
  receivables: {
    total: number;
    count: number;
    aging: DashboardAgingBucket[];
    overdueCount: number;
    overdueAmount: number;
    overdueInvoices: {
      id: number;
      invoiceNo: string;
      customerName: string;
      dueDate: string;
      dueAmount: number;
      overdueDays: number;
    }[];
    draftCount: number;
  };
  payables: {
    total: number;
    count: number;
    aging: DashboardAgingBucket[];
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
  topExpenses: { id: number; name: string; amount: number }[];
  topItems: { id: number; name: string; amount: number; quantity: number }[];
}
