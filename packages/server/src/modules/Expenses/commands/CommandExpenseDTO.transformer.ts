import { Inject, Injectable } from '@nestjs/common';
import { keyBy, omit, sumBy, uniq } from 'lodash';
import * as moment from 'moment';
import * as R from 'ramda';
import * as composeAsync from 'async/compose';
import { BranchTransactionDTOTransformer } from '@/modules/Branches/integrations/BranchTransactionDTOTransform';
import { Expense } from '../models/Expense.model';
import { assocItemEntriesDefaultIndex } from '@/utils/associate-item-entries-index';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { CreateExpenseDto, EditExpenseDto } from '../dtos/Expense.dto';
import { TaxRateModel } from '@/modules/TaxRates/models/TaxRate.model';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ERRORS as TAX_RATE_ERRORS } from '@/modules/TaxRates/constants';
import {
  getExlusiveTaxAmount,
  getInclusiveTaxAmount,
} from '@/modules/TaxRates/utils';

@Injectable()
export class ExpenseDTOTransformer {
  /**
   * @param {BranchTransactionDTOTransformer} branchDTOTransform - Branch transaction DTO transformer.
   * @param {TenancyContext} tenancyContext - Tenancy context.
   */
  constructor(
    private readonly branchDTOTransform: BranchTransactionDTOTransformer,
    private readonly tenancyContext: TenancyContext,

    @Inject(TaxRateModel.name)
    private readonly taxRateModel: TenantModelProxy<typeof TaxRateModel>,
  ) {}

  /**
   * Associates each category line's tax: the rate it names, as a percentage
   * kept on the line, and the tax worked out from the line amount.
   * @throws {ServiceError} When a line names a tax rate that does not exist.
   */
  private assocCategoriesTax = async (
    categories: any[],
    isInclusiveTax: boolean,
  ) => {
    const taxRateIds = uniq(categories.map((c) => c.taxRateId).filter(Boolean));
    const taxRates = taxRateIds.length
      ? await this.taxRateModel().query().whereIn('id', taxRateIds)
      : [];
    const taxRatesById = keyBy(taxRates, 'id');

    if (taxRates.length !== taxRateIds.length) {
      throw new ServiceError(TAX_RATE_ERRORS.ITEM_ENTRY_TAX_RATE_ID_NOT_FOUND);
    }
    return categories.map((category) => {
      const taxRate = category.taxRateId
        ? taxRatesById[category.taxRateId].rate
        : null;
      const amount = category.amount || 0;
      const taxAmount = taxRate
        ? isInclusiveTax
          ? getInclusiveTaxAmount(amount, taxRate)
          : getExlusiveTaxAmount(amount, taxRate)
        : 0;

      return {
        ...category,
        taxRateId: category.taxRateId || null,
        taxRate,
        taxAmount,
      };
    });
  };

  /**
   * Retrieve the expense landed cost amount.
   * @param  {IExpenseDTO} expenseDTO
   * @return {number}
   */
  private getExpenseLandedCostAmount = (
    expenseDTO: CreateExpenseDto | EditExpenseDto,
  ): number => {
    const landedCostEntries = expenseDTO.categories.filter((entry) => {
      return entry.landedCost === true;
    });
    return this.getExpenseCategoriesTotal(landedCostEntries);
  };

  /**
   * Retrieve the given expense categories total.
   * @param   {IExpenseCategory} categories
   * @returns {number}
   */
  private getExpenseCategoriesTotal = (categories): number => {
    return sumBy(categories, 'amount');
  };

  /**
   * Mapping expense DTO to model.
   * @param {IExpenseDTO} expenseDTO
   * @param {ISystemUser} authorizedUser
   * @return {IExpense}
   */
  private async expenseDTOToModel(
    expenseDTO: CreateExpenseDto | EditExpenseDto,
  ): Promise<Expense> {
    const landedCostAmount = this.getExpenseLandedCostAmount(expenseDTO);
    const isInclusiveTax = Boolean(expenseDTO.isInclusiveTax);

    const categories = await this.assocCategoriesTax(
      R.compose(
        // Associate the default index to categories lines.
        assocItemEntriesDefaultIndex,
      )(expenseDTO.categories || []),
      isInclusiveTax,
    );
    // What is paid: the line amounts, plus their tax unless they include it.
    const totalAmount =
      this.getExpenseCategoriesTotal(categories) +
      (isInclusiveTax ? 0 : sumBy(categories, 'taxAmount'));

    const initialDTO = {
      ...omit(expenseDTO, ['publish', 'attachments']),
      categories,
      totalAmount,
      landedCostAmount,
      isInclusiveTax,
      paymentDate: moment(expenseDTO.paymentDate).toMySqlDateTime(),
      ...(expenseDTO.publish
        ? {
            publishedAt: moment().toMySqlDateTime(),
          }
        : {}),
    };
    const asyncDto = await composeAsync(
      this.branchDTOTransform.transformDTO<Expense>,
    )(initialDTO);

    return asyncDto as Expense;
  }

  /**
   * Transforms the expense create DTO.
   * @param {IExpenseCreateDTO} expenseDTO
   * @returns {Promise<Expense>}
   */
  public expenseCreateDTO = async (
    expenseDTO: CreateExpenseDto | EditExpenseDto,
  ): Promise<Partial<Expense>> => {
    const initialDTO = await this.expenseDTOToModel(expenseDTO);
    const tenant = await this.tenancyContext.getTenant(true);

    return {
      ...initialDTO,
      currencyCode: expenseDTO.currencyCode || tenant?.metadata?.baseCurrency,
      exchangeRate: expenseDTO.exchangeRate || 1,
      // ...(user
      //   ? {
      //       userId: user.id,
      //     }
      //   : {}),
    };
  };

  /**
   * Transformes the expense edit DTO.
   * @param {EditExpenseDto} expenseDTO
   * @returns {Promise<Expense>}
   */
  public expenseEditDTO = async (
    expenseDTO: EditExpenseDto,
  ): Promise<Expense> => {
    return this.expenseDTOToModel(expenseDTO);
  };
}
