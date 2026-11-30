import { Intent } from '@blueprintjs/core';
import { Form, Formik, type FormikHelpers } from 'formik';
import React from 'react';
import intl from 'react-intl-universal';
import { MileageExpenseFormSchema } from './MileageExpense.schema';
import { MileageExpenseFloatingActions } from './MileageExpenseFloatingActions';
import { MileageExpenseFormFields } from './MileageExpenseFormFields';
import { useMileageExpenseFormContext } from './MileageExpenseFormProvider';
import {
  defaultMileageExpense,
  transformExpenseToMileageForm,
  transformMileageFormToRequest,
} from './utils';
import type { MileageExpenseFormValues } from './types';
import { AppToaster } from '@/components';
import { useDialogActions } from '@/hooks/state/dashboard';

const ERROR_MESSAGES: Record<string, string> = {
  PAYMENT_ACCOUNT_HAS_INVALID_TYPE: 'mileage.error.paid_from_type',
  EXPENSES_ACCOUNT_HAS_INVALID_TYPE: 'mileage.error.expense_account_type',
  SOME_ACCOUNTS_NOT_FOUND: 'mileage.error.accounts_not_found',
  EXPENSE_IS_NOT_MILEAGE_CLAIM: 'mileage.error.not_a_claim',
};

export function MileageExpenseForm() {
  const {
    dialogName,
    createMileageExpenseMutate,
    editMileageExpenseMutate,
    expenseId,
    expense,
    branches,
    isBranchesSuccess,
  } = useMileageExpenseFormContext();
  const { closeDialog } = useDialogActions();

  const primaryBranch = isBranchesSuccess
    ? branches.find((b) => b.primary) || branches[0]
    : undefined;

  const initialValues: MileageExpenseFormValues =
    expenseId && expense
      ? transformExpenseToMileageForm(
          expense as Parameters<typeof transformExpenseToMileageForm>[0],
        )
      : {
          ...defaultMileageExpense,
          branchId: primaryBranch?.id ?? '',
        };

  const handleSubmit = (
    values: MileageExpenseFormValues,
    { setSubmitting }: FormikHelpers<MileageExpenseFormValues>,
  ) => {
    const request = transformMileageFormToRequest(values);
    const save = expenseId
      ? editMileageExpenseMutate([expenseId, request])
      : createMileageExpenseMutate(request);

    save
      .then(() => {
        AppToaster.show({
          message: intl.get(
            expenseId ? 'mileage.toast.updated' : 'mileage.toast.saved',
            { miles: values.miles },
          ),
          intent: Intent.SUCCESS,
        });
        closeDialog(dialogName);
      })
      .catch(
        (error: {
          response?: { data?: { errors?: Array<{ type: string }> } };
        }) => {
          const errors = error?.response?.data?.errors ?? [];
          const known = errors.find((e) => ERROR_MESSAGES[e.type]);
          AppToaster.show({
            message: intl.get(
              known ? ERROR_MESSAGES[known.type] : 'mileage.error.generic',
            ),
            intent: Intent.DANGER,
          });
          setSubmitting(false);
        },
      );
  };

  return (
    <Formik
      enableReinitialize={true}
      validationSchema={MileageExpenseFormSchema}
      initialValues={initialValues}
      onSubmit={handleSubmit}
    >
      <Form>
        <MileageExpenseFormFields />
        <MileageExpenseFloatingActions />
      </Form>
    </Formik>
  );
}
