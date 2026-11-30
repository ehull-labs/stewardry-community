import { sumBy, difference } from 'lodash';
import { Knex } from 'knex';
import { ERRORS, SUPPORTED_EXPENSE_PAYMENT_ACCOUNT_TYPES } from '../constants';
import { ACCOUNT_ROOT_TYPE } from '@/constants/accounts';
import { Account } from '@/modules/Accounts/models/Account.model';
import { Injectable } from '@nestjs/common';
import { Expense } from '../models/Expense.model';
import { ServiceError } from '@/modules/Items/ServiceError';
import { CreateExpenseDto, EditExpenseDto } from '../dtos/Expense.dto';
import { isMileageClaim } from '../mileage/MileageFields';
import { isUseOfHomeClaim } from '../use-of-home/UseOfHomeFields';

@Injectable()
export class CommandExpenseValidator {
  /**
   * Validates expense categories not equals zero.
   * @param  {IExpenseCreateDTO | IExpenseEditDTO} expenseDTO
   * @throws {ServiceError}
   */
  public validateCategoriesNotEqualZero = (
    expenseDTO: CreateExpenseDto | EditExpenseDto,
  ) => {
    const totalAmount = sumBy(expenseDTO.categories, 'amount') || 0;

    if (totalAmount <= 0) {
      throw new ServiceError(ERRORS.TOTAL_AMOUNT_EQUALS_ZERO);
    }
  };

  /**
   * Retrieve expense accounts or throw error in case one of the given accounts
   * not found not the storage.
   * @param {number} expenseAccountsIds
   * @throws {ServiceError}
   * @returns {Promise<IAccount[]>}
   */
  public validateExpensesAccountsExistance(
    expenseAccounts: Account[],
    DTOAccountsIds: number[],
  ) {
    const storedExpenseAccountsIds = expenseAccounts.map((a: Account) => a.id);
    const notStoredAccountsIds = difference(
      DTOAccountsIds,
      storedExpenseAccountsIds,
    );
    if (notStoredAccountsIds.length > 0) {
      throw new ServiceError(ERRORS.SOME_ACCOUNTS_NOT_FOUND);
    }
  }

  /**
   * Validate expenses accounts type.
   * @param {Account[]} expensesAccounts
   * @throws {ServiceError}
   */
  public validateExpensesAccountsType = (expensesAccounts: Account[]) => {
    const invalidExpenseAccounts: number[] = [];

    expensesAccounts.forEach((expenseAccount) => {
      if (!expenseAccount.isRootType(ACCOUNT_ROOT_TYPE.EXPENSE)) {
        invalidExpenseAccounts.push(expenseAccount.id);
      }
    });
    if (invalidExpenseAccounts.length > 0) {
      throw new ServiceError(ERRORS.EXPENSES_ACCOUNT_HAS_INVALID_TYPE);
    }
  };

  /**
   * Validates payment account type in case has invalid type throws errors.
   * @param {Account} paymentAccount
   * @throws {ServiceError}
   */
  public validatePaymentAccountType = (paymentAccount: Account) => {
    if (
      !paymentAccount.isAccountType(SUPPORTED_EXPENSE_PAYMENT_ACCOUNT_TYPES)
    ) {
      throw new ServiceError(ERRORS.PAYMENT_ACCOUNT_HAS_INVALID_TYPE);
    }
  };

  /**
   * Validates the expense has not associated landed cost
   * references to the given expense.
   * @param {number} expenseId
   * @param {Knex.Transaction} trx
   */
  public async validateNoAssociatedLandedCost(
    _expenseId: number,
    _trx?: Knex.Transaction,
  ) {
    // const { BillLandedCost } = this.tenancy.models(tenantId);
    // const associatedLandedCosts = await BillLandedCost.query()
    //   .where('fromTransactionType', 'Expense')
    //   .where('fromTransactionId', expenseId);
    // if (associatedLandedCosts.length > 0) {
    //   throw new ServiceError(ERRORS.EXPENSE_HAS_ASSOCIATED_LANDED_COST);
    // }
  }

  /**
   * Validates expenses is not already published before.
   * @param {IExpense} expense
   */
  public validateExpenseIsNotPublished(expense: Expense) {
    if (expense.publishedAt) {
      throw new ServiceError(ERRORS.EXPENSE_ALREADY_PUBLISHED);
    }
  }

  /**
   * A mileage claim keeps the miles counted towards the 10,000-mile
   * threshold, so it changes only through the mileage dialog.
   * @param {Expense} expense - The stored expense, with its categories.
   * @throws {ServiceError}
   */
  public validateExpenseIsNotMileageClaim(expense: Expense) {
    if (isMileageClaim(expense.categories ?? [])) {
      throw new ServiceError(
        ERRORS.EXPENSE_IS_MILEAGE_CLAIM,
        'This expense is a mileage claim: change it through the mileage dialog.',
      );
    }
  }

  /**
   * A use of home claim keeps the hours and the flat amount they give
   * together, so it changes only through the use of home dialog.
   * @param {Expense} expense - The stored expense.
   * @throws {ServiceError}
   */
  public validateExpenseIsNotUseOfHomeClaim(expense: Expense) {
    if (isUseOfHomeClaim(expense)) {
      throw new ServiceError(
        ERRORS.EXPENSE_IS_USE_OF_HOME_CLAIM,
        'This expense is a use of home claim: change it through the use of home dialog.',
      );
    }
  }
}
