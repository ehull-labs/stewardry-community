import { Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { CreateExpense } from '../commands/CreateExpense.service';
import { EditExpense } from '../commands/EditExpense.service';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ERRORS } from '../constants';
import { isMileageClaim } from './MileageFields';
import { ExpenseCategory } from '../models/ExpenseCategory.model';
import { Expense } from '../models/Expense.model';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { UnitOfWork } from '@/modules/Tenancy/TenancyDB/UnitOfWork.service';
import {
  buildMileageExpenseDto,
  calculateMileageAllowance,
  MileageVehicleType,
} from './MileageAllowance';
import { taxYearOf } from '@/utils/tax-year';
import {
  CreateMileageExpenseDto,
  EditMileageExpenseDto,
  MileageQuoteQueryDto,
  MileageQuoteResponseDto,
} from './MileageExpense.dto';

/**
 * Simplified expenses: HMRC flat-rate mileage posted as an ordinary expense
 * whose lines record the miles, so the tax-year total is kept in the books.
 */
@Injectable()
export class MileageExpenseService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly createExpense: CreateExpense,
    private readonly editExpense: EditExpense,

    @Inject(Expense.name)
    private readonly expenseModel: TenantModelProxy<typeof Expense>,

    @Inject(ExpenseCategory.name)
    private readonly expenseCategoryModel: TenantModelProxy<
      typeof ExpenseCategory
    >,
  ) {}

  /**
   * Miles already recorded for the vehicle type in the tax year the date
   * falls in. Drafts count: they are journeys that happened. Inside a
   * transaction the rows are locked, so two journeys posted at once cannot
   * both be banded as if the other did not exist. A claim being edited is
   * left out, so its own miles are not counted twice.
   */
  public async milesClaimedInTaxYear(
    vehicleType: MileageVehicleType,
    paymentDate: string,
    trx?: Knex.Transaction,
    exceptExpenseId?: number,
  ): Promise<number> {
    const { start, end } = taxYearOf(paymentDate);

    const query = this.expenseCategoryModel()
      .query(trx)
      .join(
        'expenses_transactions',
        'expenses_transactions.id',
        'expense_transaction_categories.expense_id',
      )
      .where('expense_transaction_categories.allowance_type', vehicleType)
      .whereBetween('expenses_transactions.payment_date', [
        `${start} 00:00:00`,
        `${end} 23:59:59`,
      ])
      .sum('expense_transaction_categories.quantity as miles');

    if (exceptExpenseId) {
      query.whereNot('expenses_transactions.id', exceptExpenseId);
    }
    if (trx) {
      query.forUpdate();
    }
    const row = (await query.first()) as unknown as {
      miles: string | number | null;
    };
    return Number(row?.miles) || 0;
  }

  /**
   * What a journey would be worth, before it is saved.
   */
  public async quote(
    query: MileageQuoteQueryDto,
  ): Promise<MileageQuoteResponseDto> {
    const milesAlreadyClaimed = await this.milesClaimedInTaxYear(
      query.vehicleType,
      query.paymentDate,
      undefined,
      query.expenseId,
    );
    const allowance = calculateMileageAllowance({
      vehicleType: query.vehicleType,
      miles: query.miles,
      milesAlreadyClaimed,
    });
    return { ...allowance, taxYear: taxYearOf(query.paymentDate) };
  }

  /**
   * Posts the allowance as an expense, one line per rate band. The tax-year
   * tally and the insert share one transaction.
   */
  public create(dto: CreateMileageExpenseDto): Promise<Expense> {
    return this.uow.withTransaction(async (trx: Knex.Transaction) => {
      const milesAlreadyClaimed = await this.milesClaimedInTaxYear(
        dto.vehicleType,
        dto.paymentDate,
        trx,
      );
      const allowance = calculateMileageAllowance({
        vehicleType: dto.vehicleType,
        miles: dto.miles,
        milesAlreadyClaimed,
      });
      const expenseDto = buildMileageExpenseDto(dto, allowance);

      return this.createExpense.newExpense(expenseDto, trx);
    });
  }

  /**
   * Changes a claim's date, journey and miles. The allowance is worked out
   * again at the rates for the tax year of its (new) date, given the miles of
   * every other journey claimed that year, so the 10,000-mile tally stays
   * right when the edit crosses the threshold or moves the claim into
   * another tax year.
   */
  public async edit(
    expenseId: number,
    dto: EditMileageExpenseDto,
  ): Promise<Expense> {
    const oldExpense = await this.expenseModel()
      .query()
      .findById(expenseId)
      .withGraphFetched('categories')
      .throwIfNotFound();

    if (!isMileageClaim(oldExpense.categories ?? [])) {
      throw new ServiceError(
        ERRORS.EXPENSE_IS_NOT_MILEAGE_CLAIM,
        'This expense is not a mileage claim.',
      );
    }
    return this.uow.withTransaction(async (trx: Knex.Transaction) => {
      const milesAlreadyClaimed = await this.milesClaimedInTaxYear(
        dto.vehicleType,
        dto.paymentDate,
        trx,
        expenseId,
      );
      const allowance = calculateMileageAllowance({
        vehicleType: dto.vehicleType,
        miles: dto.miles,
        milesAlreadyClaimed,
      });
      const expenseDto = buildMileageExpenseDto(dto, allowance);

      return this.editExpense.editClaim(oldExpense, expenseDto, trx);
    });
  }
}
