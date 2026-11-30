import React from 'react';
import { MileageExpenseForm } from './MileageExpenseForm';
import { MileageExpenseFormProvider } from './MileageExpenseFormProvider';

interface MileageExpenseFormDialogContentProps {
  dialogName: string;
  expenseId?: number;
}

export function MileageExpenseFormDialogContent({
  dialogName,
  expenseId,
}: MileageExpenseFormDialogContentProps) {
  return (
    <MileageExpenseFormProvider dialogName={dialogName} expenseId={expenseId}>
      <MileageExpenseForm />
    </MileageExpenseFormProvider>
  );
}
