// @ts-nocheck
import { Button, Intent } from '@blueprintjs/core';
import { Form } from 'formik';
import intl from 'react-intl-universal';
import { useHistory } from 'react-router-dom';
import styled from 'styled-components';
import { REMINDER_PLACEHOLDERS } from './overdueReminders';
import {
  FormattedMessage as T,
  FFormGroup,
  FInputGroup,
  FSwitch,
  FTextArea,
} from '@/components';
import { PaymentTermsSelect } from '@/containers/Sales/Invoices/PaymentTermsSelect';

export interface PreferencesInvoicesFormProps {
  isSubmitting: boolean;
}

/**
 * Invoices preferences form.
 */
export function PreferencesInvoicesForm({
  isSubmitting,
}: PreferencesInvoicesFormProps) {
  const history = useHistory();

  // Handle close click.
  const handleCloseClick = () => {
    history.go(-1);
  };

  return (
    <Form>
      {/* ---------- Payment terms ----------  */}
      <FFormGroup
        name={'paymentTermsDays'}
        label={intl.get('payment_terms.label')}
        helperText={intl.get('pref.invoices.payment_terms.hint')}
        fastField={true}
      >
        <PaymentTermsSelect
          name={'paymentTermsDays'}
          noTermsLabel={intl.get('payment_terms.none')}
          fastField={true}
        />
      </FFormGroup>

      {/* ---------- Payment details ----------  */}
      <PaymentDetailsHeading>
        <h4>{intl.get('pref.invoices.payment_details')}</h4>
        <p className={'bp4-text-muted'}>
          {intl.get('pref.invoices.payment_details.hint')}
        </p>
      </PaymentDetailsHeading>

      <FFormGroup
        name={'paymentAccountName'}
        label={intl.get('pref.invoices.payment_details.account_name')}
        fastField={true}
      >
        <FInputGroup
          medium={true}
          name={'paymentAccountName'}
          fastField={true}
        />
      </FFormGroup>

      <FFormGroup
        name={'paymentSortCode'}
        label={intl.get('pref.invoices.payment_details.sort_code')}
        fastField={true}
      >
        <FInputGroup
          medium={true}
          name={'paymentSortCode'}
          placeholder={'00-00-00'}
          inputMode={'numeric'}
          fastField={true}
        />
      </FFormGroup>

      <FFormGroup
        name={'paymentAccountNumber'}
        label={intl.get('pref.invoices.payment_details.account_number')}
        fastField={true}
      >
        <FInputGroup
          medium={true}
          name={'paymentAccountNumber'}
          placeholder={'00000000'}
          inputMode={'numeric'}
          fastField={true}
        />
      </FFormGroup>

      <FFormGroup
        name={'paymentReference'}
        label={intl.get('pref.invoices.payment_details.reference')}
        helperText={intl.get('pref.invoices.payment_details.reference.hint')}
        fastField={true}
      >
        <FInputGroup medium={true} name={'paymentReference'} fastField={true} />
      </FFormGroup>

      {/* ---------- Overdue reminders ----------  */}
      <PaymentDetailsHeading>
        <h4>{intl.get('pref.invoices.overdue_reminders')}</h4>
        <p className={'bp4-text-muted'}>
          {intl.get('pref.invoices.overdue_reminders.hint')}
        </p>
      </PaymentDetailsHeading>

      <FFormGroup name={'overdueReminders'} fastField={true}>
        <FSwitch
          name={'overdueReminders'}
          label={intl.get('pref.invoices.overdue_reminders.enabled')}
          fastField={true}
        />
      </FFormGroup>

      <ReminderScheduleRow>
        <FFormGroup
          name={'overdueReminderFirstAfterDays'}
          label={intl.get('pref.invoices.overdue_reminders.first_after_days')}
          fastField={true}
        >
          <FInputGroup
            medium={true}
            name={'overdueReminderFirstAfterDays'}
            inputMode={'numeric'}
            fastField={true}
          />
        </FFormGroup>

        <FFormGroup
          name={'overdueReminderEveryDays'}
          label={intl.get('pref.invoices.overdue_reminders.every_days')}
          fastField={true}
        >
          <FInputGroup
            medium={true}
            name={'overdueReminderEveryDays'}
            inputMode={'numeric'}
            fastField={true}
          />
        </FFormGroup>

        <FFormGroup
          name={'overdueReminderLimit'}
          label={intl.get('pref.invoices.overdue_reminders.limit')}
          fastField={true}
        >
          <FInputGroup
            medium={true}
            name={'overdueReminderLimit'}
            inputMode={'numeric'}
            fastField={true}
          />
        </FFormGroup>
      </ReminderScheduleRow>

      <FFormGroup
        name={'overdueReminderSubject'}
        label={intl.get('pref.invoices.overdue_reminders.subject')}
        fastField={true}
      >
        <FInputGroup
          medium={true}
          name={'overdueReminderSubject'}
          fastField={true}
        />
      </FFormGroup>

      <FFormGroup
        name={'overdueReminderMessage'}
        label={intl.get('pref.invoices.overdue_reminders.message')}
        helperText={intl.get('pref.invoices.overdue_reminders.message.hint', {
          placeholders: REMINDER_PLACEHOLDERS.join(', '),
        })}
        fastField={true}
      >
        <FTextArea
          medium={true}
          name={'overdueReminderMessage'}
          fastField={true}
          fill={true}
          rows={10}
        />
      </FFormGroup>

      {/* ---------- Customer Notes ----------  */}
      <FFormGroup
        name={'customerNotes'}
        label={intl.get('pref.invoices.customerNotes.field')}
        fastField={true}
      >
        <FTextArea
          medium={true}
          name={'customerNotes'}
          fastField={true}
          fill={true}
        />
      </FFormGroup>

      {/* ---------- Terms & Conditions ----------  */}
      <FFormGroup
        name={'termsConditions'}
        label={intl.get('pref.invoices.termsConditions.field')}
        fastField={true}
      >
        <FTextArea
          medium={true}
          name={'termsConditions'}
          fastField={true}
          fill={true}
        />
      </FFormGroup>

      <CardFooterActions>
        <Button loading={isSubmitting} intent={Intent.PRIMARY} type="submit">
          <T id={'save'} />
        </Button>
        <Button onClick={handleCloseClick}>
          <T id={'close'} />
        </Button>
      </CardFooterActions>
    </Form>
  );
}

const PaymentDetailsHeading = styled.div`
  margin: 24px 0 12px;

  h4 {
    margin: 0 0 4px;
    font-weight: 600;
  }
  p {
    margin: 0;
  }
`;

const ReminderScheduleRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0 16px;

  .bp4-form-group {
    flex: 1 1 140px;
  }
`;

const CardFooterActions = styled.div`
  --x-color-border: #e0e7ea;

  .bp4-dark & {
    --x-color-border: rgba(255, 255, 255, 0.15);
  }
  padding-top: 16px;
  border-top: 1px solid var(--x-color-border);
  margin-top: 30px;

  .bp4-button {
    min-width: 70px;

    + .bp4-button {
      margin-left: 10px;
    }
  }
`;
