import React, { createContext } from 'react';
import type { MileageExpenseFormContextValue } from './types';
import { DialogContent } from '@/components';
import { Features } from '@/constants';
import { useAccounts, useBranches } from '@/hooks/query';
import {
  useCreateMileageExpense,
  useEditMileageExpense,
  useExpense,
} from '@/hooks/query/expenses';
import { useFeatureCan } from '@/hooks/state';

const MileageExpenseFormContext = createContext<MileageExpenseFormContextValue>(
  {} as MileageExpenseFormContextValue,
);

interface MileageExpenseFormProviderProps {
  dialogName: string;
  /** The mileage claim being edited, if any. */
  expenseId?: number;
  children?: React.ReactNode;
}

/**
 * Loads what the mileage form needs: the chart of accounts, branches and,
 * when editing, the claim.
 */
export function MileageExpenseFormProvider({
  dialogName,
  expenseId,
  ...props
}: MileageExpenseFormProviderProps) {
  const { featureCan } = useFeatureCan();
  const isBranchFeatureCan = featureCan(Features.Branches);

  const { data: accounts, isLoading: isAccountsLoading } = useAccounts();
  const {
    data: branches,
    isLoading: isBranchesLoading,
    isSuccess: isBranchesSuccess,
  } = useBranches({}, { enabled: isBranchFeatureCan });

  const { data: expense, isLoading: isExpenseLoading } = useExpense(expenseId, {
    enabled: !!expenseId,
  });
  const { mutateAsync: createMileageExpenseMutate } = useCreateMileageExpense();
  const { mutateAsync: editMileageExpenseMutate } = useEditMileageExpense();

  const provider: MileageExpenseFormContextValue = {
    dialogName,
    accounts: accounts ?? [],
    branches: branches ?? [],
    isBranchesSuccess,
    createMileageExpenseMutate,
    editMileageExpenseMutate,
    expenseId,
    expense,
  };

  return (
    <DialogContent
      isLoading={
        isAccountsLoading ||
        isBranchesLoading ||
        (!!expenseId && isExpenseLoading)
      }
    >
      <MileageExpenseFormContext.Provider value={provider} {...props} />
    </DialogContent>
  );
}

export const useMileageExpenseFormContext = () =>
  React.useContext(MileageExpenseFormContext);
