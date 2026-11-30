import type { TaxType } from '@/interfaces/TaxRates';
import type {
  CreateExpenseBody,
  EditExpenseBody,
  Expense,
  SavedExpense,
  SettingsGroup,
} from '@bigcapital/sdk-ts';
import type React from 'react';

export type ExpenseEntry = {
  index?: number | null;
  amount: string | number;
  expenseAccountId: string | number;
  description: string;
  landedCost: boolean | number;
  projectId: string | number;
  taxRateId: string | number;
};

export type ExpenseFormValues = {
  paymentAccountId: string | number;
  payeeId: string | number | null;
  paymentDate: string;
  description: string;
  referenceNo: string;
  currencyCode: string;
  publish: boolean | '';
  branchId: string | number;
  exchangeRate: number;
  inclusiveExclusiveTax: TaxType;
  categories: ExpenseEntry[];
  attachments: unknown[];
};

export type ExpenseSubmitPayload = {
  redirect?: boolean;
  publish?: boolean;
  resetForm?: boolean;
};

export type ExpenseErrorResponse = {
  type: string;
  indexes?: number[];
  meta?: unknown[];
};

export type ExpenseFormContext = {
  isNewMode: boolean;
  expenseId: number;
  submitPayloadRef: React.MutableRefObject<ExpenseSubmitPayload>;
  currencies: Record<string, any>[];
  customers: Record<string, any>[];
  expense: Expense | undefined;
  accounts: Record<string, any>[];
  branches: Record<string, any>[];
  projects: Record<string, any>[];
  taxRates: Array<Record<string, any> & { id: number; rate: number }>;
  isCurrenciesLoading: boolean;
  isExpenseLoading: boolean;
  isCustomersLoading: boolean;
  isAccountsLoading: boolean;
  isBranchesSuccess: boolean;
  isBranchesLoading: boolean;
  createExpenseMutate: (data: CreateExpenseBody) => Promise<SavedExpense>;
  editExpenseMutate: ([id, data]: [
    number,
    EditExpenseBody,
  ]) => Promise<SavedExpense>;
  setSubmitPayload: (payload: ExpenseSubmitPayload) => void;
  expenseSettings: SettingsGroup | undefined;
};
