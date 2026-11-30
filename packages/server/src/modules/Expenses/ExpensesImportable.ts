import { Knex } from 'knex';
import { Injectable } from '@nestjs/common';
import { Importable } from '../Import/Importable';
import { ERRORS, ExpensesSampleData } from './constants';
import { CreateExpense } from './commands/CreateExpense.service';
import { CreateExpenseDto } from './dtos/Expense.dto';
import { ImportableService } from '../Import/decorators/Import.decorator';
import { Expense } from './models/Expense.model';
import { hasMileageFields } from './mileage/MileageFields';
import { hasUseOfHomeFields } from './use-of-home/UseOfHomeFields';
import { ServiceError } from '../Items/ServiceError';

@Injectable()
@ImportableService({ name: Expense.name })
export class ExpensesImportable extends Importable {
  constructor(private readonly createExpenseService: CreateExpense) {
    super();
  }

  /**
   * Importing to expense service. A row carrying mileage fields is rejected:
   * mileage is recorded only through the mileage dialog, so an import cannot
   * change the miles counted towards the 10,000-mile threshold. Rows carrying
   * use of home fields are rejected for the same reason.
   * @param {CreateExpenseDto} createAccountDTO
   */
  public async importable(
    createExpenseDto: CreateExpenseDto,
    trx?: Knex.Transaction,
  ) {
    if (hasMileageFields(createExpenseDto.categories ?? [])) {
      throw new ServiceError(
        ERRORS.MILEAGE_FIELDS_NOT_ACCEPTED,
        'Mileage cannot be imported: record journeys through the mileage dialog.',
      );
    }
    if (hasUseOfHomeFields(createExpenseDto)) {
      throw new ServiceError(
        ERRORS.USE_OF_HOME_FIELDS_NOT_ACCEPTED,
        'Use of home cannot be imported: claim it through the use of home dialog.',
      );
    }
    return this.createExpenseService.newExpense(createExpenseDto, trx);
  }

  /**
   * Concurrrency controlling of the importing process.
   * @returns {number}
   */
  public get concurrency() {
    return 1;
  }

  /**
   * Retrieves the sample data that used to download accounts sample sheet.
   */
  public sampleData(): any[] {
    return ExpensesSampleData;
  }
}
