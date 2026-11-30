import React from 'react';
import { UseOfHomeExpenseForm } from './UseOfHomeExpenseForm';
import { UseOfHomeExpenseFormProvider } from './UseOfHomeExpenseFormProvider';

interface UseOfHomeExpenseFormDialogContentProps {
  dialogName: string;
  expenseId?: number;
}

export function UseOfHomeExpenseFormDialogContent({
  dialogName,
  expenseId,
}: UseOfHomeExpenseFormDialogContentProps) {
  return (
    <UseOfHomeExpenseFormProvider dialogName={dialogName} expenseId={expenseId}>
      <UseOfHomeExpenseForm />
    </UseOfHomeExpenseFormProvider>
  );
}
