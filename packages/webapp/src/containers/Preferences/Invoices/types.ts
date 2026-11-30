import type { OverdueRemindersFormValues } from './overdueReminders';

export interface InvoicesPreferencesFormValues
  extends OverdueRemindersFormValues {
  termsConditions: string;
  customerNotes: string;
  /** Default payment terms in days, as a string; '' is none. */
  paymentTermsDays: string;

  // Payment details, printed on invoices once filled in.
  paymentAccountName: string;
  /** As typed or shown, 00-00-00; saved as six digits. */
  paymentSortCode: string;
  paymentAccountNumber: string;
  /** Blank quotes the invoice number. */
  paymentReference: string;
}
