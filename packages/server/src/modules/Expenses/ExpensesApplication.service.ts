import { Injectable } from '@nestjs/common';
import { CreateExpense } from './commands/CreateExpense.service';
import { EditExpense } from './commands/EditExpense.service';
import { DeleteExpense } from './commands/DeleteExpense.service';
import { PublishExpense } from './commands/PublishExpense.service';
import { GetExpenseService } from './queries/GetExpense.service';
import { GetExpensesService } from './queries/GetExpenses.service';
import { CreateExpenseDto, EditExpenseDto } from './dtos/Expense.dto';
import { GetExpensesQueryDto } from './dtos/GetExpensesQuery.dto';
import { BulkDeleteExpensesService } from './BulkDeleteExpenses.service';
import { ValidateBulkDeleteExpensesService } from './ValidateBulkDeleteExpenses.service';
import { MileageExpenseService } from './mileage/MileageExpense.service';
import {
  CreateMileageExpenseDto,
  EditMileageExpenseDto,
  MileageQuoteQueryDto,
} from './mileage/MileageExpense.dto';
import { UseOfHomeExpenseService } from './use-of-home/UseOfHomeExpense.service';
import {
  CreateUseOfHomeExpenseDto,
  EditUseOfHomeExpenseDto,
  UseOfHomeQuoteQueryDto,
} from './use-of-home/UseOfHomeExpense.dto';
import { ExpenseWarningsService } from './ExpenseWarnings.service';

@Injectable()
export class ExpensesApplication {
  constructor(
    private readonly createExpenseService: CreateExpense,
    private readonly editExpenseService: EditExpense,
    private readonly deleteExpenseService: DeleteExpense,
    private readonly publishExpenseService: PublishExpense,
    private readonly getExpenseService: GetExpenseService,
    private readonly getExpensesService: GetExpensesService,
    private readonly bulkDeleteExpensesService: BulkDeleteExpensesService,
    private readonly validateBulkDeleteExpensesService: ValidateBulkDeleteExpensesService,
    private readonly mileageExpenseService: MileageExpenseService,
    private readonly useOfHomeExpenseService: UseOfHomeExpenseService,
    private readonly expenseWarnings: ExpenseWarningsService,
  ) {}

  /**
   * Works out the flat-rate mileage allowance for a journey.
   * @param {MileageQuoteQueryDto} query
   */
  public quoteMileage(query: MileageQuoteQueryDto) {
    return this.mileageExpenseService.quote(query);
  }

  /**
   * Records a journey as a flat-rate mileage expense.
   * @param {CreateMileageExpenseDto} dto
   * @returns {Promise<Expense>}
   */
  public createMileageExpense(dto: CreateMileageExpenseDto) {
    return this.mileageExpenseService.create(dto);
  }

  /**
   * Changes a mileage claim, working its amount out again.
   * @param {number} expenseId
   * @param {EditMileageExpenseDto} dto
   */
  public editMileageExpense(expenseId: number, dto: EditMileageExpenseDto) {
    return this.mileageExpenseService.edit(expenseId, dto);
  }

  /**
   * Works out the flat-rate use of home amount for a month.
   * @param {UseOfHomeQuoteQueryDto} query
   */
  public quoteUseOfHome(query: UseOfHomeQuoteQueryDto) {
    return this.useOfHomeExpenseService.quote(query);
  }

  /**
   * Claims a month's use of home at the flat rate.
   * @param {CreateUseOfHomeExpenseDto} dto
   */
  public createUseOfHomeExpense(dto: CreateUseOfHomeExpenseDto) {
    return this.useOfHomeExpenseService.create(dto);
  }

  /**
   * Changes a use of home claim.
   * @param {number} expenseId
   * @param {EditUseOfHomeExpenseDto} dto
   */
  public editUseOfHomeExpense(expenseId: number, dto: EditUseOfHomeExpenseDto) {
    return this.useOfHomeExpenseService.edit(expenseId, dto);
  }

  /**
   * Create a new expense transaction, with any warnings about it.
   * @param {CreateExpenseDto} expenseDTO
   */
  public async createExpense(expenseDTO: CreateExpenseDto) {
    const expense = await this.createExpenseService.newExpense(expenseDTO);
    return this.expenseWarnings.withWarnings(expense);
  }

  /**
   * Edits the given expense transaction, with any warnings about it.
   * @param {number} expenseId - Expense id.
   * @param {EditExpenseDto} expenseDTO
   */
  public async editExpense(expenseId: number, expenseDTO: EditExpenseDto) {
    const expense = await this.editExpenseService.editExpense(
      expenseId,
      expenseDTO,
    );
    return this.expenseWarnings.withWarnings(expense);
  }

  /**
   * Deletes the given expense.
   * @param {number} expenseId - Expense id.
   * @returns {Promise<void>}
   */
  public deleteExpense(expenseId: number) {
    return this.deleteExpenseService.deleteExpense(expenseId);
  }

  /**
   * Deletes expenses in bulk.
   * @param {number[]} expenseIds - Expense ids.
   */
  public bulkDeleteExpenses(
    expenseIds: number[],
    options?: { skipUndeletable?: boolean },
  ) {
    return this.bulkDeleteExpensesService.bulkDeleteExpenses(
      expenseIds,
      options,
    );
  }

  /**
   * Validates which expenses can be deleted.
   * @param {number[]} expenseIds - Expense ids.
   */
  public validateBulkDeleteExpenses(expenseIds: number[]) {
    return this.validateBulkDeleteExpensesService.validateBulkDeleteExpenses(
      expenseIds,
    );
  }

  /**
   * Publishes the given expense.
   * @param {number} expenseId - Expense id.
   * @returns {Promise<void>}
   */
  public publishExpense(expenseId: number) {
    return this.publishExpenseService.publishExpense(expenseId);
  }

  /**
   * Retrieve the given expense details.
   * @param {number} expenseId -Expense id.
   * @return {Promise<Expense>}
   */
  public getExpense(expenseId: number) {
    return this.getExpenseService.getExpense(expenseId);
  }

  /**
   * Retrieve expenses paginated list.
   * @param  {GetExpensesQueryDto} filterDTO
   */
  public getExpenses(filterDTO: GetExpensesQueryDto) {
    return this.getExpensesService.getExpensesList(filterDTO);
  }
}
