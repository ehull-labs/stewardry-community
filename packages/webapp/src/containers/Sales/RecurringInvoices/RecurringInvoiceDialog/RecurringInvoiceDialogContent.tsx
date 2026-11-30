import {
  Button,
  Classes,
  DialogBody,
  DialogFooter,
  Intent,
  Position,
  Radio,
  Spinner,
} from '@blueprintjs/core';
import { Form, Formik, useFormikContext } from 'formik';
import moment from 'moment';
import React from 'react';
import { useHistory } from 'react-router-dom';
import {
  ACTION_OPTIONS,
  FREQUENCY_OPTIONS,
  UNIT_OPTIONS,
  contentFromProfile,
  describeSchedule,
  frequencyToSchedule,
  scheduleToFrequency,
  suggestedStartDate,
} from '../schedule';
import { recurringErrorMessage } from '../utils';
import type { Ends, Frequency, RecurringInvoiceContent } from '../schedule';
import type {
  RecurrenceUnit,
  RecurringInvoice,
  RecurringInvoiceAction,
  RecurringInvoiceBody,
} from '@bigcapital/sdk-ts';
import type { FormikErrors, FormikHelpers } from 'formik';
import {
  AppToaster,
  DialogFooterActions,
  FDateInput,
  FFormGroup,
  FHTMLSelect,
  FInputGroup,
  FRadioGroup,
  Icon,
  Stack,
} from '@/components';
import { useDialogContext } from '@/components/Dialog/DialogProvider';
import { useDateInputFormatter } from '@/hooks';
import {
  useCreateRecurringInvoice,
  useEditRecurringInvoice,
  useRecurringInvoice,
} from '@/hooks/query';
import { useDialogActions, useDrawerActions } from '@/hooks/state';

/**
 * What opens the dialog. To create, the caller passes the invoice's content
 * (from a saved invoice or the form) and its dates; to edit, the profile id.
 */
export type RecurringInvoiceDialogPayload =
  | {
      mode: 'create';
      content: RecurringInvoiceContent;
      /** The invoice it is made from; the schedule starts a period later. */
      invoiceDate?: string | null;
      /** Start on the invoice date itself (a new invoice that isn't saved). */
      startOnInvoiceDate?: boolean;
      dueDays?: number;
      /** Drawers to close once it is saved. */
      closeDrawers?: string[];
    }
  | { mode: 'edit'; profileId: number };

interface ScheduleValues {
  frequency: Frequency;
  customUnit: RecurrenceUnit;
  customInterval: string;
  startDate: string;
  ends: Ends;
  endDate: string;
  invoicesLimit: string;
  action: RecurringInvoiceAction;
  dueDays: string;
}

const today = () => moment().format('YYYY-MM-DD');

function initialValuesFor(
  payload: RecurringInvoiceDialogPayload,
  profile: RecurringInvoice | undefined,
): ScheduleValues {
  if (payload.mode === 'edit' && profile) {
    const frequency = scheduleToFrequency(profile.unit, profile.interval);
    return {
      frequency,
      customUnit: profile.unit,
      customInterval: String(profile.interval),
      startDate: profile.startDate,
      ends: profile.endDate
        ? 'on_date'
        : profile.invoicesLimit
          ? 'after'
          : 'never',
      endDate: profile.endDate ?? '',
      invoicesLimit: profile.invoicesLimit ? String(profile.invoicesLimit) : '',
      action: profile.action,
      dueDays: String(profile.dueDays ?? 0),
    };
  }
  const create = payload.mode === 'create' ? payload : undefined;
  const startDate = create?.startOnInvoiceDate
    ? create.invoiceDate && create.invoiceDate >= today()
      ? create.invoiceDate
      : today()
    : suggestedStartDate(create?.invoiceDate, 'month', 1, today());
  return {
    frequency: 'monthly',
    customUnit: 'month',
    customInterval: '1',
    startDate,
    ends: 'never',
    endDate: '',
    invoicesLimit: '',
    action: 'draft',
    dueDays: String(create?.dueDays ?? 0),
  };
}

function validate(
  values: ScheduleValues,
  editing: boolean,
): FormikErrors<ScheduleValues> {
  const errors: FormikErrors<ScheduleValues> = {};
  const interval = Number(values.customInterval);
  if (
    values.frequency === 'custom' &&
    (!Number.isInteger(interval) || interval < 1 || interval > 99)
  ) {
    errors.customInterval = 'Enter a whole number from 1 to 99.';
  }
  if (!values.startDate) {
    errors.startDate = 'Choose a start date.';
  } else if (!editing && values.startDate < today()) {
    errors.startDate = "The start date can't be in the past.";
  }
  if (values.ends === 'on_date') {
    if (!values.endDate) errors.endDate = 'Choose an end date.';
    else if (values.endDate < values.startDate) {
      errors.endDate = "The end date can't be before the start date.";
    }
  }
  const limit = Number(values.invoicesLimit);
  if (values.ends === 'after' && (!Number.isInteger(limit) || limit < 1)) {
    errors.invoicesLimit = 'Enter how many invoices to make.';
  }
  const dueDays = Number(values.dueDays);
  if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 365) {
    errors.dueDays = 'Enter a number of days from 0 to 365.';
  }
  return errors;
}

function scheduleBody(values: ScheduleValues) {
  const { unit, interval } = frequencyToSchedule(values.frequency, {
    unit: values.customUnit,
    interval: Number(values.customInterval),
  });
  return {
    unit,
    interval,
    startDate: values.startDate,
    endDate: values.ends === 'on_date' ? values.endDate : null,
    invoicesLimit:
      values.ends === 'after' ? Number(values.invoicesLimit) : null,
    action: values.action,
    dueDays: Number(values.dueDays),
  };
}

export function RecurringInvoiceDialogContent() {
  const { name, payload } = useDialogContext() as {
    name: string;
    payload: RecurringInvoiceDialogPayload;
  };
  const editing = payload?.mode === 'edit';
  const profileId = editing ? payload.profileId : null;
  const { data: profile, isLoading } = useRecurringInvoice(profileId);

  const { closeDialog } = useDialogActions();
  const { closeDrawer } = useDrawerActions();
  const history = useHistory();
  const { mutateAsync: createProfile } = useCreateRecurringInvoice();
  const { mutateAsync: editProfile } = useEditRecurringInvoice();

  if (!payload) return null;
  if (editing && (isLoading || !profile)) {
    return (
      <DialogBody>
        <Spinner size={30} />
      </DialogBody>
    );
  }

  const handleSubmit = async (
    values: ScheduleValues,
    { setSubmitting }: FormikHelpers<ScheduleValues>,
  ) => {
    try {
      if (payload.mode === 'edit' && profile) {
        const body = {
          ...contentFromProfile(profile),
          ...scheduleBody(values),
        } as RecurringInvoiceBody;
        await editProfile([profile.id, body]);
        AppToaster.show({
          message: 'The recurring invoice has been saved.',
          intent: Intent.SUCCESS,
        });
        closeDialog(name);
        return;
      }
      if (payload.mode === 'create') {
        const body = {
          ...payload.content,
          ...scheduleBody(values),
        } as RecurringInvoiceBody;
        const created = await createProfile(body);
        AppToaster.show({
          message:
            created?.invoicesMade > 0
              ? 'The recurring invoice has been saved and its first invoice made.'
              : 'The recurring invoice has been saved.',
          intent: Intent.SUCCESS,
        });
        closeDialog(name);
        (payload.closeDrawers ?? []).forEach((drawer) => closeDrawer(drawer));
        if (created?.id) history.push(`/recurring-invoices/${created.id}`);
      }
    } catch (error) {
      AppToaster.show({
        message: recurringErrorMessage(error),
        intent: Intent.DANGER,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Formik<ScheduleValues>
      initialValues={initialValuesFor(payload, profile)}
      validate={(values) => validate(values, editing)}
      onSubmit={handleSubmit}
    >
      <Form>
        <ScheduleFields
          editing={editing}
          lineCount={
            editing
              ? (profile?.entries?.length ?? 0)
              : payload.mode === 'create'
                ? payload.content.entries.length
                : 0
          }
          onCancel={() => closeDialog(name)}
        />
      </Form>
    </Formik>
  );
}

function ScheduleFields({
  editing,
  lineCount,
  onCancel,
}: {
  editing: boolean;
  lineCount: number;
  onCancel: () => void;
}) {
  const { values, isSubmitting } = useFormikContext<ScheduleValues>();
  const dateInputFormatter = useDateInputFormatter();
  const action = ACTION_OPTIONS.find((each) => each.value === values.action);
  const { unit, interval } = frequencyToSchedule(values.frequency, {
    unit: values.customUnit,
    interval: Number(values.customInterval) || 1,
  });
  const dateProps = {
    ...dateInputFormatter,
    popoverProps: { position: Position.BOTTOM_LEFT, minimal: true },
    inputProps: { leftIcon: <Icon icon={'date-range'} /> },
  };

  return (
    <>
      <DialogBody>
        <Stack spacing={0}>
          <p className={Classes.TEXT_MUTED} style={{ marginBottom: 16 }}>
            {editing
              ? 'Changes apply to invoices not yet made. Invoices already made stay as they are.'
              : `Each invoice copies this one's customer and ${lineCount} line${lineCount === 1 ? '' : 's'} exactly, at the prices shown, and is made at 06:00 on its date.`}
          </p>

          <FFormGroup name={'frequency'} label={'Repeat'} inline>
            <FHTMLSelect
              name={'frequency'}
              options={FREQUENCY_OPTIONS.map((each) => ({
                value: each.value,
                label: each.text,
              }))}
            />
          </FFormGroup>

          {values.frequency === 'custom' && (
            <FFormGroup
              name={'customInterval'}
              label={'Every'}
              inline
              helperText={describeSchedule(unit, interval)}
            >
              <div style={{ display: 'flex', gap: 8 }}>
                <FInputGroup
                  name={'customInterval'}
                  inputMode={'numeric'}
                  style={{ width: 70 }}
                />
                <FHTMLSelect
                  name={'customUnit'}
                  options={UNIT_OPTIONS.map((each) => ({
                    value: each.value,
                    label: each.text,
                  }))}
                />
              </div>
            </FFormGroup>
          )}

          <FFormGroup
            name={'startDate'}
            label={'First invoice'}
            inline
            helperText={
              editing
                ? 'Moving it changes when the next invoice is made.'
                : 'If this is today and it is past 06:00, the first invoice is made when you save.'
            }
          >
            <FDateInput name={'startDate'} {...dateProps} />
          </FFormGroup>

          <FFormGroup name={'ends'} label={'Ends'} inline>
            <FRadioGroup name={'ends'}>
              <Radio label={'Never'} value={'never'} />
              <Radio label={'On a date'} value={'on_date'} />
              <Radio label={'After a number of invoices'} value={'after'} />
            </FRadioGroup>
          </FFormGroup>

          {values.ends === 'on_date' && (
            <FFormGroup name={'endDate'} label={'Last date'} inline>
              <FDateInput name={'endDate'} {...dateProps} />
            </FFormGroup>
          )}
          {values.ends === 'after' && (
            <FFormGroup name={'invoicesLimit'} label={'Invoices'} inline>
              <FInputGroup
                name={'invoicesLimit'}
                inputMode={'numeric'}
                style={{ width: 90 }}
              />
            </FFormGroup>
          )}

          <FFormGroup
            name={'action'}
            label={'Each invoice'}
            inline
            helperText={action?.hint}
          >
            <FHTMLSelect
              name={'action'}
              options={ACTION_OPTIONS.map((each) => ({
                value: each.value,
                label: each.text,
              }))}
            />
          </FFormGroup>

          <FFormGroup
            name={'dueDays'}
            label={'Due after'}
            inline
            helperText={'Days after the invoice date; 0 is due on receipt.'}
          >
            <FInputGroup
              name={'dueDays'}
              inputMode={'numeric'}
              rightElement={<span className={Classes.TEXT_MUTED}>days</span>}
              style={{ width: 120 }}
            />
          </FFormGroup>
        </Stack>
      </DialogBody>

      <DialogFooter>
        <DialogFooterActions>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            type={'submit'}
            intent={Intent.PRIMARY}
            loading={isSubmitting}
            style={{ minWidth: 100 }}
          >
            {editing ? 'Save' : 'Make recurring'}
          </Button>
        </DialogFooterActions>
      </DialogFooter>
    </>
  );
}
