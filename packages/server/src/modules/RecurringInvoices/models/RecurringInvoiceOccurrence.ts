import { TenantBaseModel } from '@/modules/System/models/TenantBaseModel';
import { parseCalendarDates } from '../calendarDate';

export enum OccurrenceStatus {
  Generated = 'generated',
  Failed = 'failed',
}

/** One scheduled date of a Recurring Profile, and what came of it. */
export class RecurringInvoiceOccurrence extends TenantBaseModel {
  public readonly id!: number;
  public profileId!: number;
  public occurrenceDate!: string;
  public status!: OccurrenceStatus;
  public saleInvoiceId!: number | null;
  public failureReason!: string | null;
  public readonly createdAt!: string;
  public readonly updatedAt!: string;

  static get tableName() {
    return 'recurring_invoice_occurrences';
  }

  static get timestamps() {
    return ['createdAt', 'updatedAt'];
  }

  $parseDatabaseJson(json: Record<string, unknown>) {
    return parseCalendarDates(super.$parseDatabaseJson(json), [
      'occurrenceDate',
    ]);
  }
}
