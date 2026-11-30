import { Intent } from '@blueprintjs/core';
import { Form, Formik, type FormikHelpers } from 'formik';
import moment from 'moment';
import React from 'react';
import intl from 'react-intl-universal';
import { UseOfHomeExpenseFormSchema } from './UseOfHomeExpense.schema';
import { UseOfHomeExpenseFloatingActions } from './UseOfHomeExpenseFloatingActions';
import { UseOfHomeExpenseFormFields } from './UseOfHomeExpenseFormFields';
import { useUseOfHomeExpenseFormContext } from './UseOfHomeExpenseFormProvider';
import {
  defaultUseOfHomeExpense,
  transformExpenseToUseOfHomeForm,
  transformUseOfHomeFormToRequest,
} from './utils';
import type { UseOfHomeExpenseFormValues } from './types';
import { AppToaster } from '@/components';
import { useDialogActions } from '@/hooks/state/dashboard';

const ERROR_MESSAGES: Record<string, string> = {
  USE_OF_HOME_TOO_FEW_HOURS: 'use_of_home.error.too_few_hours',
  USE_OF_HOME_MONTH_ALREADY_CLAIMED: 'use_of_home.error.month_claimed',
  USE_OF_HOME_ACCOUNT_NOT_FOUND: 'use_of_home.error.no_account',
  USE_OF_HOME_BUSINESS_TYPE: 'use_of_home.error.business_type',
  PAYMENT_ACCOUNT_HAS_INVALID_TYPE: 'use_of_home.error.paid_from_type',
};

type ApiError = {
  response?: {
    data?: {
      errors?: Array<{ type: string; payload?: { expenseId?: number } }>;
    };
  };
};

export function UseOfHomeExpenseForm() {
  const {
    dialogName,
    expenseId,
    expense,
    branches,
    isBranchesSuccess,
    createUseOfHomeExpenseMutate,
    editUseOfHomeExpenseMutate,
  } = useUseOfHomeExpenseFormContext();
  const { closeDialog } = useDialogActions();

  const primaryBranch = isBranchesSuccess
    ? branches.find((b) => b.primary) || branches[0]
    : undefined;

  const initialValues: UseOfHomeExpenseFormValues =
    expenseId && expense
      ? transformExpenseToUseOfHomeForm(
          expense as Parameters<typeof transformExpenseToUseOfHomeForm>[0],
        )
      : {
          ...defaultUseOfHomeExpense(moment().format('YYYY-MM-DD')),
          branchId: primaryBranch?.id ?? '',
        };

  const handleSubmit = (
    values: UseOfHomeExpenseFormValues,
    { setSubmitting }: FormikHelpers<UseOfHomeExpenseFormValues>,
  ) => {
    const request = transformUseOfHomeFormToRequest(values);
    const save = expenseId
      ? editUseOfHomeExpenseMutate([expenseId, request])
      : createUseOfHomeExpenseMutate(request);

    save
      .then(() => {
        AppToaster.show({
          message: intl.get(
            expenseId ? 'use_of_home.toast.updated' : 'use_of_home.toast.saved',
            { month: moment(values.month, 'YYYY-MM').format('MMMM YYYY') },
          ),
          intent: Intent.SUCCESS,
        });
        closeDialog(dialogName);
      })
      .catch((error: ApiError) => {
        const errors = error?.response?.data?.errors ?? [];
        const known = errors.find((e) => ERROR_MESSAGES[e.type]);
        AppToaster.show({
          message: intl.get(
            known ? ERROR_MESSAGES[known.type] : 'use_of_home.error.generic',
            { expenseId: known?.payload?.expenseId },
          ),
          intent: Intent.DANGER,
        });
        setSubmitting(false);
      });
  };

  return (
    <Formik
      enableReinitialize={true}
      validationSchema={UseOfHomeExpenseFormSchema}
      initialValues={initialValues}
      onSubmit={handleSubmit}
    >
      <Form>
        <UseOfHomeExpenseFormFields />
        <UseOfHomeExpenseFloatingActions />
      </Form>
    </Formik>
  );
}
