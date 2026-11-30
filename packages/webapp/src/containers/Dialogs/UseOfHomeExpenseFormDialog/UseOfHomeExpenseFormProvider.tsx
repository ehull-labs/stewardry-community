import React, { createContext } from 'react';
import type { UseOfHomeExpenseRequest } from './types';
import { DialogContent } from '@/components';
import { Features } from '@/constants';
import { useAccounts, useBranches } from '@/hooks/query';
import {
  useCreateUseOfHomeExpense,
  useEditUseOfHomeExpense,
  useExpense,
} from '@/hooks/query/expenses';
import { useFeatureCan } from '@/hooks/state';

export type UseOfHomeExpenseFormContextValue = {
  dialogName: string;
  accounts: Record<string, any>[];
  branches: Record<string, any>[];
  isBranchesSuccess: boolean;
  /** The claim being edited, if any. */
  expenseId?: number;
  expense?: Record<string, any>;
  createUseOfHomeExpenseMutate: (
    values: UseOfHomeExpenseRequest,
  ) => Promise<unknown>;
  editUseOfHomeExpenseMutate: (
    args: [number, UseOfHomeExpenseRequest],
  ) => Promise<unknown>;
};

const UseOfHomeExpenseFormContext =
  createContext<UseOfHomeExpenseFormContextValue>(
    {} as UseOfHomeExpenseFormContextValue,
  );

interface UseOfHomeExpenseFormProviderProps {
  dialogName: string;
  expenseId?: number;
  children?: React.ReactNode;
}

/**
 * Loads what the use of home form needs: the chart of accounts, branches
 * and, when editing, the claim.
 */
export function UseOfHomeExpenseFormProvider({
  dialogName,
  expenseId,
  ...props
}: UseOfHomeExpenseFormProviderProps) {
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
  const { mutateAsync: createUseOfHomeExpenseMutate } =
    useCreateUseOfHomeExpense();
  const { mutateAsync: editUseOfHomeExpenseMutate } = useEditUseOfHomeExpense();

  const provider: UseOfHomeExpenseFormContextValue = {
    dialogName,
    accounts: accounts ?? [],
    branches: branches ?? [],
    isBranchesSuccess,
    expenseId,
    expense: expense as Record<string, any> | undefined,
    createUseOfHomeExpenseMutate,
    editUseOfHomeExpenseMutate,
  };

  return (
    <DialogContent
      isLoading={
        isAccountsLoading ||
        isBranchesLoading ||
        (!!expenseId && isExpenseLoading)
      }
    >
      <UseOfHomeExpenseFormContext.Provider value={provider} {...props} />
    </DialogContent>
  );
}

export const useUseOfHomeExpenseFormContext = () =>
  React.useContext(UseOfHomeExpenseFormContext);
