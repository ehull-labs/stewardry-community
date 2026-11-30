import { Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ItemsEntriesService } from '@/modules/Items/ItemsEntries.service';
import { Customer } from '@/modules/Customers/models/Customer';
import { ItemEntry } from '@/modules/TransactionItemEntry/models/ItemEntry';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { UnitOfWork } from '@/modules/Tenancy/TenancyDB/UnitOfWork.service';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import {
  RECURRING_PROFILE_REFERENCE_TYPE,
  RecurringInvoiceAction,
  RecurringInvoiceProfile,
  RecurringProfileStatus,
} from './models/RecurringInvoiceProfile';
import { RecurringInvoiceOccurrence } from './models/RecurringInvoiceOccurrence';
import { RecurringInvoiceProfileDto } from './dtos/RecurringInvoiceProfile.dto';
import {
  addDays,
  firstOccurrenceOnOrAfter,
  isCalendarDate,
  RecurringSchedule,
  scheduleFinished,
} from './RecurringSchedule';
import { ERRORS, OCCURRENCE_HOUR } from './constants';
import { calendarDateOf } from './calendarDate';
import { RecurringClock } from './RecurringClock';
import { RecurringInvoiceRunner } from './RecurringInvoiceRunner.service';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { validateCustomerNotCashSale } from '@/modules/Customers/CashSaleCustomer.service';

/** Where a profile's schedule has got to, worked out afresh. */
interface Position {
  status: RecurringProfileStatus;
  nextOccurrenceIndex: number;
  nextOccurrenceDate: string | null;
}

@Injectable()
export class RecurringInvoiceProfilesService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly tenancyContext: TenancyContext,
    private readonly itemsEntriesService: ItemsEntriesService,
    private readonly clock: RecurringClock,
    private readonly runner: RecurringInvoiceRunner,

    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,

    @Inject(RecurringInvoiceProfile.name)
    private readonly profileModel: TenantModelProxy<
      typeof RecurringInvoiceProfile
    >,

    @Inject(RecurringInvoiceOccurrence.name)
    private readonly occurrenceModel: TenantModelProxy<
      typeof RecurringInvoiceOccurrence
    >,

    @Inject(Customer.name)
    private readonly customerModel: TenantModelProxy<typeof Customer>,

    @Inject(ItemEntry.name)
    private readonly itemEntryModel: TenantModelProxy<typeof ItemEntry>,
  ) {}

  /**
   * The organisation's date today, and the first date an occurrence can still
   * run on: today until 06:00 there, tomorrow after.
   */
  public async organisationToday(): Promise<{
    today: string;
    firstRunnable: string;
  }> {
    const metadata = await this.tenancyContext.getTenantMetadata();
    const { today, hour } = this.clock.localTime(metadata?.timezone);
    return {
      today,
      firstRunnable: hour < OCCURRENCE_HOUR ? today : addDays(today, 1),
    };
  }

  public async create(
    dto: RecurringInvoiceProfileDto,
    userId?: number,
  ): Promise<RecurringInvoiceProfile> {
    const { today } = await this.organisationToday();
    const customer = await this.validate(dto);

    if (dto.startDate < today) {
      throw new ServiceError(
        ERRORS.START_DATE_IN_PAST,
        'The start date can’t be in the past.',
      );
    }
    const schedule = this.scheduleOf(dto);
    const position = this.position(schedule, dto.invoicesLimit, 0, today);

    const created = await this.uow.withTransaction(
      async (trx: Knex.Transaction) =>
        this.profileModel()
          .query(trx)
          .insertGraph({
            ...this.fieldsOf(dto, customer),
            ...position,
            invoicesMade: 0,
            userId: userId ?? null,
            entries: this.entriesOf(dto),
          } as any),
    );
    // Starting today after 06:00 there: the first invoice is made on save.
    await this.runner.runProfile(created.id);
    return this.get(created.id);
  }

  /**
   * Edits a profile. The change applies to future occurrences only: those
   * already made, or failed, stay as they are.
   */
  public async edit(
    profileId: number,
    dto: RecurringInvoiceProfileDto,
  ): Promise<RecurringInvoiceProfile> {
    const profile = await this.find(profileId);
    const { today } = await this.organisationToday();
    const customer = await this.validate(dto);

    if (dto.startDate !== profile.startDate && dto.startDate < today) {
      throw new ServiceError(
        ERRORS.START_DATE_IN_PAST,
        'The start date can’t be in the past.',
      );
    }
    const last = await this.occurrenceModel()
      .query()
      .where('profileId', profileId)
      .max('occurrenceDate as last')
      .first();
    const lastDate = calendarDateOf(
      (last as unknown as { last: unknown } | undefined)?.last,
    );
    const from =
      lastDate && addDays(lastDate, 1) > today ? addDays(lastDate, 1) : today;

    const position = this.position(
      this.scheduleOf(dto),
      dto.invoicesLimit,
      profile.invoicesMade,
      from,
    );
    // A paused profile stays paused; editing it only moves its next date.
    if (profile.status === RecurringProfileStatus.Paused) {
      position.status = RecurringProfileStatus.Paused;
    }

    await this.uow.withTransaction(async (trx: Knex.Transaction) => {
      await this.deleteEntries(profileId, trx);
      for (const entry of this.entriesOf(dto)) {
        await this.itemEntryModel()
          .query(trx)
          .insert({ ...entry, referenceId: profileId } as any);
      }
      await this.profileModel()
        .query(trx)
        .patch({ ...this.fieldsOf(dto, customer), ...position } as any)
        .where('id', profileId);
    });
    return this.get(profileId);
  }

  /** Deletes a profile. Every invoice it made is kept; only the link goes. */
  public async delete(profileId: number): Promise<void> {
    await this.find(profileId);
    await this.uow.withTransaction(async (trx: Knex.Transaction) => {
      await this.deleteEntries(profileId, trx);
      await this.profileModel().query(trx).deleteById(profileId);
    });
  }

  public async pause(profileId: number): Promise<RecurringInvoiceProfile> {
    const profile = await this.find(profileId);
    if (profile.status !== RecurringProfileStatus.Active) {
      throw new ServiceError(
        ERRORS.NOT_ACTIVE,
        'Only an active recurring invoice can be paused.',
      );
    }
    await this.profileModel()
      .query()
      .patch({ status: RecurringProfileStatus.Paused })
      .where('id', profileId);
    return this.get(profileId);
  }

  /**
   * Resumes a paused profile at its next future occurrence. Occurrences
   * missed while it was paused are skipped, not made.
   */
  public async resume(profileId: number): Promise<RecurringInvoiceProfile> {
    const profile = await this.find(profileId);
    if (profile.status !== RecurringProfileStatus.Paused) {
      throw new ServiceError(
        ERRORS.NOT_PAUSED,
        'Only a paused recurring invoice can be resumed.',
      );
    }
    const { firstRunnable } = await this.organisationToday();
    const from =
      profile.nextOccurrenceDate && profile.nextOccurrenceDate > firstRunnable
        ? profile.nextOccurrenceDate
        : firstRunnable;
    const position = this.position(
      this.scheduleOf(profile),
      profile.invoicesLimit,
      profile.invoicesMade,
      from,
    );
    await this.profileModel()
      .query()
      .patch(position as any)
      .where('id', profileId);
    return this.get(profileId);
  }

  public async get(profileId: number): Promise<RecurringInvoiceProfile> {
    return this.profileModel()
      .query()
      .findById(profileId)
      .withGraphFetched('[entries.item, customer, occurrences]')
      .modifyGraph('occurrences', (builder) =>
        builder.orderBy('occurrenceDate', 'DESC'),
      )
      .throwIfNotFound();
  }

  /** The invoices a profile has made, newest first. */
  public async generatedInvoices(profileId: number): Promise<SaleInvoice[]> {
    await this.find(profileId);
    return this.saleInvoiceModel()
      .query()
      .where('recurringProfileId', profileId)
      .orderBy('invoiceDate', 'DESC')
      .orderBy('id', 'DESC');
  }

  public async list(): Promise<RecurringInvoiceProfile[]> {
    return this.profileModel()
      .query()
      .withGraphFetched('[entries, customer]')
      .orderBy('id', 'DESC');
  }

  private async find(profileId: number): Promise<RecurringInvoiceProfile> {
    return this.profileModel().query().findById(profileId).throwIfNotFound();
  }

  /** Checks what an invoice would check, before anything is saved. */
  private async validate(dto: RecurringInvoiceProfileDto): Promise<Customer> {
    const customer = await this.customerModel()
      .query()
      .findById(dto.customerId)
      .where('contact_service', 'Customer')
      .throwIfNotFound();

    // The Cash sale customer is for receipts only.
    validateCustomerNotCashSale(customer);

    if (!customer.active) {
      throw new ServiceError(
        ERRORS.CUSTOMER_INACTIVE,
        'The customer is inactive.',
      );
    }
    await this.itemsEntriesService.validateItemsIdsExistance(
      dto.entries as any,
    );
    await this.itemsEntriesService.validateNonSellableEntriesItems(
      dto.entries as any,
    );
    if (!isCalendarDate(dto.startDate)) {
      throw new ServiceError(ERRORS.DATE_INVALID, 'The start date is invalid.');
    }
    if (dto.endDate) {
      if (!isCalendarDate(dto.endDate)) {
        throw new ServiceError(ERRORS.DATE_INVALID, 'The end date is invalid.');
      }
      if (dto.endDate < dto.startDate) {
        throw new ServiceError(
          ERRORS.END_BEFORE_START,
          'The end date can’t be before the start date.',
        );
      }
    }
    return customer;
  }

  private scheduleOf(
    source: Pick<
      RecurringInvoiceProfileDto,
      'startDate' | 'unit' | 'interval' | 'endDate'
    >,
  ): RecurringSchedule {
    return {
      startDate: source.startDate,
      unit: source.unit,
      interval: source.interval || 1,
      endDate: source.endDate || null,
    };
  }

  /**
   * The profile's status and next occurrence, counting from a date: the
   * first occurrence on or after it, unless the profile has finished.
   */
  private position(
    schedule: RecurringSchedule,
    invoicesLimit: number | null | undefined,
    invoicesMade: number,
    from: string,
  ): Position {
    const next = firstOccurrenceOnOrAfter(schedule, from);
    const finished =
      !next ||
      scheduleFinished(
        { ...schedule, invoicesLimit: invoicesLimit ?? null },
        next.index,
        invoicesMade,
      );
    return finished
      ? {
          status: RecurringProfileStatus.Finished,
          nextOccurrenceIndex: next?.index ?? 0,
          nextOccurrenceDate: null,
        }
      : {
          status: RecurringProfileStatus.Active,
          nextOccurrenceIndex: next.index,
          nextOccurrenceDate: next.date,
        };
  }

  private fieldsOf(dto: RecurringInvoiceProfileDto, customer: Customer) {
    return {
      customerId: dto.customerId,
      currencyCode: customer.currencyCode,
      branchId: dto.branchId ?? null,
      warehouseId: dto.warehouseId ?? null,
      projectId: dto.projectId ?? null,
      pdfTemplateId: dto.pdfTemplateId ?? null,
      referenceNo: dto.referenceNo ?? null,
      invoiceMessage: dto.invoiceMessage ?? null,
      termsConditions: dto.termsConditions ?? null,
      isInclusiveTax: Boolean(dto.isInclusiveTax),
      discount: dto.discount ?? null,
      discountType: dto.discountType ?? null,
      adjustment: dto.adjustment ?? null,
      action: dto.action ?? RecurringInvoiceAction.Draft,
      dueDays: dto.dueDays ?? 0,
      unit: dto.unit,
      interval: dto.interval || 1,
      startDate: dto.startDate,
      endDate: dto.endDate || null,
      invoicesLimit: dto.invoicesLimit ?? null,
    };
  }

  private entriesOf(dto: RecurringInvoiceProfileDto) {
    return dto.entries.map((entry, index) => ({
      referenceType: RECURRING_PROFILE_REFERENCE_TYPE,
      index: index + 1,
      itemId: entry.itemId,
      description: entry.description ?? null,
      quantity: entry.quantity,
      rate: entry.rate,
      discount: entry.discount ?? 0,
      discountType: entry.discountType ?? 'percentage',
      taxRateId: entry.taxRateId ?? null,
      warehouseId: entry.warehouseId ?? null,
      projectId: entry.projectId ?? null,
    }));
  }

  private deleteEntries(profileId: number, trx: Knex.Transaction) {
    return this.itemEntryModel()
      .query(trx)
      .where('referenceType', RECURRING_PROFILE_REFERENCE_TYPE)
      .where('referenceId', profileId)
      .delete();
  }
}
