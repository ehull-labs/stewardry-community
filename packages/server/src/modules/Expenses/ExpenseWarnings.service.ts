import { Inject, Injectable } from '@nestjs/common';
import * as moment from 'moment';
import { Account } from '@/modules/Accounts/models/Account.model';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { Expense } from './models/Expense.model';
import { ExpenseWarningDto } from './dtos/ExpenseResponse.dto';
import { EXPENSE_WARNINGS } from './constants';
import {
  USE_OF_HOME_TAX_CATEGORY,
  UseOfHomeExpenseService,
} from './use-of-home/UseOfHomeExpense.service';
import { isUseOfHomeClaim } from './use-of-home/UseOfHomeFields';

/**
 * The warnings a saved expense comes back with: it was saved, but the user
 * should look again. Each is a stable type with its payload; the webapp
 * words it.
 */
@Injectable()
export class ExpenseWarningsService {
  constructor(
    private readonly useOfHomeExpenseService: UseOfHomeExpenseService,

    @Inject(Account.name)
    private readonly accountModel: TenantModelProxy<typeof Account>,
  ) {}

  /**
   * The saved expense, with its warnings when there are any.
   * @param {Expense} expense
   * @returns {Promise<Expense & { warnings?: ExpenseWarningDto[] }>}
   */
  public async withWarnings(
    expense: Expense,
  ): Promise<Expense & { warnings?: ExpenseWarningDto[] }> {
    const warnings = await this.useOfHomeWarnings(expense);
    return warnings.length > 0 ? Object.assign(expense, { warnings }) : expense;
  }

  /**
   * An ordinary expense that posts to a use of home account in a month that
   * already has a flat-rate claim: HMRC expects one method or the other.
   * @param {Expense} expense
   * @returns {Promise<ExpenseWarningDto[]>}
   */
  private async useOfHomeWarnings(
    expense: Expense,
  ): Promise<ExpenseWarningDto[]> {
    if (isUseOfHomeClaim(expense)) return [];

    const accountIds = (expense.categories ?? []).map(
      (c) => c.expenseAccountId,
    );
    if (accountIds.length === 0) return [];

    const useOfHomeAccounts = await this.accountModel()
      .query()
      .whereIn('id', accountIds)
      .where('tax_category', USE_OF_HOME_TAX_CATEGORY);
    if (useOfHomeAccounts.length === 0) return [];

    const month =
      expense.paymentDate instanceof Date
        ? moment(expense.paymentDate).format('YYYY-MM')
        : String(expense.paymentDate).slice(0, 7);
    const existing = await this.useOfHomeExpenseService.claimForMonth(month);
    if (!existing) return [];

    return [
      {
        type: EXPENSE_WARNINGS.USE_OF_HOME_ALREADY_CLAIMED,
        payload: { expenseId: existing.id, month },
      },
    ];
  }
}
