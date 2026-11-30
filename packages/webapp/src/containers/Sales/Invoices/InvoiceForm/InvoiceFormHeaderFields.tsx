import { Position, Classes } from '@blueprintjs/core';
import { css } from '@emotion/css';
import { Theme, useTheme } from '@emotion/react';
import classNames from 'classnames';
import { useFormikContext } from 'formik';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import {
  invoiceTermsFieldValue,
  resolveDefaultPaymentTerms,
} from '../paymentTerms';
import { PaymentTermsSelect } from '../PaymentTermsSelect';
import {
  InvoiceExchangeRateInputField,
  InvoiceProjectSelectButton,
} from './components';
import { InvoiceFormInvoiceNumberField } from './InvoiceFormInvoiceNumberField';
import { useInvoiceFormContext } from './InvoiceFormProvider';
import { customerNameFieldShouldUpdate } from './utils';
import type { InvoiceFormValues } from './utils';
import {
  FFormGroup,
  FormattedMessage as T,
  CustomerDrawerLink,
  FieldRequiredHint,
  FeatureCan,
  CustomersSelect,
  Stack,
  FInputGroup,
  Icon,
  FDateInput,
} from '@/components';
import { Features } from '@/constants';
import { useCustomerUpdateExRate } from '@/containers/Entries/withExRateItemEntriesPriceRecalc';
import {
  ProjectsSelect,
  ProjectBillableEntriesLink,
} from '@/containers/Projects/components';
import { useDateInputFormatter } from '@/hooks';

const getInvoiceFieldsStyle = (theme: Theme & { bpPrefix?: string }) => css`
  .${theme.bpPrefix}-form-group {
    margin-bottom: 0;

    &.${theme.bpPrefix}-inline {
      max-width: 450px;
    }
    .${theme.bpPrefix}-label {
      min-width: 150px;
      font-weight: 500;
    }
    .${theme.bpPrefix}-form-content {
      width: 100%;
    }
  }
`;

/**
 * Invoice form header fields.
 */
export function InvoiceFormHeaderFields() {
  const theme = useTheme();
  const { projects, isRecurring } = useInvoiceFormContext();
  const { values } = useFormikContext<InvoiceFormValues>();
  const invoiceFieldsClassName = getInvoiceFieldsStyle(theme);
  const dateInputFormatter = useDateInputFormatter();

  return (
    <Stack spacing={18} flex={1} className={invoiceFieldsClassName}>
      {/* ----------- Customer name ----------- */}
      <InvoiceFormCustomerSelect />

      {/* A recurring invoice takes its dates and number when each invoice is
          made, and the exchange rate of that day. */}
      {!isRecurring && (
        <>
          {/* ----------- Exchange rate ----------- */}
          <InvoiceExchangeRateInputField />

          {/* ----------- Invoice date ----------- */}
          <FFormGroup
            name={'invoiceDate'}
            label={intl.get('invoice_date')}
            labelInfo={<FieldRequiredHint />}
            inline
            fastField
          >
            <FDateInput
              name={'invoiceDate'}
              {...dateInputFormatter}
              popoverProps={{
                position: Position.BOTTOM_LEFT,
                minimal: true,
                fill: true,
              }}
              inputProps={{
                leftIcon: <Icon icon={'date-range'} />,
              }}
              fill
              fastField
            />
          </FFormGroup>

          {/* ----------- Payment terms ----------- */}
          <FFormGroup
            name={'paymentTerms'}
            label={intl.get('payment_terms.label')}
            inline
            fastField
          >
            <PaymentTermsSelect
              name={'paymentTerms'}
              value={values.paymentTerms}
              custom
              fastField
            />
          </FFormGroup>

          {/* ----------- Due date ----------- */}
          <FFormGroup
            name={'dueDate'}
            label={intl.get('due_date')}
            labelInfo={<FieldRequiredHint />}
            inline
            fastField
          >
            <FDateInput
              name={'dueDate'}
              {...dateInputFormatter}
              popoverProps={{
                position: Position.BOTTOM_LEFT,
                minimal: true,
                fill: true,
              }}
              inputProps={{
                leftIcon: <Icon icon={'date-range'} />,
                fill: true,
              }}
              fill
              fastField
            />
          </FFormGroup>

          {/* ----------- Invoice number ----------- */}
          <InvoiceFormInvoiceNumberField />
        </>
      )}

      {/* ----------- Reference ----------- */}
      <FFormGroup name={'referenceNo'} label={intl.get('reference')} inline>
        <FInputGroup name={'referenceNo'} />
      </FFormGroup>

      {/*------------ Project name -----------*/}
      <FeatureCan feature={Features.Projects}>
        <FFormGroup
          name={'projectId'}
          label={intl.get('invoice.project_name.label')}
          inline={true}
          className={classNames('form-group--select-list', Classes.FILL)}
        >
          <>
            <ProjectsSelect
              name={'projectId'}
              projects={projects}
              input={InvoiceProjectSelectButton}
              popoverFill={true}
            />
            {values?.projectId && (
              <ProjectBillableEntriesLink projectId={values?.projectId}>
                <T id={'add_billable_entries'} />
              </ProjectBillableEntriesLink>
            )}
          </>
        </FFormGroup>
      </FeatureCan>
    </Stack>
  );
}

/**
 * Customer select field of the invoice form.
 * @returns {React.ReactNode}
 */
function InvoiceFormCustomerSelect() {
  const { values, setFieldValue } = useFormikContext<InvoiceFormValues>();
  const { customers, invoiceSettings } = useInvoiceFormContext();

  const updateEntries = useCustomerUpdateExRate();

  // Handles the customer item change.
  const handleItemChange = (customer: {
    id: number;
    currencyCode: string;
    paymentTermsDays?: number | null;
  }) => {
    // If the customer id has changed change the customer id and currency code.
    if (values.customerId !== customer.id) {
      setFieldValue('customerId', customer.id);
      setFieldValue('currencyCode', customer.currencyCode);
      // The customer's payment terms, then the organisation's, set the due date.
      setFieldValue(
        'paymentTerms',
        invoiceTermsFieldValue(
          resolveDefaultPaymentTerms(
            customer.paymentTermsDays,
            invoiceSettings?.paymentTermsDays,
          ),
        ),
      );
    }
    updateEntries(customer);
  };

  return (
    <FFormGroup
      name={'customerId'}
      label={intl.get('customer_name')}
      inline={true}
      labelInfo={<FieldRequiredHint />}
      fastField={true}
    >
      <>
        <CustomersSelect
          name={'customerId'}
          items={customers}
          placeholder={<T id={'select_customer_account'} />}
          onItemChange={handleItemChange}
          allowCreate={true}
          fastField={true}
          shouldUpdate={customerNameFieldShouldUpdate}
          shouldUpdateDeps={{ items: customers }}
        />
        {values.customerId && (
          <CustomerButtonLink customerId={values.customerId}>
            <T id={'view_customer_details'} />
          </CustomerButtonLink>
        )}
      </>
    </FFormGroup>
  );
}

const CustomerButtonLink = styled(CustomerDrawerLink)`
  font-size: 11px;
  margin-top: 6px;
`;
