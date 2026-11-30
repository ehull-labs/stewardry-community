import { Intent } from '@blueprintjs/core';
import { Formik, FormikHelpers } from 'formik';
import * as R from 'ramda';
import { useEffect } from 'react';
import intl from 'react-intl-universal';
import { transferObjectOptionsToArray } from '../Accountant/utils';
import {
  overdueRemindersFromForm,
  overdueRemindersToForm,
  type OverdueReminderSettings,
} from './overdueReminders';
import { PreferencesInvoiceFormSchema } from './PreferencesInvoiceForm.schema';
import { usePreferencesInvoiceFormContext } from './PreferencesInvoiceFormBoot';
import { PreferencesInvoicesForm } from './PreferencesInvoicesForm';
import type { InvoicesPreferencesFormValues } from './types';
import type { WithDashboardActionsProps } from '@/containers/Dashboard/withDashboardActions';
import { AppToaster } from '@/components';
import {
  formatSortCode,
  normaliseAccountNumber,
  normaliseSortCode,
} from '@/containers/BrandingTemplates/paymentDetails';
import { withDashboardActions } from '@/containers/Dashboard/withDashboardActions';
import { toPaymentTermsDays } from '@/containers/Sales/Invoices/paymentTerms';
import { useSaveSettings } from '@/hooks/query';
import { compose, transformToForm, transfromToSnakeCase } from '@/utils';

const paymentTermsSettingToForm = (value: unknown): string => {
  const days = toPaymentTermsDays(value);
  return days === null ? '' : String(days);
};

const defaultValues: InvoicesPreferencesFormValues = {
  termsConditions: '',
  customerNotes: '',
  paymentTermsDays: '',
  paymentAccountName: '',
  paymentSortCode: '',
  paymentAccountNumber: '',
  paymentReference: '',
  ...overdueRemindersToForm({}),
};

type PreferencesInvoiceFormPageInnerProps = Pick<
  WithDashboardActionsProps,
  'changePreferencesPageTitle'
>;

/**
 * Preferences - Invoices.
 */
function PreferencesInvoiceFormPageInner({
  // #withDashboardActions
  changePreferencesPageTitle,
}: PreferencesInvoiceFormPageInnerProps) {
  const { invoiceSettings } = usePreferencesInvoiceFormContext();
  // Save settings.
  const { mutateAsync: saveSettingMutate } = useSaveSettings();

  useEffect(() => {
    changePreferencesPageTitle(intl.get('preferences.invoices'));
  }, [changePreferencesPageTitle]);

  // Initial values.
  const initialValues = {
    ...defaultValues,
    ...transformToForm(invoiceSettings, defaultValues),
    // Saved blank, the setting reads back as null.
    paymentTermsDays: paymentTermsSettingToForm(
      invoiceSettings?.paymentTermsDays,
    ),
    // Saved as six digits, shown as 00-00-00.
    paymentSortCode: formatSortCode(
      String(invoiceSettings?.paymentSortCode ?? ''),
    ),
    // Off until turned on; the default schedule and wording until edited.
    ...overdueRemindersToForm(
      (invoiceSettings ?? {}) as OverdueReminderSettings,
    ),
  };
  // Handle the form submit.
  const handleFormSubmit = (
    values: InvoicesPreferencesFormValues,
    { setSubmitting }: FormikHelpers<InvoicesPreferencesFormValues>,
  ) => {
    const options = R.compose(
      transferObjectOptionsToArray,
      transfromToSnakeCase,
    )({
      salesInvoices: {
        ...values,
        ...overdueRemindersFromForm(values),
        paymentSortCode: normaliseSortCode(values.paymentSortCode),
        paymentAccountNumber: normaliseAccountNumber(
          values.paymentAccountNumber,
        ),
      },
    });

    // Handle request success.
    const onSuccess = () => {
      AppToaster.show({
        message: intl.get('preferences.invoices.success_message'),
        intent: Intent.SUCCESS,
      });
      setSubmitting(false);
    };
    // Handle request error.
    const onError = () => {
      setSubmitting(false);
    };
    saveSettingMutate({ options }).then(onSuccess).catch(onError);
  };

  return (
    <Formik<InvoicesPreferencesFormValues>
      initialValues={initialValues}
      validationSchema={PreferencesInvoiceFormSchema}
      onSubmit={handleFormSubmit}
      component={PreferencesInvoicesForm}
    />
  );
}

export const PreferencesInvoiceFormPage = compose(withDashboardActions)(
  PreferencesInvoiceFormPageInner,
);
