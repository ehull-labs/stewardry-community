import { Model } from 'objection';
import { TenantBaseModel } from '@/modules/System/models/TenantBaseModel';
import type { ItemEntry } from '@/modules/TransactionItemEntry/models/ItemEntry';
import type { RecurrenceUnit } from '../RecurringSchedule';
import { parseCalendarDates } from '../calendarDate';
import type { RecurringInvoiceOccurrence } from './RecurringInvoiceOccurrence';

/** What an Occurrence does with the invoice it makes. */
export enum RecurringInvoiceAction {
  Draft = 'draft',
  Post = 'post',
  PostAndEmail = 'post_and_email',
}

export enum RecurringProfileStatus {
  Active = 'active',
  Paused = 'paused',
  Finished = 'finished',
}

/** The items_entries reference type of a profile's lines. */
export const RECURRING_PROFILE_REFERENCE_TYPE = 'RecurringInvoiceProfile';

/**
 * A Recurring Profile: a saved invoice and a schedule. The screens call these
 * "Recurring invoices".
 */
export class RecurringInvoiceProfile extends TenantBaseModel {
  public readonly id!: number;
  public customerId!: number;
  public currencyCode!: string;
  public branchId!: number | null;
  public warehouseId!: number | null;
  public projectId!: number | null;
  public pdfTemplateId!: number | null;
  public referenceNo!: string | null;
  public invoiceMessage!: string | null;
  public termsConditions!: string | null;
  public isInclusiveTax!: boolean;
  public discount!: number | null;
  public discountType!: string | null;
  public adjustment!: number | null;

  public action!: RecurringInvoiceAction;
  public dueDays!: number;

  public unit!: RecurrenceUnit;
  public interval!: number;
  public startDate!: string;
  public endDate!: string | null;
  public invoicesLimit!: number | null;

  public status!: RecurringProfileStatus;
  public nextOccurrenceIndex!: number;
  public nextOccurrenceDate!: string | null;
  public invoicesMade!: number;

  public userId!: number | null;
  public readonly createdAt!: string;
  public readonly updatedAt!: string;

  public entries?: ItemEntry[];
  public occurrences?: RecurringInvoiceOccurrence[];

  static get tableName() {
    return 'recurring_invoice_profiles';
  }

  static get timestamps() {
    return ['createdAt', 'updatedAt'];
  }

  $parseDatabaseJson(json: Record<string, unknown>) {
    return parseCalendarDates(super.$parseDatabaseJson(json), [
      'startDate',
      'endDate',
      'nextOccurrenceDate',
    ]);
  }

  static get relationMappings() {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const {
      ItemEntry,
    } = require('../../TransactionItemEntry/models/ItemEntry');
    const { Customer } = require('../../Customers/models/Customer');
    const {
      RecurringInvoiceOccurrence,
    } = require('./RecurringInvoiceOccurrence');
    const { SaleInvoice } = require('../../SaleInvoices/models/SaleInvoice');
    /* eslint-enable @typescript-eslint/no-require-imports */

    return {
      entries: {
        relation: Model.HasManyRelation,
        modelClass: ItemEntry,
        join: {
          from: 'recurring_invoice_profiles.id',
          to: 'items_entries.referenceId',
        },
        filter(builder) {
          builder.where('reference_type', RECURRING_PROFILE_REFERENCE_TYPE);
          builder.orderBy('index', 'ASC');
        },
      },
      customer: {
        relation: Model.BelongsToOneRelation,
        modelClass: Customer,
        join: {
          from: 'recurring_invoice_profiles.customerId',
          to: 'contacts.id',
        },
        filter(query) {
          query.where('contact_service', 'Customer');
        },
      },
      occurrences: {
        relation: Model.HasManyRelation,
        modelClass: RecurringInvoiceOccurrence,
        join: {
          from: 'recurring_invoice_profiles.id',
          to: 'recurring_invoice_occurrences.profileId',
        },
      },
      generatedInvoices: {
        relation: Model.HasManyRelation,
        modelClass: SaleInvoice,
        join: {
          from: 'recurring_invoice_profiles.id',
          to: 'sales_invoices.recurringProfileId',
        },
      },
    };
  }
}
