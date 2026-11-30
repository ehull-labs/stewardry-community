import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Knex } from 'knex';
import * as moment from 'moment';
import { events } from '@/common/events/events';
import { calendarDateOf } from '@/modules/RecurringInvoices/calendarDate';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { SendSaleInvoiceReminderMail } from '@/modules/SaleInvoices/commands/SendSaleInvoiceReminderMail';
import { ISaleInvoiceReminderSentPayload } from '@/modules/SaleInvoices/SaleInvoice.types';
import { SETTINGS_PROVIDER } from '@/modules/Settings/Settings.types';
import { SettingsStore } from '@/modules/Settings/SettingsStore';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { UnitOfWork } from '@/modules/Tenancy/TenancyDB/UnitOfWork.service';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { OverdueReminderClock } from './OverdueReminderClock';
import {
  overdueReminderDue,
  REMINDER_HOUR,
  ReminderInvoice,
  ReminderNow,
} from './OverdueReminderSchedule';
import {
  isRemindersOn,
  REMINDER_SETTINGS,
  REMINDER_SETTINGS_GROUP,
  reminderScheduleOf,
} from './OverdueReminderSettings';

/** The organisation's wording for its reminders; blank is the default. */
interface ReminderWording {
  subject: string | null;
  message: string | null;
}

/** What the schedule needs from an invoice row. */
export const reminderStateOf = (invoice: SaleInvoice): ReminderInvoice => ({
  dueDate: calendarDateOf(invoice.dueDate),
  delivered: Boolean(invoice.deliveredAt),
  dueAmount: invoice.dueAmount,
  writtenOff: Boolean(invoice.writtenoffAt),
  muted: Boolean(invoice.remindersMuted),
  remindersSent: Number(invoice.remindersSent) || 0,
  lastReminderOn: calendarDateOf(invoice.lastReminderOn),
});

/**
 * Sends an organisation's overdue reminders (#119): to each delivered,
 * unpaid invoice whose next reminder is due, on the first run at or after
 * 09:00 in the organisation's time zone, at most one an invoice a day.
 *
 * Paid (a balance of 0, whether by payment or a credit note), written-off
 * and muted invoices get none. Invoices have no void status: a deleted
 * invoice is gone and a draft was never delivered, so neither gets one.
 */
@Injectable()
export class OverdueReminderRunner {
  private readonly logger = new Logger(OverdueReminderRunner.name);

  constructor(
    private readonly uow: UnitOfWork,
    private readonly tenancyContext: TenancyContext,
    private readonly clock: OverdueReminderClock,
    private readonly reminderMail: SendSaleInvoiceReminderMail,
    private readonly eventEmitter: EventEmitter2,

    @Inject(SETTINGS_PROVIDER)
    private readonly settingsStore: () => SettingsStore,

    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,
  ) {}

  /** The setting, the schedule, the wording and the local date and hour. */
  public async context(): Promise<{
    now: ReminderNow;
    wording: ReminderWording;
  }> {
    const store = await this.settingsStore();
    const get = (key: string) =>
      store.get({ group: REMINDER_SETTINGS_GROUP, key });
    const metadata = await this.tenancyContext.getTenantMetadata();
    const { today, hour } = this.clock.localTime(metadata?.timezone);
    const text = (value: unknown) =>
      value == null || String(value).trim() === '' ? null : String(value);

    const enabled = isRemindersOn(get(REMINDER_SETTINGS.enabled));
    let since = text(get(REMINDER_SETTINGS.since));

    // Saving the setting records the day it went on. Turned on some other
    // way, today stands in, so the first run still skips older invoices.
    if (enabled && !since) {
      since = today;
      store.set({
        group: REMINDER_SETTINGS_GROUP,
        key: REMINDER_SETTINGS.since,
        value: since,
      });
      await store.save();
    }

    return {
      now: {
        enabled,
        today,
        hour,
        schedule: reminderScheduleOf(get),
        since,
      },
      wording: {
        subject: text(get(REMINDER_SETTINGS.subject)),
        message: text(get(REMINDER_SETTINGS.message)),
      },
    };
  }

  /**
   * Sends every reminder due now.
   * @returns {Promise<number>} How many went.
   */
  public async runDue(): Promise<number> {
    const { now, wording } = await this.context();
    if (!now.enabled || now.hour < REMINDER_HOUR) return 0;

    // A first pass in SQL; the schedule has the last word on each invoice.
    const dueBy = moment(now.today, 'YYYY-MM-DD')
      .subtract(now.schedule.firstAfterDays, 'days')
      .format('YYYY-MM-DD');
    const candidates = await this.saleInvoiceModel()
      .query()
      .modify('delivered')
      .modify('dueInvoices')
      .whereNull('writtenoffAt')
      .where('remindersMuted', false)
      .where('remindersSent', '<', now.schedule.limit)
      .where('dueDate', '<=', dueBy)
      // Due before reminders went on: only one already reminded carries on.
      .where((query) =>
        query
          .where('remindersSent', '>', 0)
          .orWhere('dueDate', '>=', now.since ?? now.today),
      )
      .where((query) =>
        query
          .whereNull('lastReminderOn')
          .orWhere('lastReminderOn', '<', now.today),
      )
      .select('id');

    let sent = 0;
    for (const { id } of candidates) {
      try {
        if (await this.remindInvoice(id, now, wording)) sent += 1;
      } catch (error) {
        // One invoice's failure doesn't hold up the rest; the next hour's
        // run tries it again.
        this.logger.warn(
          `Overdue reminder for invoice ${id} failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
    return sent;
  }

  /**
   * Sends one invoice its reminder, if one is due. The email is built
   * first; then the invoice row is locked and the schedule checked again,
   * so of two runs at once only one sends, and the count, the date, the
   * activity and the email go together or not at all.
   * @returns {Promise<boolean>} Whether a reminder went.
   */
  public async remindInvoice(
    saleInvoiceId: number,
    now: ReminderNow,
    wording: ReminderWording,
  ): Promise<boolean> {
    const invoice = await this.saleInvoiceModel()
      .query()
      .findById(saleInvoiceId);
    if (!invoice) return false;
    const decision = overdueReminderDue(reminderStateOf(invoice), now);
    if (decision.send === false) return false;

    const mail = await this.reminderMail.prepare(saleInvoiceId, {
      ...wording,
      overdueDays: decision.overdueDays,
    });
    if (!mail) {
      this.logger.log(
        `Skipped the overdue reminder for invoice ${invoice.invoiceNo} (${saleInvoiceId}): its customer has no email address.`,
      );
      return false;
    }

    return this.uow.withTransaction(async (trx: Knex.Transaction) => {
      const locked = await this.saleInvoiceModel()
        .query(trx)
        .findById(saleInvoiceId)
        .forUpdate();
      if (!locked) return false;
      const fresh = overdueReminderDue(reminderStateOf(locked), now);
      // Another run sent it, or the invoice changed since the email was built.
      if (
        fresh.send === false ||
        fresh.reminderNumber !== decision.reminderNumber
      ) {
        return false;
      }
      await this.saleInvoiceModel()
        .query(trx)
        .patch({
          remindersSent: fresh.reminderNumber,
          lastReminderOn: now.today,
        })
        .where('id', saleInvoiceId);

      await this.eventEmitter.emitAsync(events.saleInvoice.onMailReminderSent, {
        saleInvoiceId,
        saleInvoice: locked,
        reminderNumber: fresh.reminderNumber,
        overdueDays: fresh.overdueDays,
        to: mail.mailOptions.to as string[],
        trx,
      } as ISaleInvoiceReminderSentPayload);

      // Last, so a failed send rolls the count and the activity back.
      await this.reminderMail.send(mail);
      return true;
    });
  }
}
