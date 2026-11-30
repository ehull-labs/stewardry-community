import { Intent } from '@blueprintjs/core';
import { css } from '@emotion/css';
import { Formik, Form, FormikHelpers } from 'formik';
import { sumBy, isEmpty, defaultTo } from 'lodash';
import React from 'react';
import intl from 'react-intl-universal';
import { useHistory } from 'react-router-dom';
import {
  InvoiceExchangeRateSync,
  InvoiceNoSyncSettingsToForm,
  InvoicePaymentTermsSync,
} from './components';
import { InvoiceFloatingActions } from './InvoiceFloatingActions';
import {
  getCreateInvoiceFormSchema,
  getEditInvoiceFormSchema,
} from './InvoiceForm.schema';
import { InvoiceFormActions } from './InvoiceFormActions';
import { InvoiceFormDialogs } from './InvoiceFormDialogs';
import { InvoiceFormFooter } from './InvoiceFormFooter';
import { InvoiceFormHeader } from './InvoiceFormHeader';
import { useInvoiceFormContext } from './InvoiceFormProvider';
import { InvoiceFormTopBar } from './InvoiceFormTopBar';
import { InvoiceItemsEntriesEditorField } from './InvoiceItemsEntriesEditorField';
import {
  transformToEditForm,
  defaultInvoice,
  transformErrors,
  transformValueToRequest,
  resetFormState,
  withDefaultPaymentTerms,
} from './utils';
import type { InvoiceFormValues } from './utils';
import type { RecurringInvoiceBody } from '@bigcapital/sdk-ts';
import { AppToaster, Box } from '@/components';
import { PageForm } from '@/components/PageForm';
import { withDashboardActions } from '@/containers/Dashboard/withDashboardActions';
import { isFilledLine } from '@/containers/Entries/freeTextLine';
import {
  contentFromInvoice,
  scheduleOfProfile,
} from '@/containers/Sales/RecurringInvoices/schedule';
import { recurringErrorMessage } from '@/containers/Sales/RecurringInvoices/utils';
import {
  useCurrentOrganizationBaseCurrency,
  useEditRecurringInvoice,
} from '@/hooks/query';
import { compose, orderingLinesIndexes, transactionNumber } from '@/utils';

type InvoiceFormRootProps = Record<string, never>;

/**
 * Invoice form.
 */
function InvoiceFormRoot({}: InvoiceFormRootProps) {
  const baseCurrency = useCurrentOrganizationBaseCurrency();

  const history = useHistory();

  // Invoice form context.
  const {
    isNewMode,
    invoice,
    estimateId,
    newInvoice,
    createInvoiceMutate,
    editInvoiceMutate,
    submitPayload,
    saleInvoiceState,
    invoiceSettings,
    recurringProfile,
    isRecurring,
    customers,
  } = useInvoiceFormContext();
  const { mutateAsync: editRecurringMutate } = useEditRecurringInvoice();

  const invoiceNextNumber = invoiceSettings?.nextNumber as number | undefined;
  const invoiceNumberPrefix = invoiceSettings?.numberPrefix as
    | string
    | undefined;
  const invoiceAutoIncrementMode = invoiceSettings?.autoIncrement as
    | boolean
    | undefined;
  const invoiceCustomerNotes = invoiceSettings?.customerNotes as
    | string
    | undefined;
  const invoiceTermsConditions = invoiceSettings?.termsConditions as
    | string
    | undefined;

  // Invoice number.
  const invoiceNumber = transactionNumber(
    invoiceNumberPrefix,
    invoiceNextNumber,
  );
  // The customer a new invoice starts with, if any (from an estimate).
  const newCustomerId = Array.isArray(newInvoice)
    ? undefined
    : newInvoice.customerId;

  // Form initial values.
  const isEditMode = !isEmpty(invoice) && !!invoice;
  const initialValues: InvoiceFormValues = recurringProfile
    ? transformToEditForm(
        recurringProfile as unknown as Parameters<
          typeof transformToEditForm
        >[0],
      )
    : isEditMode
      ? transformToEditForm(invoice)
      : withDefaultPaymentTerms(
          {
            ...defaultInvoice,
            // If the auto-increment mode is enabled, take the next invoice
            // number from the settings.
            ...(invoiceAutoIncrementMode && {
              invoiceNo: invoiceNumber,
            }),
            entries: orderingLinesIndexes(defaultInvoice.entries),
            currencyCode: baseCurrency ?? '',
            invoiceMessage: defaultTo(invoiceCustomerNotes, ''),
            termsConditions: defaultTo(invoiceTermsConditions, ''),
            pdfTemplateId: saleInvoiceState?.defaultTemplateId ?? '',
            ...(Array.isArray(newInvoice) ? {} : newInvoice),
          },
          customers.find((c) => String(c.id) === String(newCustomerId))
            ?.paymentTermsDays,
          invoiceSettings?.paymentTermsDays,
        );
  // Handles form submit.
  const handleSubmit = (
    values: InvoiceFormValues,
    { setSubmitting, setErrors, resetForm }: FormikHelpers<InvoiceFormValues>,
  ) => {
    setSubmitting(true);

    // Lines with an item, and free-text lines.
    const entries = values.entries.filter(isFilledLine);
    const totalQuantity = sumBy(entries, (entry) =>
      parseInt(String(entry.quantity)),
    );

    // Throw danger toaster in case total quantity equals zero.
    if (totalQuantity === 0) {
      AppToaster.show({
        message: intl.get('quantity_cannot_be_zero_or_empty'),
        intent: Intent.DANGER,
      });
      setSubmitting(false);
      return;
    }
    // A recurring invoice keeps its schedule; only its content changes, and
    // only for invoices not yet made.
    if (isRecurring && recurringProfile) {
      const body = {
        ...contentFromInvoice(transformValueToRequest(values)),
        ...scheduleOfProfile(recurringProfile),
      } as RecurringInvoiceBody;
      editRecurringMutate([recurringProfile.id, body])
        .then(() => {
          AppToaster.show({
            message:
              'The recurring invoice has been saved. Invoices it makes from now on use these lines.',
            intent: Intent.SUCCESS,
          });
          setSubmitting(false);
          history.push(`/recurring-invoices/${recurringProfile.id}`);
        })
        .catch((error: unknown) => {
          AppToaster.show({
            message: recurringErrorMessage(error),
            intent: Intent.DANGER,
          });
          setSubmitting(false);
        });
      return;
    }
    // Transformes the values of the form to request.
    const form = {
      ...transformValueToRequest(values),
      delivered: submitPayload?.deliver ?? false,
      fromEstimateId: estimateId ? Number(estimateId) : undefined,
    };
    // Handle the request success.
    const onSuccess = () => {
      AppToaster.show({
        message: intl.get(
          isNewMode
            ? 'the_invoice_has_been_created_successfully'
            : 'the_invoice_has_been_edited_successfully',
          { number: values.invoiceNo },
        ),
        intent: Intent.SUCCESS,
      });
      setSubmitting(false);

      if (submitPayload?.redirect) {
        history.push('/invoices');
      }
      if (submitPayload?.resetForm) {
        resetFormState({ resetForm, initialValues, values });
      }
    };
    // Handle the request error.
    const onError = ({
      data: { errors },
    }: {
      data: { errors: Array<{ type: string }> };
    }) => {
      if (errors) {
        transformErrors(errors, { setErrors });
      }
      setSubmitting(false);
    };
    if (isEditMode && invoice) {
      editInvoiceMutate([invoice.id, form]).then(onSuccess).catch(onError);
    } else {
      createInvoiceMutate(form).then(onSuccess).catch(onError);
    }
  };
  // Create invoice form schema.
  const CreateInvoiceFormSchema = getCreateInvoiceFormSchema();

  // Edit invoice form schema.
  const EditInvoiceFormSchema = getEditInvoiceFormSchema();

  return (
    <Formik<InvoiceFormValues>
      validationSchema={
        isNewMode ? CreateInvoiceFormSchema : EditInvoiceFormSchema
      }
      initialValues={initialValues}
      onSubmit={handleSubmit}
    >
      <Form
        className={css({
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
        })}
      >
        <PageForm flex={1}>
          <PageForm.Body>
            <InvoiceFormTopBar />
            <InvoiceFormHeader />

            <Box p="18px 32px 0">
              <InvoiceFormActions />
              <InvoiceItemsEntriesEditorField />
            </Box>
            <InvoiceFormFooter />
          </PageForm.Body>

          <PageForm.Footer>
            <InvoiceFloatingActions />
          </PageForm.Footer>

          {/*---------- Dialogs ----------*/}
          <InvoiceFormDialogs />

          {/*---------- Effects ----------*/}
          {/* Neither applies to a recurring invoice: its number and rate
              are taken when each invoice is made. */}
          {!isRecurring && <InvoiceNoSyncSettingsToForm />}
          {!isRecurring && <InvoiceExchangeRateSync />}
          {!isRecurring && <InvoicePaymentTermsSync />}
        </PageForm>
      </Form>
    </Formik>
  );
}

export const InvoiceForm = compose(withDashboardActions)(InvoiceFormRoot);
