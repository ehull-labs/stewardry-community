import intl from 'react-intl-universal';
import * as Yup from 'yup';
import { isValidReminderNumber } from './overdueReminders';
import {
  normaliseAccountNumber,
  normaliseSortCode,
} from '@/containers/BrandingTemplates/paymentDetails';

const reminderNumber = (max: number) =>
  Yup.string()
    .optional()
    .test(
      'reminder-number',
      () => intl.get('pref.invoices.overdue_reminders.number_invalid', { max }),
      (value) => isValidReminderNumber(value ?? undefined, 1, max),
    );

const Schema = Yup.object().shape({
  termsConditions: Yup.string().optional(),
  customerNotes: Yup.string().optional(),
  paymentTermsDays: Yup.string().optional(),

  // Payment details: blank clears a field.
  paymentAccountName: Yup.string().max(255).optional(),
  paymentSortCode: Yup.string()
    .optional()
    .test(
      'sort-code',
      () => intl.get('pref.invoices.payment_details.sort_code.invalid'),
      (value) => !value || /^\d{6}$/.test(normaliseSortCode(value)),
    ),
  paymentAccountNumber: Yup.string()
    .optional()
    .test(
      'account-number',
      () => intl.get('pref.invoices.payment_details.account_number.invalid'),
      (value) => !value || /^\d{8}$/.test(normaliseAccountNumber(value)),
    ),
  paymentReference: Yup.string().max(18).optional(),

  // Overdue reminders: a blank number is its default.
  overdueReminders: Yup.boolean(),
  overdueReminderFirstAfterDays: reminderNumber(365),
  overdueReminderEveryDays: reminderNumber(365),
  overdueReminderLimit: reminderNumber(10),
  overdueReminderSubject: Yup.string().max(255).optional(),
  overdueReminderMessage: Yup.string().max(5000).optional(),
});

export const PreferencesInvoiceFormSchema = Schema;
