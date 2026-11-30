import { Injectable } from '@nestjs/common';
import { RecurringClock } from '@/modules/RecurringInvoices/RecurringClock';

/**
 * Tells the time in an organisation's time zone for overdue reminders. Its
 * own provider, so a spec can set the reminders' clock on its own.
 */
@Injectable()
export class OverdueReminderClock extends RecurringClock {}
