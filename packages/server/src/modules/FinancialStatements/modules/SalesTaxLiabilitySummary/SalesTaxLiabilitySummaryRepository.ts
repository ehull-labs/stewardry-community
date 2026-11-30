import { ACCOUNT_TYPE } from '@/constants/accounts';
import {
  SalesTaxLiabilitySummaryPayableById,
  SalesTaxLiabilitySummarySalesById,
} from './SalesTaxLiability.types';
import { Inject, Injectable, Scope } from '@nestjs/common';
import { keyBy } from 'lodash';
import { TaxRateModel } from '@/modules/TaxRates/models/TaxRate.model';
import { AccountTransaction } from '@/modules/Accounts/models/AccountTransaction.model';
import { Account } from '@/modules/Accounts/models/Account.model';
import { ModelObject } from 'objection';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { SalesTaxLiabilitySummaryQuery } from './SalesTaxLiability.types';

@Injectable({ scope: Scope.TRANSIENT })
export class SalesTaxLiabilitySummaryRepository {
  @Inject(TaxRateModel.name)
  private readonly taxRateModel: TenantModelProxy<typeof TaxRateModel>;

  @Inject(AccountTransaction.name)
  private readonly accountTransactionModel: TenantModelProxy<
    typeof AccountTransaction
  >;

  @Inject(Account.name)
  private readonly accountModel: TenantModelProxy<typeof Account>;

  /**
   * @param {SalesTaxLiabilitySummarySalesById}
   */
  accountTransactionsByTaxRateId: SalesTaxLiabilitySummarySalesById;

  /**
   * @param {SalesTaxLiabilitySummaryPayableById}
   */
  taxesPayableByTaxRateId: SalesTaxLiabilitySummaryPayableById;

  /**
   * @param {Array<ModelObject<TaxRateModel>>}
   */
  taxRates: Array<ModelObject<TaxRateModel>>;

  /**
   * The date range the tax entries are summed over. Either end may be open.
   */
  private dateRange: Pick<
    SalesTaxLiabilitySummaryQuery,
    'fromDate' | 'toDate'
  > = { fromDate: null, toDate: null };

  /**
   * The basis the tax entries are read on.
   */
  private basis: SalesTaxLiabilitySummaryQuery['basis'] = 'accrual';

  /**
   * Load data.
   * @param {Partial<SalesTaxLiabilitySummaryQuery>} query - Date range to load.
   */
  async load(query: Partial<SalesTaxLiabilitySummaryQuery> = {}) {
    this.basis = query.basis === 'cash' ? 'cash' : 'accrual';
    this.dateRange = {
      fromDate: query.fromDate ?? null,
      toDate: query.toDate ?? null,
    };
    await this.initTaxRates();
    await this.initTaxesPayableByTaxRateId();
    await this.initAccountTransactionsByTaxRateId();
  }

  /**
   * Initialize tax rates.
   */
  async initTaxRates() {
    const taxRates = await this.getTaxRates();
    this.taxRates = taxRates;
  }

  /**
   * Initialize account transactions by tax rate id.
   */
  async initAccountTransactionsByTaxRateId() {
    const transactionsByTaxRateId = await this.taxesSalesSumGroupedByRateId();

    this.accountTransactionsByTaxRateId = transactionsByTaxRateId;
  }

  /**
   * Initialize taxes payable by tax rate id.
   */
  async initTaxesPayableByTaxRateId() {
    const payableTaxes = await this.getTaxesPayableSumGroupedByRateId();

    this.taxesPayableByTaxRateId = payableTaxes;
  }

  /**
   * Narrows account transactions to the loaded date range.
   */
  private filterByDateRange = (query) => {
    const { fromDate, toDate } = this.dateRange;

    if (fromDate) query.where('date', '>=', fromDate);
    if (toDate) query.where('date', '<=', toDate);

    // On cash basis, VAT is counted on the payments, as the cash scheme does.
    query.modify('filterByBasis', this.basis);
  };

  /**
   * Retrieve tax rates.
   * @param {number} tenantId
   * @returns {Promise<TaxRate[]>}
   */
  public getTaxRates = () => {
    return this.taxRateModel().query().orderBy('name', 'desc');
  };

  /**
   * Retrieve taxes payable sum grouped by tax rate id.
   * @returns {Promise<SalesTaxLiabilitySummaryPayableById>}
   */
  public async getTaxesPayableSumGroupedByRateId(): Promise<SalesTaxLiabilitySummaryPayableById> {
    // Retrieves tax payable accounts.
    const taxPayableAccounts = await this.accountModel()
      .query()
      .whereIn('accountType', [ACCOUNT_TYPE.TAX_PAYABLE]);

    const payableAccountsIds = taxPayableAccounts.map((account) => account.id);

    const groupedTaxesById = await this.accountTransactionModel()
      .query()
      .whereIn('account_id', payableAccountsIds)
      .whereNot('tax_rate_id', null)
      .modify(this.filterByDateRange)
      .groupBy('tax_rate_id')
      .select(['tax_rate_id'])
      .sum('credit as credit')
      .sum('debit as debit');

    return keyBy(groupedTaxesById, 'taxRateId');
  }

  /**
   * Retrieve taxes sales sum grouped by tax rate id.
   * @returns {Promise<SalesTaxLiabilitySummarySalesById>}
   */
  public taxesSalesSumGroupedByRateId =
    async (): Promise<SalesTaxLiabilitySummarySalesById> => {
      const incomeAccounts = await this.accountModel()
        .query()
        .whereIn('accountType', [
          ACCOUNT_TYPE.INCOME,
          ACCOUNT_TYPE.OTHER_INCOME,
        ]);
      const incomeAccountsIds = incomeAccounts.map((account) => account.id);

      const groupedTaxesById = await this.accountTransactionModel()
        .query()
        .whereIn('account_id', incomeAccountsIds)
        .whereNot('tax_rate_id', null)
        .modify(this.filterByDateRange)
        .groupBy('tax_rate_id')
        .select(['tax_rate_id'])
        .sum('credit as credit')
        .sum('debit as debit');

      return keyBy(groupedTaxesById, 'taxRateId');
    };
}
