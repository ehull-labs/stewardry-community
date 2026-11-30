import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Knex } from 'knex';
import { events } from '@/common/events/events';
import { ServiceError } from '@/modules/Items/ServiceError';
import { Customer } from '@/modules/Customers/models/Customer';
import { CreateSaleInvoice } from '@/modules/SaleInvoices/commands/CreateSaleInvoice.service';
import { SendSaleInvoiceMail } from '@/modules/SaleInvoices/commands/SendSaleInvoiceMail';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { ExchangeRatesService } from '@/modules/ExchangeRates/ExchangeRates.service';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { UnitOfWork } from '@/modules/Tenancy/TenancyDB/UnitOfWork.service';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import {
  RecurringInvoiceAction,
  RecurringInvoiceProfile,
  RecurringProfileStatus,
} from './models/RecurringInvoiceProfile';
import {
  OccurrenceStatus,
  RecurringInvoiceOccurrence,
} from './models/RecurringInvoiceOccurrence';
import {
  addDays,
  occurrenceDate,
  RecurringSchedule,
  scheduleFinished,
} from './RecurringSchedule';
import { RecurringClock } from './RecurringClock';
import { RecurringInvoiceNumber } from './RecurringInvoiceNumber.service';
import { RecurringInvoiceFailureMail } from './RecurringInvoiceFailureMail.service';
import { ERRORS, OCCURRENCE_HOUR, postmarkMetadataHeaders } from './constants';

/** Why an occurrence couldn't make its invoice, in words for the owner. */
class OccurrenceFailure extends Error {}

export interface OccurrenceOutcome {
  status: OccurrenceStatus;
  saleInvoiceId: number | null;
  failureReason: string | null;
}

const scheduleOf = (profile: RecurringInvoiceProfile): RecurringSchedule => ({
  startDate: profile.startDate,
  unit: profile.unit,
  interval: profile.interval,
  endDate: profile.endDate,
});

/**
 * Makes the invoices Recurring Profiles are due to make (#35). Each
 * occurrence makes exactly one Generated Invoice, at 06:00 in the
 * organisation's time zone on its date; missed ones are caught up in order.
 * A failure pauses the profile and tells the owner.
 */
@Injectable()
export class RecurringInvoiceRunner {
  private readonly logger = new Logger(RecurringInvoiceRunner.name);

  constructor(
    private readonly uow: UnitOfWork,
    private readonly tenancyContext: TenancyContext,
    private readonly clock: RecurringClock,
    private readonly createSaleInvoice: CreateSaleInvoice,
    private readonly sendSaleInvoiceMail: SendSaleInvoiceMail,
    private readonly exchangeRates: ExchangeRatesService,
    private readonly invoiceNumber: RecurringInvoiceNumber,
    private readonly failureMail: RecurringInvoiceFailureMail,
    private readonly eventEmitter: EventEmitter2,

    @Inject(RecurringInvoiceProfile.name)
    private readonly profileModel: TenantModelProxy<
      typeof RecurringInvoiceProfile
    >,

    @Inject(RecurringInvoiceOccurrence.name)
    private readonly occurrenceModel: TenantModelProxy<
      typeof RecurringInvoiceOccurrence
    >,

    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,

    @Inject(Customer.name)
    private readonly customerModel: TenantModelProxy<typeof Customer>,
  ) {}

  /** The organisation's date today, and whether 06:00 has passed there. */
  public async localTime() {
    const metadata = await this.tenancyContext.getTenantMetadata();
    const { today, hour } = this.clock.localTime(metadata?.timezone);
    return { today, past: hour >= OCCURRENCE_HOUR, metadata };
  }

  /** Makes every invoice due by now, profile by profile. */
  public async runDue(): Promise<void> {
    const { today, past } = await this.localTime();
    if (!past) return;

    const due = await this.profileModel()
      .query()
      .where('status', RecurringProfileStatus.Active)
      .where('nextOccurrenceDate', '<=', today)
      .select('id');

    for (const { id } of due) {
      await this.runProfile(id);
    }
  }

  /**
   * Catches a profile up: every missed occurrence, oldest first. With
   * "Post and email", only the newest is emailed.
   */
  public async runProfile(profileId: number): Promise<void> {
    const { today, past } = await this.localTime();
    if (!past) return;

    for (;;) {
      const profile = await this.profileModel().query().findById(profileId);
      if (
        !profile ||
        profile.status !== RecurringProfileStatus.Active ||
        !profile.nextOccurrenceDate ||
        profile.nextOccurrenceDate > today
      ) {
        return;
      }
      const date = profile.nextOccurrenceDate;
      const following = occurrenceDate(
        scheduleOf(profile),
        profile.nextOccurrenceIndex + 1,
      );
      const outcome = await this.makeOccurrence(profile, date, {
        email:
          profile.action === RecurringInvoiceAction.PostAndEmail &&
          following > today,
        advance: true,
      });
      if (outcome.status === OccurrenceStatus.Failed) return;
    }
  }

  /**
   * Makes the most recent failed occurrence by hand. The profile keeps its
   * status: a paused profile stays paused until it is resumed.
   */
  public async runNow(profileId: number): Promise<OccurrenceOutcome> {
    const profile = await this.profileModel()
      .query()
      .findById(profileId)
      .throwIfNotFound();
    const failed = await this.occurrenceModel()
      .query()
      .where('profileId', profileId)
      .where('status', OccurrenceStatus.Failed)
      .orderBy('occurrenceDate', 'DESC')
      .first();
    if (!failed) {
      throw new ServiceError(
        ERRORS.NOTHING_FAILED,
        'There is no failed occurrence to run.',
      );
    }
    const email = profile.action === RecurringInvoiceAction.PostAndEmail;

    // The invoice was made but its email failed: send it again.
    if (failed.saleInvoiceId) {
      try {
        await this.emailInvoice(failed.saleInvoiceId, profile);
      } catch (error) {
        return this.recordFailure(profile, failed.occurrenceDate, error, {
          saleInvoiceId: failed.saleInvoiceId,
          pause: false,
        });
      }
      await this.occurrenceModel()
        .query()
        .patch({ status: OccurrenceStatus.Generated, failureReason: null })
        .where('id', failed.id);
      return {
        status: OccurrenceStatus.Generated,
        saleInvoiceId: failed.saleInvoiceId,
        failureReason: null,
      };
    }
    return this.makeOccurrence(profile, failed.occurrenceDate, {
      email,
      // Moves the schedule on only while it still points at this date.
      advance: profile.nextOccurrenceDate === failed.occurrenceDate,
      pauseOnFailure: false,
    });
  }

  /**
   * Makes one occurrence's invoice. The occurrence row, the invoice and the
   * profile's next date are written in one transaction, and the occurrence's
   * unique key stops a second invoice for the same date. The transaction
   * locks the profile first, so two runs of one profile (saving it and the
   * hourly job) take turns instead of both making the occurrence.
   */
  private async makeOccurrence(
    profile: RecurringInvoiceProfile,
    date: string,
    options: { email: boolean; advance: boolean; pauseOnFailure?: boolean },
  ): Promise<OccurrenceOutcome> {
    let saleInvoiceId: number;
    let alreadyMade = false;
    try {
      const prepared = await this.prepareInvoice(profile, date, options.email);

      saleInvoiceId = await this.uow.withTransaction(
        async (trx: Knex.Transaction) => {
          await this.profileModel().query(trx).findById(profile.id).forUpdate();
          const existing = await this.occurrenceModel()
            .query(trx)
            .where('profileId', profile.id)
            .where('occurrenceDate', date)
            .forUpdate()
            .first();
          if (existing?.status === OccurrenceStatus.Generated) {
            // Already made by an earlier run: only move the schedule on.
            if (options.advance) await this.advance(profile, date, trx, false);
            alreadyMade = true;
            return existing.saleInvoiceId;
          }
          const invoiceNo = await this.invoiceNumber.take(trx);
          const invoice = await this.createSaleInvoice.createSaleInvoice(
            { ...prepared, invoiceNo } as any,
            trx,
          );
          await this.saleInvoiceModel()
            .query(trx)
            .patch({ recurringProfileId: profile.id } as any)
            .where('id', invoice.id);

          const row = {
            status: OccurrenceStatus.Generated,
            saleInvoiceId: invoice.id,
            failureReason: null,
          };
          if (existing) {
            await this.occurrenceModel()
              .query(trx)
              .patch(row)
              .where('id', existing.id);
          } else {
            await this.occurrenceModel()
              .query(trx)
              .insert({ profileId: profile.id, occurrenceDate: date, ...row });
          }
          if (options.advance) await this.advance(profile, date, trx, true);
          return invoice.id;
        },
      );
    } catch (error) {
      return this.recordFailure(profile, date, error, {
        pause: options.pauseOnFailure !== false,
      });
    }
    // The earlier run announced and emailed it.
    if (alreadyMade) {
      return {
        status: OccurrenceStatus.Generated,
        saleInvoiceId,
        failureReason: null,
      };
    }

    await this.eventEmitter.emitAsync(events.recurringInvoice.onGenerated, {
      recurringProfileId: profile.id,
      occurrenceDate: date,
      saleInvoiceId,
    });

    if (options.email) {
      try {
        await this.emailInvoice(saleInvoiceId, profile);
      } catch (error) {
        return this.recordFailure(profile, date, error, {
          saleInvoiceId,
          pause: options.pauseOnFailure !== false,
        });
      }
    }
    return {
      status: OccurrenceStatus.Generated,
      saleInvoiceId,
      failureReason: null,
    };
  }

  /** The invoice an occurrence makes, after the checks that would fail it. */
  private async prepareInvoice(
    profile: RecurringInvoiceProfile,
    date: string,
    email: boolean,
  ) {
    const full = await this.profileModel()
      .query()
      .findById(profile.id)
      .withGraphFetched('entries');
    const customer = await this.customerModel()
      .query()
      .findById(profile.customerId);

    if (!customer) {
      throw new OccurrenceFailure('The customer has been deleted.');
    }
    if (!customer.active) {
      throw new OccurrenceFailure(
        `The customer ${customer.displayName} is inactive.`,
      );
    }
    if (email && !customer.email) {
      throw new OccurrenceFailure(
        `The customer ${customer.displayName} has no email address, so the invoice can't be emailed.`,
      );
    }
    const metadata = await this.tenancyContext.getTenantMetadata();
    let exchangeRate: number | undefined;
    if (
      customer.currencyCode &&
      metadata?.baseCurrency &&
      customer.currencyCode !== metadata.baseCurrency
    ) {
      exchangeRate = await this.exchangeRateOn(
        customer.currencyCode,
        metadata.baseCurrency,
      );
    }

    return {
      customerId: profile.customerId,
      invoiceDate: date,
      dueDate: addDays(date, profile.dueDays),
      // A Generated Invoice's payment terms are its profile's due days.
      paymentTermsDays: profile.dueDays,
      referenceNo: profile.referenceNo ?? undefined,
      invoiceMessage: profile.invoiceMessage ?? undefined,
      termsConditions: profile.termsConditions ?? undefined,
      isInclusiveTax: Boolean(profile.isInclusiveTax),
      discount: profile.discount ?? undefined,
      discountType: profile.discountType ?? undefined,
      adjustment: profile.adjustment ?? undefined,
      branchId: profile.branchId ?? undefined,
      warehouseId: profile.warehouseId ?? undefined,
      projectId: profile.projectId ?? undefined,
      pdfTemplateId: profile.pdfTemplateId ?? undefined,
      exchangeRate,
      // Posting writes the ledger and stock; a Draft does neither.
      delivered: profile.action !== RecurringInvoiceAction.Draft,
      entries: (full.entries ?? []).map((entry) => ({
        index: entry.index,
        itemId: entry.itemId,
        description: entry.description ?? undefined,
        quantity: Number(entry.quantity),
        rate: Number(entry.rate),
        discount: Number(entry.discount) || 0,
        discountType: entry.discountType,
        taxRateId: entry.taxRateId ?? undefined,
        warehouseId: entry.warehouseId ?? undefined,
        projectId: (entry as any).projectId ?? undefined,
      })),
    };
  }

  private async exchangeRateOn(from: string, to: string): Promise<number> {
    let rate: number | undefined;
    try {
      ({ exchangeRate: rate } = await this.exchangeRates.latest({
        fromCurrency: from,
        toCurrency: to,
      }));
    } catch {
      rate = undefined;
    }
    if (!rate || !(rate > 0)) {
      throw new OccurrenceFailure(
        `No exchange rate from ${from} to ${to} was available that day.`,
      );
    }
    return rate;
  }

  /** Emails the invoice as Send would: the customer's address, PDF attached. */
  private async emailInvoice(
    saleInvoiceId: number,
    profile: RecurringInvoiceProfile,
  ): Promise<void> {
    const customer = await this.customerModel()
      .query()
      .findById(profile.customerId);
    if (!customer?.email) {
      throw new OccurrenceFailure(
        'The customer has no email address, so the invoice can’t be emailed.',
      );
    }
    // Tagged so a bounce reported by Postmark can be traced back here.
    const tenant = await this.tenancyContext.getTenant();
    await this.sendSaleInvoiceMail.sendMail(
      saleInvoiceId,
      { attachInvoice: true } as any,
      {
        headers: postmarkMetadataHeaders(tenant.organizationId, saleInvoiceId),
      },
    );
  }

  /**
   * A generated invoice's email bounced: its occurrence is marked failed
   * with the reason, the profile pauses and the owner is told, as for any
   * other failure. Run now sends the email again. An invoice no profile made,
   * or an occurrence already marked failed, is left alone.
   * @param {number} saleInvoiceId
   * @param {string} reason
   * @returns {Promise<boolean>} Whether a bounce was recorded.
   */
  public async recordBounce(
    saleInvoiceId: number,
    reason: string,
  ): Promise<boolean> {
    const occurrence = await this.occurrenceModel()
      .query()
      .where('saleInvoiceId', saleInvoiceId)
      .first();
    if (!occurrence || occurrence.status === OccurrenceStatus.Failed) {
      return false;
    }
    const profile = await this.profileModel()
      .query()
      .findById(occurrence.profileId);
    if (!profile) return false;

    await this.recordFailure(
      profile,
      occurrence.occurrenceDate,
      new OccurrenceFailure(reason),
      { saleInvoiceId, pause: true },
    );
    return true;
  }

  /**
   * Moves a profile on to its next occurrence, and finishes it once its
   * last invoice is made or its end date has passed.
   */
  private async advance(
    profile: RecurringInvoiceProfile,
    date: string,
    trx: Knex.Transaction,
    madeInvoice: boolean,
  ) {
    const fresh = await this.profileModel()
      .query(trx)
      .findById(profile.id)
      .forUpdate();
    // Another run already moved the schedule past this occurrence; moving it
    // again would skip the next one.
    if (fresh.nextOccurrenceDate !== date) return;
    const nextIndex = fresh.nextOccurrenceIndex + 1;
    const invoicesMade = fresh.invoicesMade + (madeInvoice ? 1 : 0);
    const schedule = scheduleOf(fresh);
    const finished = scheduleFinished(
      { ...schedule, invoicesLimit: fresh.invoicesLimit },
      nextIndex,
      invoicesMade,
    );
    await this.profileModel()
      .query(trx)
      .patch({
        nextOccurrenceIndex: nextIndex,
        nextOccurrenceDate: finished
          ? null
          : occurrenceDate(schedule, nextIndex),
        invoicesMade,
        status: finished
          ? RecurringProfileStatus.Finished
          : fresh.status === RecurringProfileStatus.Paused
            ? RecurringProfileStatus.Paused
            : RecurringProfileStatus.Active,
      } as any)
      .where('id', profile.id);
  }

  /**
   * Records a failed occurrence, pauses its profile and tells the owner.
   * There is no automatic retry.
   */
  private async recordFailure(
    profile: RecurringInvoiceProfile,
    date: string,
    error: unknown,
    options: { saleInvoiceId?: number; pause: boolean },
  ): Promise<OccurrenceOutcome> {
    const reason = this.reasonOf(error);
    if (!(error instanceof OccurrenceFailure)) {
      this.logger.warn(
        `Recurring invoice ${profile.id} failed on ${date}: ${reason}`,
      );
    }
    const existing = await this.occurrenceModel()
      .query()
      .where('profileId', profile.id)
      .where('occurrenceDate', date)
      .first();
    const row = {
      status: OccurrenceStatus.Failed,
      failureReason: reason,
      saleInvoiceId: options.saleInvoiceId ?? existing?.saleInvoiceId ?? null,
    };
    if (existing) {
      await this.occurrenceModel().query().patch(row).where('id', existing.id);
    } else {
      await this.occurrenceModel()
        .query()
        .insert({ profileId: profile.id, occurrenceDate: date, ...row });
    }

    if (options.pause) {
      await this.profileModel()
        .query()
        .patch({ status: RecurringProfileStatus.Paused })
        .where('id', profile.id)
        .whereNot('status', RecurringProfileStatus.Finished);

      await this.eventEmitter.emitAsync(
        events.recurringInvoice.onProfilePaused,
        {
          recurringProfileId: profile.id,
          occurrenceDate: date,
          reason,
        },
      );
      try {
        await this.failureMail.send(profile, date, reason);
      } catch (mailError) {
        this.logger.warn(
          `Couldn't tell the owner recurring invoice ${profile.id} is paused: ${this.reasonOf(mailError)}`,
        );
      }
    }
    return {
      status: OccurrenceStatus.Failed,
      saleInvoiceId: row.saleInvoiceId,
      failureReason: reason,
    };
  }

  private reasonOf(error: unknown): string {
    if (error instanceof OccurrenceFailure) return error.message;
    if (error instanceof ServiceError) {
      return error.message && error.message !== error.errorType
        ? error.message
        : `The invoice was refused (${error.errorType}).`;
    }
    if (error instanceof Error && error.message) return error.message;
    return 'The invoice could not be made.';
  }
}
