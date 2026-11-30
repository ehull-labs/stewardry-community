import { Inject, Injectable } from '@nestjs/common';
import * as moment from 'moment';
import { Account } from '@/modules/Accounts/models/Account.model';
import { AccountTransaction } from '@/modules/Accounts/models/AccountTransaction.model';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { AccountingBasis } from '@/common/types/AccountingBasis';
import { taxCategoryKindForAccountType } from '@/modules/SelfAssessment/TaxCategories';
import {
  SelfEmploymentAccount,
  SelfEmploymentLedgerRow,
} from './SelfEmploymentSummary';

/**
 * Reads the income and expense accounts and their ledger rows behind a
 * self-employment summary, on one accounting basis.
 */
@Injectable()
export class SelfEmploymentSummaryRepository {
  constructor(
    @Inject(Account.name)
    private readonly accountModel: TenantModelProxy<typeof Account>,
    @Inject(AccountTransaction.name)
    private readonly accountTransactionModel: TenantModelProxy<
      typeof AccountTransaction
    >,
  ) {}

  /**
   * The organisation's income and expense accounts.
   * @returns {Promise<SelfEmploymentAccount[]>}
   */
  public async incomeAndExpenseAccounts(): Promise<SelfEmploymentAccount[]> {
    const accounts = await this.accountModel().query();

    return accounts
      .filter((account) => taxCategoryKindForAccountType(account.accountType))
      .map((account) => ({
        id: account.id,
        name: account.name,
        code: account.code,
        accountType: account.accountType,
        taxCategory: account.taxCategory ?? null,
        disallowable: Boolean(account.disallowable),
        businessUsePercent: account.businessUsePercent ?? 100,
        parentAccountId: account.parentAccountId ?? null,
      }));
  }

  /**
   * The ledger rows posted to the given accounts in the period, both ends
   * included, on the given basis.
   * @param {number[]} accountIds
   * @param {string} fromDate - `YYYY-MM-DD`
   * @param {string} toDate - `YYYY-MM-DD`
   * @param {AccountingBasis} basis
   * @returns {Promise<SelfEmploymentLedgerRow[]>}
   */
  public async ledgerRows(
    accountIds: number[],
    fromDate: string,
    toDate: string,
    basis: AccountingBasis,
  ): Promise<SelfEmploymentLedgerRow[]> {
    if (accountIds.length === 0) return [];

    const rows = await this.accountTransactionModel()
      .query()
      .whereIn('accountId', accountIds)
      .where('date', '>=', fromDate)
      .where('date', '<=', toDate)
      .modify('filterByBasis', basis)
      .orderBy('id');

    return rows.map((row) => ({
      id: row.id,
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      date: moment(row.date).format('YYYY-MM-DD'),
      accountId: row.accountId,
      debit: row.debit,
      credit: row.credit,
    }));
  }
}
