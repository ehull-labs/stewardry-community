import { Inject, Injectable } from '@nestjs/common';
import * as moment from 'moment';
import { groupBy, sumBy } from 'lodash';
import { ACCOUNT_TYPE } from '@/constants/accounts';
import { TenantModelProxy } from '../System/models/TenantBaseModel';
import { TenancyContext } from '../Tenancy/TenancyContext.service';
import { Account } from '../Accounts/models/Account.model';
import { AccountTransaction } from '../Accounts/models/AccountTransaction.model';
import { AccountingBasisService } from '../FinancialStatements/common/AccountingBasisService';
import { ReportPeriodService } from '../FinancialStatements/common/ReportPeriodService';
import { DateRange } from '../Organization/FinancialYearStart';
import { AccountingBasis } from '@/common/types/AccountingBasis';
import { SaleInvoice } from '../SaleInvoices/models/SaleInvoice';
import { Bill } from '../Bills/models/Bill';
import { ItemEntry } from '../TransactionItemEntry/models/ItemEntry';
import { Item } from '../Items/models/Item';
import {
  IDashboardPeriodTotals,
  IDashboardSummary,
} from './DashboardSummary.types';
import {
  CASH_ACCOUNT_TYPES,
  EXPENSE_ACCOUNT_TYPES,
  INCOME_ACCOUNT_TYPES,
  buildAging,
  buildDailyBalances,
  buildForecast,
  buildMonthlySeries,
  fiscalYearStartMonth,
  getOverdueDays,
  getVatPeriod,
  roundMoney,
  sameStretchOfLastFinancialYear,
  sumProfitLoss,
  topN,
} from './DashboardSummary.utils';

const DATE_FORMAT = 'YYYY-MM-DD';
const MONTHS = 24;
const CASH_HISTORY_DAYS = 60;
const FORECAST_DAYS = 30;
const BILLS_DUE_SOON_DAYS = 7;
const LIST_SIZE = 5;

@Injectable()
export class DashboardSummaryService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly accountingBasisService: AccountingBasisService,
    private readonly reportPeriodService: ReportPeriodService,

    @Inject(Account.name)
    private readonly accountModel: TenantModelProxy<typeof Account>,

    @Inject(AccountTransaction.name)
    private readonly accountTransactionModel: TenantModelProxy<
      typeof AccountTransaction
    >,

    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,

    @Inject(Bill.name)
    private readonly billModel: TenantModelProxy<typeof Bill>,

    @Inject(ItemEntry.name)
    private readonly itemEntryModel: TenantModelProxy<typeof ItemEntry>,

    @Inject(Item.name)
    private readonly itemModel: TenantModelProxy<typeof Item>,
  ) {}

  /**
   * Home dashboard figures, all in the organization's base currency.
   */
  public getSummary = async (): Promise<IDashboardSummary> => {
    const asOf = moment().startOf('day');
    const metadata = await this.tenancyContext.getTenantMetadata();
    const accounts = await this.accountModel().query();

    const idsOfTypes = (types: string[]) =>
      accounts.filter((a) => types.includes(a.accountType)).map((a) => a.id);
    const accountTypes = new Map(accounts.map((a) => [a.id, a.accountType]));
    const cashAccounts = accounts.filter(
      (a) => CASH_ACCOUNT_TYPES.includes(a.accountType) && a.active,
    );
    const vatPeriod = getVatPeriod(asOf, metadata?.vatQuarterPattern);
    const profitLossAccountsIds = idsOfTypes([
      ...INCOME_ACCOUNT_TYPES,
      ...EXPENSE_ACCOUNT_TYPES,
    ]);
    // The year is the one a report opens on, from the real start date.
    const yearToDate = await this.reportPeriodService.defaultPeriod();
    const lastYearToDate = sameStretchOfLastFinancialYear(
      {
        fiscalYear: metadata?.fiscalYear,
        fiscalYearStartDay: metadata?.fiscalYearStartDay,
      },
      yearToDate,
    );

    const [
      monthlyRows,
      cash,
      receivables,
      payables,
      vatTax,
      topItems,
      thisYearTotals,
      lastYearTotals,
    ] = await Promise.all([
      this.getMonthlyProfitLossRows(profitLossAccountsIds, asOf),
      this.getCashHistory(idsOfTypes(CASH_ACCOUNT_TYPES), asOf),
      this.getReceivables(asOf),
      this.getPayables(asOf),
      this.getVatTax(
        idsOfTypes([ACCOUNT_TYPE.TAX_PAYABLE]),
        vatPeriod.fromDate,
        vatPeriod.toDate,
      ),
      this.getTopItems(
        asOf.clone().startOf('quarter').format(DATE_FORMAT),
        asOf.format(DATE_FORMAT),
      ),
      this.getProfitLossTotals(profitLossAccountsIds, accountTypes, yearToDate),
      this.getProfitLossTotals(
        profitLossAccountsIds,
        accountTypes,
        lastYearToDate,
      ),
    ]);

    const months = buildMonthlySeries(monthlyRows, accountTypes, asOf, MONTHS);
    // Box 6 covers the months of the VAT period: one, or three for a quarter.
    const salesExcludingTax = sumBy(
      months.filter(
        (m) =>
          m.month >= vatPeriod.fromDate.slice(0, 7) &&
          m.month <= vatPeriod.toDate.slice(0, 7),
      ),
      'income',
    );
    const forecast = buildForecast(
      cash.balance,
      [
        ...receivables.upcoming.map((d) => ({
          date: d.dueDate,
          amount: d.amount,
        })),
        ...payables.upcoming.map((d) => ({
          date: d.dueDate,
          amount: -d.amount,
        })),
      ],
      asOf,
      FORECAST_DAYS,
    );

    return {
      asOfDate: asOf.format(DATE_FORMAT),
      currencyCode: metadata?.baseCurrency,
      fiscalYearStartMonth: fiscalYearStartMonth(metadata?.fiscalYear),
      fiscalYearStartDay: metadata?.fiscalYearStartDay ?? 1,
      months,
      financialYearToDate: {
        ...yearToDate,
        ...thisYearTotals,
        previous: { ...lastYearToDate, ...lastYearTotals },
      },
      cash: {
        balance: cash.balance,
        uncategorizedCount: sumBy(cashAccounts, this.uncategorizedCount),
        history: cash.history,
        forecast,
        accounts: cashAccounts.map((account) => ({
          id: account.id,
          name: account.name,
          code: account.code,
          accountType: account.accountType,
          currencyCode: account.currencyCode,
          balance: roundMoney(account.amount || 0),
          uncategorizedCount: this.uncategorizedCount(account),
        })),
      },
      receivables: {
        total: receivables.total,
        count: receivables.count,
        aging: receivables.aging,
        overdueCount: receivables.overdueCount,
        overdueAmount: receivables.overdueAmount,
        overdueInvoices: receivables.overdueInvoices,
        draftCount: receivables.draftCount,
      },
      payables: {
        total: payables.total,
        count: payables.count,
        aging: payables.aging,
        dueSoonCount: payables.dueSoonCount,
        dueSoonAmount: payables.dueSoonAmount,
      },
      vat: {
        ...vatPeriod,
        ...vatTax,
        salesExcludingTax: roundMoney(salesExcludingTax),
      },
      topExpenses: this.getTopExpenses(monthlyRows, accounts, asOf),
      topItems,
    };
  };

  /**
   * The `uncategorized_transactions` counter column isn't declared on the
   * Account model, but it comes back on the row.
   */
  private uncategorizedCount = (account: Account) =>
    Number((account as any).uncategorizedTransactions) || 0;

  /**
   * Per-account, per-month credit/debit sums over the P&L accounts.
   */
  private async getMonthlyProfitLossRows(
    accountsIds: number[],
    asOf: moment.Moment,
  ) {
    if (accountsIds.length === 0) return [];

    const fromDate = asOf
      .clone()
      .startOf('month')
      .subtract(MONTHS - 1, 'months');

    // Profit is read on the organisation's basis, as its reports open on.
    const basis = await this.accountingBasisService.getOrganizationBasis();

    const rows = await this.accountTransactionModel()
      .query()
      .modify('filterAccounts', accountsIds)
      .modify('filterByBasis', basis)
      .modify('filterDateRange', fromDate, asOf)
      .modify('groupByDateFormat', 'month')
      .modify('sumationCreditDebit');

    return rows.map((row: any) => ({
      date: row.date,
      accountId: row.accountId,
      credit: Number(row.credit) || 0,
      debit: Number(row.debit) || 0,
    }));
  }

  /**
   * Income, expenses and net profit dated within the period, both days
   * included, on the organisation's basis.
   */
  private async getProfitLossTotals(
    accountsIds: number[],
    accountTypes: Map<number, string>,
    period: DateRange,
  ): Promise<IDashboardPeriodTotals> {
    if (accountsIds.length === 0) {
      return { income: 0, expenses: 0, netProfit: 0 };
    }
    const basis = await this.accountingBasisService.getOrganizationBasis();
    const rows = await this.accountTransactionModel()
      .query()
      .modify('filterAccounts', accountsIds)
      .modify('filterByBasis', basis)
      .modify('filterDateRange', period.fromDate, period.toDate)
      .modify('sumationCreditDebit');

    return sumProfitLoss(
      rows.map((row: any) => ({
        accountId: row.accountId,
        credit: Number(row.credit) || 0,
        debit: Number(row.debit) || 0,
      })),
      accountTypes,
    );
  }

  /**
   * Combined bank and cash balance today, and its daily history.
   */
  private async getCashHistory(accountsIds: number[], asOf: moment.Moment) {
    const firstDay = asOf.clone().subtract(CASH_HISTORY_DAYS - 1, 'days');

    if (accountsIds.length === 0) {
      return {
        balance: 0,
        history: buildDailyBalances(0, new Map(), asOf, CASH_HISTORY_DAYS),
      };
    }
    const [opening, daily] = await Promise.all([
      this.accountTransactionModel()
        .query()
        .modify('filterAccounts', accountsIds)
        .modify('filterByBasis', AccountingBasis.Accrual)
        .modify('filterDateRange', null, firstDay.clone().subtract(1, 'day'))
        .modify('creditDebitSummation')
        .first(),
      this.accountTransactionModel()
        .query()
        .modify('filterAccounts', accountsIds)
        .modify('filterByBasis', AccountingBasis.Accrual)
        .modify('filterDateRange', firstDay, asOf)
        .modify('groupByDateFormat', 'day')
        .modify('creditDebitSummation'),
    ]);
    const openingBalance =
      (Number(opening?.debit) || 0) - (Number(opening?.credit) || 0);
    const movements = new Map<string, number>(
      daily.map((row: any) => [
        row.date,
        (Number(row.debit) || 0) - (Number(row.credit) || 0),
      ]),
    );
    const history = buildDailyBalances(
      openingBalance,
      movements,
      asOf,
      CASH_HISTORY_DAYS,
    );
    return { balance: history[history.length - 1].balance, history };
  }

  /**
   * Unpaid delivered invoices, in base currency.
   */
  private async getReceivables(asOf: moment.Moment) {
    const [invoices, draftCount] = await Promise.all([
      this.saleInvoiceModel()
        .query()
        .modify('delivered')
        .modify('dueInvoices')
        .withGraphFetched('customer'),
      this.saleInvoiceModel().query().modify('draft').resultSize(),
    ]);
    const documents = invoices
      .map((invoice) => ({
        invoice,
        dueDate: invoice.dueDate,
        amount: invoice.dueAmount * (invoice.exchangeRate || 1),
        overdueDays: getOverdueDays(invoice.dueDate, asOf),
      }))
      .filter((d) => d.amount > 0);

    const overdue = documents
      .filter((d) => d.overdueDays > 0)
      .sort((a, b) => b.overdueDays - a.overdueDays);

    return {
      total: roundMoney(sumBy(documents, 'amount')),
      count: documents.length,
      aging: buildAging(documents, asOf),
      overdueCount: overdue.length,
      overdueAmount: roundMoney(sumBy(overdue, 'amount')),
      overdueInvoices: overdue.slice(0, LIST_SIZE).map((d) => ({
        id: d.invoice.id,
        invoiceNo: d.invoice.invoiceNo,
        customerName: d.invoice.customer?.displayName,
        dueDate: moment(d.dueDate).format(DATE_FORMAT),
        dueAmount: roundMoney(d.amount),
        overdueDays: d.overdueDays,
      })),
      draftCount,
      upcoming: this.dueWithin(documents, asOf, FORECAST_DAYS),
    };
  }

  /**
   * Unpaid open bills, in base currency.
   */
  private async getPayables(asOf: moment.Moment) {
    const bills = await this.billModel()
      .query()
      .modify('opened')
      .modify('dueBills');

    const documents = bills
      .map((bill) => ({
        dueDate: bill.dueDate,
        amount: bill.dueAmount * (bill.exchangeRate || 1),
      }))
      .filter((d) => d.amount > 0);
    const dueSoon = this.dueWithin(documents, asOf, BILLS_DUE_SOON_DAYS, true);

    return {
      total: roundMoney(sumBy(documents, 'amount')),
      count: documents.length,
      aging: buildAging(documents, asOf),
      dueSoonCount: dueSoon.length,
      dueSoonAmount: roundMoney(sumBy(dueSoon, 'amount')),
      upcoming: this.dueWithin(documents, asOf, FORECAST_DAYS),
    };
  }

  /**
   * Documents falling due after today (or from today, when `includeToday`)
   * and within `days` days.
   */
  private dueWithin<T extends { dueDate: moment.MomentInput }>(
    documents: T[],
    asOf: moment.Moment,
    days: number,
    includeToday = false,
  ) {
    return documents.filter((d) => {
      const overdueDays = getOverdueDays(d.dueDate, asOf);
      return (
        overdueDays >= -days &&
        (includeToday ? overdueDays <= 0 : overdueDays < 0)
      );
    });
  }

  /**
   * VAT on sales and on purchases posted to tax-payable accounts in the period.
   * Only invoices and bills write tax lines to the ledger.
   */
  private async getVatTax(
    accountsIds: number[],
    fromDate: string,
    toDate: string,
  ) {
    const empty = { outputTax: 0, inputTax: 0, netTax: 0, hasActivity: false };
    if (accountsIds.length === 0) return empty;

    const rows = await this.accountTransactionModel()
      .query()
      .modify('filterAccounts', accountsIds)
      .modify('filterDateRange', fromDate, toDate)
      .modify('filterTransactionTypes', ['SaleInvoice', 'Bill'])
      .whereNotNull('tax_rate_id')
      .select('referenceType')
      .modify('creditDebitSummation')
      .groupBy('reference_type');

    if (rows.length === 0) return empty;

    const byType = groupBy(rows, 'referenceType');
    const sales = byType.SaleInvoice?.[0] as any;
    const purchases = byType.Bill?.[0] as any;
    const outputTax =
      (Number(sales?.credit) || 0) - (Number(sales?.debit) || 0);
    const inputTax =
      (Number(purchases?.debit) || 0) - (Number(purchases?.credit) || 0);

    return {
      outputTax: roundMoney(outputTax),
      inputTax: roundMoney(inputTax),
      netTax: roundMoney(outputTax - inputTax),
      hasActivity: true,
    };
  }

  /**
   * Expense accounts with the most spend in the current month.
   */
  private getTopExpenses(
    rows: Awaited<
      ReturnType<DashboardSummaryService['getMonthlyProfitLossRows']>
    >,
    accounts: Account[],
    asOf: moment.Moment,
  ) {
    const month = asOf.format('YYYY-MM');
    const byId = new Map(accounts.map((a) => [a.id, a]));

    return topN(
      rows
        .filter(
          (row) =>
            row.date === month &&
            EXPENSE_ACCOUNT_TYPES.includes(
              byId.get(row.accountId)?.accountType,
            ),
        )
        .map((row) => ({
          id: row.accountId,
          name: byId.get(row.accountId).name,
          amount: row.debit - row.credit,
        })),
      LIST_SIZE,
    );
  }

  /**
   * Items with the highest invoiced sales (excluding tax, after line
   * discounts) on invoices delivered in the period.
   */
  private async getTopItems(fromDate: string, toDate: string) {
    const invoices = await this.saleInvoiceModel()
      .query()
      .modify('delivered')
      .modify('filterDateRange', fromDate, toDate)
      .select('id', 'exchangeRate');

    if (invoices.length === 0) return [];

    const rates = new Map(
      invoices.map((invoice) => [
        String(invoice.id),
        invoice.exchangeRate || 1,
      ]),
    );
    const entries = await this.itemEntryModel()
      .query()
      .where('reference_type', 'SaleInvoice')
      .whereIn('reference_id', Array.from(rates.keys()));

    const totals = new Map<number, { amount: number; quantity: number }>();
    entries.forEach((entry) => {
      if (!entry.itemId) return;
      const total = totals.get(entry.itemId) || { amount: 0, quantity: 0 };
      total.amount +=
        entry.totalExcludingTax * rates.get(String(entry.referenceId));
      total.quantity += entry.quantity;
      totals.set(entry.itemId, total);
    });
    const ranked = topN(
      Array.from(totals.entries()).map(([id, t]) => ({ id, ...t, name: '' })),
      LIST_SIZE,
    );
    if (ranked.length === 0) return [];

    const items = await this.itemModel()
      .query()
      .whereIn(
        'id',
        ranked.map((r) => r.id),
      )
      .select('id', 'name');
    const names = new Map(items.map((item) => [item.id, item.name]));

    return ranked.map((r) => ({ ...r, name: names.get(r.id) }));
  }
}
