import { Knex } from 'knex';
import { isEmpty } from 'lodash';
import { ModelObject } from 'objection';
import { Account } from '@/modules/Accounts/models/Account.model';
import { AccountTransaction } from '@/modules/Accounts/models/AccountTransaction.model';
import { Inject, Injectable, Scope } from '@nestjs/common';
import { ITrialBalanceSheetQuery } from './TrialBalanceSheet.types';
import { Ledger } from '@/modules/Ledger/Ledger';
import { AccountRepository } from '@/modules/Accounts/repositories/Account.repository';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';

@Injectable({ scope: Scope.TRANSIENT })
export class TrialBalanceSheetRepository {
  private query: ITrialBalanceSheetQuery;

  @Inject(Account.name)
  private accountModel: TenantModelProxy<typeof Account>;

  @Inject(AccountTransaction.name)
  private accountTransactionModel: TenantModelProxy<typeof AccountTransaction>;

  @Inject(AccountRepository)
  private accountRepository: AccountRepository;

  public accountsDepGraph: any;
  public accounts: Array<ModelObject<Account>>;

  /**
   * Total closing accounts ledger.
   * @param {Ledger}
   */
  public totalAccountsLedger: Ledger;

  /** Movement posted inside the reported period, as opposed to cumulative. */
  public periodAccountsLedger: Ledger;

  /**
   * Set query.
   * @param {ITrialBalanceSheetQuery} query
   */
  public setQuery(query: ITrialBalanceSheetQuery) {
    this.query = query;
  }

  /**
   * Async initialize.
   * @returns {Promise<void>}
   */
  public asyncInitialize = async () => {
    await this.initAccounts();
    await this.initAccountsClosingTotalLedger();
    await this.initAccountsPeriodLedger();
  };

  // ----------------------------
  // # Accounts
  // ----------------------------
  /**
   * Initialize accounts.
   * @returns {Promise<void>}
   */
  public initAccounts = async () => {
    const accounts = await this.getAccounts();
    const accountsDepGraph = await this.accountRepository.getDependencyGraph();

    this.accountsDepGraph = accountsDepGraph;
    this.accounts = accounts;
  };

  /**
   * Initialize all accounts closing total ledger.
   * @return {Promise<void>}
   */
  public initAccountsClosingTotalLedger = async (): Promise<void> => {
    const totalByAccounts = await this.closingAccountsTotal(this.query.toDate);

    this.totalAccountsLedger = Ledger.fromTransactions(totalByAccounts);
  };

  /**
   * Initialize the ledger of movement within the reported period.
   *
   * Separate from the closing ledger above, and deliberately so. A trial
   * balance states closing position, which is cumulative from inception and
   * ignores fromDate — that is conventional and correct, and a balance sheet
   * depends on it. But "what moved during this period" is a different
   * question with a different answer, and reading the cumulative figure as
   * though it answered it overstates every profit-and-loss line by all of the
   * preceding years.
   * @return {Promise<void>}
   */
  public initAccountsPeriodLedger = async (): Promise<void> => {
    const movementByAccounts = await this.periodAccountsTotal(
      this.query.fromDate,
      this.query.toDate,
    );

    this.periodAccountsLedger = Ledger.fromTransactions(movementByAccounts);
  };

  /**
   * Totals bounded at both ends: only what was posted inside the period.
   * @param {Date|string} fromDate
   * @param {Date|string} toDate
   */
  public periodAccountsTotal = async (
    fromDate: Date | string,
    toDate: Date | string,
  ) => {
    return this.accountTransactionModel()
      .query()
      .onBuild((query) => {
        query.sum('credit as credit');
        query.sum('debit as debit');
        query.groupBy('accountId');
        query.select(['accountId']);

        // Both bounds, which is the whole difference from closingAccountsTotal.
        query.modify('filterDateRange', fromDate, toDate);
        query.withGraphFetched('account');

        // @ts-expect-error -- the typings miss this
        this.commonFilterBranchesQuery(query);
        query.modify('filterByBasis', this.query.basis);
      });
  };

  /**
   * Retrieve accounts of the report.
   * @return {Promise<IAccount[]>}
   */
  private getAccounts = () => {
    return this.accountModel().query();
  };

  /**
   * Retrieve the opening balance transactions of the report.
   * @param {Date|string} openingDate -
   */
  public closingAccountsTotal = async (openingDate: Date | string) => {
    return this.accountTransactionModel()
      .query()
      .onBuild((query) => {
        query.sum('credit as credit');
        query.sum('debit as debit');
        query.groupBy('accountId');
        query.select(['accountId']);

        query.modify('filterDateRange', null, openingDate);
        query.withGraphFetched('account');

        // @ts-expect-error -- the typings miss this
        this.commonFilterBranchesQuery(query);
        query.modify('filterByBasis', this.query.basis);
      });
  };

  /**
   * Common branches filter query.
   * @param {Knex.QueryBuilder} query
   */
  private commonFilterBranchesQuery = (query: Knex.QueryBuilder) => {
    if (!isEmpty(this.query.branchesIds)) {
      // @ts-expect-error -- the typings miss this
      query.modify('filterByBranches', this.query.branchesIds);
    }
  };
}
