/** Occurrences run at 06:00 in the organisation's time zone. */
export const OCCURRENCE_HOUR = 6;

export const ERRORS = {
  START_DATE_IN_PAST: 'RECURRING_START_DATE_IN_PAST',
  END_BEFORE_START: 'RECURRING_END_BEFORE_START',
  DATE_INVALID: 'RECURRING_DATE_INVALID',
  CUSTOMER_INACTIVE: 'RECURRING_CUSTOMER_INACTIVE',
  NOT_ACTIVE: 'RECURRING_PROFILE_NOT_ACTIVE',
  NOT_PAUSED: 'RECURRING_PROFILE_NOT_PAUSED',
  NOTHING_FAILED: 'RECURRING_NOTHING_FAILED',
};

export const RecurringInvoicesQueue = 'RecurringInvoicesQueue';
export const RunDueRecurringInvoicesJob = 'RunDueRecurringInvoices';

export interface RunDueRecurringInvoicesPayload {
  organizationId: string;
  userId: number;
}

export const RecordRecurringInvoiceBounceJob = 'RecordRecurringInvoiceBounce';

/** A generated invoice's email bounced; record it in its organisation. */
export interface RecordRecurringInvoiceBouncePayload {
  organizationId: string;
  userId: number;
  saleInvoiceId: number;
  reason: string;
}

/**
 * Postmark metadata on a recurring invoice's email. Postmark sends these
 * back with a bounce, so the bounce can be traced to its invoice.
 */
export const POSTMARK_METADATA = {
  organizationId: 'stewardry-org',
  saleInvoiceId: 'stewardry-invoice',
};

/** The SMTP headers that set Postmark metadata on a message. */
export const postmarkMetadataHeaders = (
  organizationId: string,
  saleInvoiceId: number,
): Record<string, string> => ({
  [`X-PM-Metadata-${POSTMARK_METADATA.organizationId}`]: organizationId,
  [`X-PM-Metadata-${POSTMARK_METADATA.saleInvoiceId}`]: String(saleInvoiceId),
});
