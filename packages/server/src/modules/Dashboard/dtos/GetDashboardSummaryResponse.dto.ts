import { ApiExtraModels, ApiProperty } from '@nestjs/swagger';

class DashboardAgingBucketDto {
  @ApiProperty({
    description: 'Days-overdue bucket',
    enum: ['current', '1-30', '31-60', '61-90', '90+'],
    example: '1-30',
  })
  key: string;

  @ApiProperty({ description: 'Amount due in the bucket', example: 6215 })
  amount: number;
}

class DashboardMonthDto {
  @ApiProperty({ description: 'Month (YYYY-MM)', example: '2026-09' })
  month: string;

  @ApiProperty({ example: 53800 })
  income: number;

  @ApiProperty({ description: 'Cost of sales plus expenses', example: 40100 })
  expenses: number;

  @ApiProperty({ example: 13700 })
  netProfit: number;
}

class DashboardPeriodDto {
  @ApiProperty({ description: 'First day, included', example: '2026-04-06' })
  fromDate: string;

  @ApiProperty({ description: 'Last day, included', example: '2026-09-30' })
  toDate: string;

  @ApiProperty({ example: 301500 })
  income: number;

  @ApiProperty({ description: 'Cost of sales plus expenses', example: 228400 })
  expenses: number;

  @ApiProperty({ example: 73100 })
  netProfit: number;
}

class DashboardFinancialYearToDateDto extends DashboardPeriodDto {
  @ApiProperty({
    description: 'The same stretch of last financial year',
    type: DashboardPeriodDto,
  })
  previous: DashboardPeriodDto;
}

class DashboardBalancePointDto {
  @ApiProperty({ example: '2026-09-30' })
  date: string;

  @ApiProperty({ example: 48210.42 })
  balance: number;
}

class DashboardBankAccountDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'Business Current' })
  name: string;

  @ApiProperty({ example: '10001' })
  code: string;

  @ApiProperty({ enum: ['bank', 'cash'], example: 'bank' })
  accountType: string;

  @ApiProperty({ example: 'GBP' })
  currencyCode: string;

  @ApiProperty({
    description: "Balance in the account's own currency",
    example: 41806.52,
  })
  balance: number;

  @ApiProperty({
    description: 'Bank transactions waiting to be categorised',
    example: 14,
  })
  uncategorizedCount: number;
}

class DashboardCashDto {
  @ApiProperty({
    description: 'Combined bank and cash balance in base currency',
    example: 48210.42,
  })
  balance: number;

  @ApiProperty({ example: 14 })
  uncategorizedCount: number;

  @ApiProperty({
    description: 'Daily balance for the last 60 days',
    type: [DashboardBalancePointDto],
  })
  history: DashboardBalancePointDto[];

  @ApiProperty({
    description:
      'Projected daily balance for the next 30 days from open invoices and bills by due date',
    type: [DashboardBalancePointDto],
  })
  forecast: DashboardBalancePointDto[];

  @ApiProperty({ type: [DashboardBankAccountDto] })
  accounts: DashboardBankAccountDto[];
}

class DashboardOverdueInvoiceDto {
  @ApiProperty({ example: 431 })
  id: number;

  @ApiProperty({ example: 'INV-00431' })
  invoiceNo: string;

  @ApiProperty({ example: 'Castlegate Lettings' })
  customerName: string;

  @ApiProperty({ example: '2026-06-25' })
  dueDate: string;

  @ApiProperty({ description: 'Amount due in base currency', example: 815 })
  dueAmount: number;

  @ApiProperty({ example: 97 })
  overdueDays: number;
}

class DashboardReceivablesDto {
  @ApiProperty({ example: 23940 })
  total: number;

  @ApiProperty({ description: 'Unpaid invoices', example: 12 })
  count: number;

  @ApiProperty({ type: [DashboardAgingBucketDto] })
  aging: DashboardAgingBucketDto[];

  @ApiProperty({ example: 4 })
  overdueCount: number;

  @ApiProperty({ example: 11460 })
  overdueAmount: number;

  @ApiProperty({
    description: 'Up to five most overdue invoices',
    type: [DashboardOverdueInvoiceDto],
  })
  overdueInvoices: DashboardOverdueInvoiceDto[];

  @ApiProperty({ description: 'Invoices not yet delivered', example: 2 })
  draftCount: number;
}

class DashboardPayablesDto {
  @ApiProperty({ example: 9815 })
  total: number;

  @ApiProperty({ description: 'Unpaid bills', example: 7 })
  count: number;

  @ApiProperty({ type: [DashboardAgingBucketDto] })
  aging: DashboardAgingBucketDto[];

  @ApiProperty({ description: 'Bills due within 7 days', example: 3 })
  dueSoonCount: number;

  @ApiProperty({ example: 3475.2 })
  dueSoonAmount: number;
}

class DashboardVatDto {
  @ApiProperty({ example: '2026-07-01' })
  fromDate: string;

  @ApiProperty({ example: '2026-09-30' })
  toDate: string;

  @ApiProperty({
    description: 'Making Tax Digital deadline for the VAT period',
    example: '2026-11-07',
  })
  dueDate: string;

  @ApiProperty({ description: 'VAT due on sales (Box 1)', example: 10760.4 })
  outputTax: number;

  @ApiProperty({
    description: 'VAT reclaimed on purchases (Box 4)',
    example: 5948.15,
  })
  inputTax: number;

  @ApiProperty({ description: 'Net VAT (Box 5)', example: 4812.25 })
  netTax: number;

  @ApiProperty({
    description: 'Income for the VAT period, excluding VAT (Box 6)',
    example: 53802,
  })
  salesExcludingTax: number;

  @ApiProperty({
    description: 'Whether any VAT was posted in the VAT period',
    example: true,
  })
  hasActivity: boolean;
}

class DashboardRankedAmountDto {
  @ApiProperty({ example: 12 })
  id: number;

  @ApiProperty({ example: 'Wages and salaries' })
  name: string;

  @ApiProperty({ example: 12400 })
  amount: number;
}

class DashboardTopItemDto extends DashboardRankedAmountDto {
  @ApiProperty({ example: 4 })
  quantity: number;
}

@ApiExtraModels(
  DashboardAgingBucketDto,
  DashboardMonthDto,
  DashboardBalancePointDto,
  DashboardBankAccountDto,
  DashboardCashDto,
  DashboardOverdueInvoiceDto,
  DashboardReceivablesDto,
  DashboardPayablesDto,
  DashboardVatDto,
  DashboardRankedAmountDto,
  DashboardTopItemDto,
)
export class GetDashboardSummaryResponseDto {
  @ApiProperty({ example: '2026-09-30' })
  asOfDate: string;

  @ApiProperty({ description: 'Base currency', example: 'GBP' })
  currencyCode: string;

  @ApiProperty({
    description: 'First month of the financial year (1 = January)',
    example: 4,
  })
  fiscalYearStartMonth: number;

  @ApiProperty({
    description: 'Day of that month the financial year starts on, 1 to 31',
    example: 6,
  })
  fiscalYearStartDay: number;

  @ApiProperty({
    description: 'Income and expenses for the last 24 months, oldest first',
    type: [DashboardMonthDto],
  })
  months: DashboardMonthDto[];

  @ApiProperty({
    description:
      'This financial year so far, from its start date (the period a report opens on), and the same stretch of last financial year',
    type: DashboardFinancialYearToDateDto,
  })
  financialYearToDate: DashboardFinancialYearToDateDto;

  @ApiProperty({ type: DashboardCashDto })
  cash: DashboardCashDto;

  @ApiProperty({ type: DashboardReceivablesDto })
  receivables: DashboardReceivablesDto;

  @ApiProperty({ type: DashboardPayablesDto })
  payables: DashboardPayablesDto;

  @ApiProperty({
    description:
      'Current VAT period, from the VAT quarter pattern (the month for monthly returns, the calendar quarter when no pattern is set)',
    type: DashboardVatDto,
  })
  vat: DashboardVatDto;

  @ApiProperty({
    description: 'Top expense accounts this month',
    type: [DashboardRankedAmountDto],
  })
  topExpenses: DashboardRankedAmountDto[];

  @ApiProperty({
    description: 'Top items by invoiced sales this quarter',
    type: [DashboardTopItemDto],
  })
  topItems: DashboardTopItemDto[];
}
