import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { ISettingsSavingPayload } from '@/modules/Settings/Settings.types';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { OverdueReminderClock } from './OverdueReminderClock';
import {
  isRemindersOn,
  REMINDER_SETTINGS,
  REMINDER_SETTINGS_GROUP,
  remindersSinceOnSave,
} from './OverdueReminderSettings';

/**
 * Records the local date overdue reminders are turned on, and clears it when
 * they go off, so only invoices due from that day get a first reminder.
 */
@Injectable()
export class OverdueRemindersSinceSubscriber {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly clock: OverdueReminderClock,
  ) {}

  @OnEvent(events.settings.onSaving)
  async recordRemindersSince({
    options,
    settingsStore,
  }: ISettingsSavingPayload) {
    const wasOn = isRemindersOn(
      settingsStore.get({
        group: REMINDER_SETTINGS_GROUP,
        key: REMINDER_SETTINGS.enabled,
      }),
    );
    const metadata = await this.tenancyContext.getTenantMetadata();
    const { today } = this.clock.localTime(metadata?.timezone);
    const since = remindersSinceOnSave(options, wasOn, today);

    if (since === undefined) return;

    settingsStore.set({
      group: REMINDER_SETTINGS_GROUP,
      key: REMINDER_SETTINGS.since,
      value: since,
    });
  }
}
