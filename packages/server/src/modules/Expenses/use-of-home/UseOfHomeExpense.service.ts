import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { CreateExpense } from '../commands/CreateExpense.service';
import { EditExpense } from '../commands/EditExpense.service';
import { Expense } from '../models/Expense.model';
import { ERRORS } from '../constants';
import { Account } from '@/modules/Accounts/models/Account.model';
import { ServiceError } from '@/modules/Items/ServiceError';
import type { TaxCategory } from '@/modules/SelfAssessment/TaxCategories';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { UnitOfWork } from '@/modules/Tenancy/TenancyDB/UnitOfWork.service';
import {
  USE_OF_HOME_MINIMUM_HOURS,
  buildUseOfHomeExpenseDto,
  calculateUseOfHomeAllowance,
  claimMonthDates,
  formatClaimMonth,
} from './UseOfHomeAllowance';
import {
  CreateUseOfHomeExpenseDto,
  EditUseOfHomeExpenseDto,
  UseOfHomeQuoteQueryDto,
  UseOfHomeQuoteResponseDto,
} from './UseOfHomeExpense.dto';
import { isUseOfHomeClaim } from './UseOfHomeFields';
import { usesSelfAssessment } from '@/modules/Organization/BusinessType';

/** The seeded use of home account (code 40019). */
const USE_OF_HOME_ACCOUNT_SLUG = 'use-of-home';
/** The tax category of the accounts use of home is posted to. */
export const USE_OF_HOME_TAX_CATEGORY: TaxCategory = 'use_of_home';

/**
 * Simplified expenses: HMRC's flat monthly use of home amount, posted as an
 * ordinary expense to the use of home account with the month and hours kept
 * on it. One claim per calendar month; sole traders and partnerships only.
 */
@Injectable()
export class UseOfHomeExpenseService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly createExpense: CreateExpense,
    private readonly editExpense: EditExpense,
    private readonly tenancyContext: TenancyContext,

    @Inject(Expense.name)
    private readonly expenseModel: TenantModelProxy<typeof Expense>,

    @Inject(Account.name)
    private readonly accountModel: TenantModelProxy<typeof Account>,
  ) {}

  /**
   * Only sole traders and partnerships claim use of home this way.
   * @throws {ServiceError}
   */
  private async validateBusinessType() {
    const { businessType } = await this.tenancyContext.getTenantMetadata();

    if (!usesSelfAssessment(businessType)) {
      throw new ServiceError(
        ERRORS.USE_OF_HOME_BUSINESS_TYPE,
        'Use of home claims are for sole traders and partnerships only.',
        undefined,
        HttpStatus.FORBIDDEN,
      );
    }
  }

  /**
   * The account claims are posted to: the seeded use of home account, or
   * failing that the first account in the use of home tax category.
   * @throws {ServiceError}
   */
  private async getUseOfHomeAccount(trx?: Knex.Transaction): Promise<Account> {
    const accounts = await this.accountModel()
      .query(trx)
      .where('slug', USE_OF_HOME_ACCOUNT_SLUG)
      .orWhere('tax_category', USE_OF_HOME_TAX_CATEGORY)
      .orderBy('id');
    const account =
      accounts.find((a) => a.slug === USE_OF_HOME_ACCOUNT_SLUG) ?? accounts[0];

    if (!account) {
      throw new ServiceError(
        ERRORS.USE_OF_HOME_ACCOUNT_NOT_FOUND,
        'There is no use of home account to post the claim to: add an expense account with the use of home tax category.',
      );
    }
    return account;
  }

  /**
   * The flat-rate claim made for a month, if any.
   * @param {string} month - `YYYY-MM`
   * @returns {Promise<Expense | undefined>}
   */
  public claimForMonth(month: string): Promise<Expense | undefined> {
    return this.findClaimForMonth(month);
  }

  /**
   * The claim already made for the month, other than the one being edited.
   * Inside a transaction the row is locked.
   */
  private async findClaimForMonth(
    month: string,
    exceptExpenseId?: number,
    trx?: Knex.Transaction,
  ): Promise<Expense | undefined> {
    const query = this.expenseModel()
      .query(trx)
      .where('use_of_home_month', month);

    if (exceptExpenseId) {
      query.whereNot('id', exceptExpenseId);
    }
    if (trx) {
      query.forUpdate();
    }
    return query.first();
  }

  private async validateMonthNotClaimed(
    month: string,
    exceptExpenseId?: number,
    trx?: Knex.Transaction,
  ) {
    const existing = await this.findClaimForMonth(month, exceptExpenseId, trx);

    if (existing) {
      const reference = existing.referenceNo
        ? ` (reference ${existing.referenceNo})`
        : '';
      throw new ServiceError(
        ERRORS.USE_OF_HOME_MONTH_ALREADY_CLAIMED,
        `Use of home for ${formatClaimMonth(month)} is already claimed in expense #${existing.id}${reference}: edit that claim instead.`,
        { expenseId: existing.id, month },
      );
    }
  }

  private allowanceOrThrow(hours: number) {
    const allowance = calculateUseOfHomeAllowance(hours);

    if (!allowance.eligible) {
      throw new ServiceError(
        ERRORS.USE_OF_HOME_TOO_FEW_HOURS,
        `HMRC's flat rate starts at ${USE_OF_HOME_MINIMUM_HOURS} hours worked at home in a month, so ${hours} hours gives no claim.`,
        { minimumHours: USE_OF_HOME_MINIMUM_HOURS },
      );
    }
    return allowance;
  }

  /**
   * What a month's claim would be worth, and whether the month is claimed.
   */
  public async quote(
    query: UseOfHomeQuoteQueryDto,
  ): Promise<UseOfHomeQuoteResponseDto> {
    await this.validateBusinessType();
    claimMonthDates(query.month);

    const allowance = calculateUseOfHomeAllowance(query.hours);
    const existing = await this.findClaimForMonth(query.month, query.expenseId);
    return {
      month: query.month,
      ...allowance,
      minimumHours: USE_OF_HOME_MINIMUM_HOURS,
      existingClaimId: existing?.id ?? null,
    };
  }

  /**
   * Posts a month's claim. The one-a-month check and the insert share one
   * transaction.
   */
  public async create(dto: CreateUseOfHomeExpenseDto): Promise<Expense> {
    await this.validateBusinessType();
    const allowance = this.allowanceOrThrow(dto.hours);

    return this.uow.withTransaction(async (trx: Knex.Transaction) => {
      await this.validateMonthNotClaimed(dto.month, undefined, trx);
      const account = await this.getUseOfHomeAccount(trx);
      const expenseDto = buildUseOfHomeExpenseDto(dto, account.id, allowance);

      return this.createExpense.newExpense(expenseDto, trx);
    });
  }

  /**
   * Changes a claim's month, hours and payment details, working the amount
   * out again.
   */
  public async edit(
    expenseId: number,
    dto: EditUseOfHomeExpenseDto,
  ): Promise<Expense> {
    await this.validateBusinessType();

    const oldExpense = await this.expenseModel()
      .query()
      .findById(expenseId)
      .withGraphFetched('categories')
      .throwIfNotFound();

    if (!isUseOfHomeClaim(oldExpense)) {
      throw new ServiceError(
        ERRORS.EXPENSE_IS_NOT_USE_OF_HOME_CLAIM,
        'This expense is not a use of home claim.',
      );
    }
    const allowance = this.allowanceOrThrow(dto.hours);

    return this.uow.withTransaction(async (trx: Knex.Transaction) => {
      await this.validateMonthNotClaimed(dto.month, expenseId, trx);
      const account = await this.getUseOfHomeAccount(trx);
      const expenseDto = buildUseOfHomeExpenseDto(dto, account.id, allowance);

      return this.editExpense.editClaim(oldExpense, expenseDto, trx);
    });
  }
}
