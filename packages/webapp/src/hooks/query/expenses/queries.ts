import {
  fetchExpenses,
  fetchExpense,
  createExpense,
  editExpense,
  deleteExpense,
  publishExpense,
  bulkDeleteExpenses,
  validateBulkDeleteExpenses,
} from '@bigcapital/sdk-ts';
import {
  useMutation,
  useQuery,
  useQueryClient,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query';
import { useRequestQuery } from '../../useQueryRequest';
import useApiRequest, { useApiFetcher } from '../../useRequest';
import { accountsKeys } from '../accounts/query-keys';
import { cashflowAccountsKeys } from '../cashflow-accounts/query-keys';
import { customersKeys } from '../customers/query-keys';
import { financialReportsKeys } from '../FinancialReports/query-keys';
import { itemsKeys } from '../items/query-keys';
import { settingsKeys } from '../settings/query-keys';
import { vendorsKeys } from '../vendors/query-keys';
import { expensesKeys } from './query-keys';
import type {
  CreateExpenseBody,
  EditExpenseBody,
  SavedExpense,
  Expense,
  GetExpensesQuery,
  ExpensesListResponse,
  BulkDeleteExpensesBody,
  ValidateBulkDeleteExpensesResponse,
} from '@bigcapital/sdk-ts';

const commonInvalidateQueries = (
  queryClient: ReturnType<typeof useQueryClient>,
) => {
  // Invalidate expenses.
  queryClient.invalidateQueries({ queryKey: expensesKeys.all() });

  // Invalidate customers.
  queryClient.invalidateQueries({ queryKey: customersKeys.all() });

  // Invalidate vendors.
  queryClient.invalidateQueries({ queryKey: vendorsKeys.all() });

  // Invalidate accounts.
  queryClient.invalidateQueries({ queryKey: accountsKeys.all() });

  // Invalidate items.
  queryClient.invalidateQueries({ queryKey: itemsKeys.all() });

  // Invalidate cashflow accounts.
  queryClient.invalidateQueries({
    queryKey: cashflowAccountsKeys.transactions(),
  });
  queryClient.invalidateQueries({
    queryKey: cashflowAccountsKeys.transactionsInfinity(),
  });

  // Invalidate settings.
  queryClient.invalidateQueries({ queryKey: settingsKeys.receipts() });

  // Invalidate financial reports.
  queryClient.invalidateQueries({ queryKey: financialReportsKeys.all() });
};

export function useCreateExpense(
  props?: UseMutationOptions<SavedExpense, Error, CreateExpenseBody>,
) {
  const queryClient = useQueryClient();
  const fetcher = useApiFetcher();
  return useMutation({
    ...props,
    mutationFn: (values: CreateExpenseBody) => createExpense(fetcher, values),
    onSuccess: () => {
      commonInvalidateQueries(queryClient);
    },
  });
}

export function useEditExpense(
  props?: UseMutationOptions<SavedExpense, Error, [number, EditExpenseBody]>,
) {
  const queryClient = useQueryClient();
  const fetcher = useApiFetcher();
  return useMutation({
    ...props,
    mutationFn: ([id, values]: [number, EditExpenseBody]) =>
      editExpense(fetcher, id, values),
    onSuccess: (_res, [id]) => {
      queryClient.invalidateQueries({ queryKey: expensesKeys.detail(id) });
      commonInvalidateQueries(queryClient);
    },
  });
}

export function useDeleteExpense(
  props?: UseMutationOptions<void, Error, number>,
) {
  const queryClient = useQueryClient();
  const fetcher = useApiFetcher();
  return useMutation({
    ...props,
    mutationFn: (id: number) => deleteExpense(fetcher, id),
    onSuccess: (_res, id) => {
      queryClient.invalidateQueries({ queryKey: expensesKeys.detail(id) });
      commonInvalidateQueries(queryClient);
    },
  });
}

export function usePublishExpense(
  props?: UseMutationOptions<void, Error, number>,
) {
  const queryClient = useQueryClient();
  const fetcher = useApiFetcher();
  return useMutation({
    ...props,
    mutationFn: (id: number) => publishExpense(fetcher, id),
    onSuccess: (_res, id) => {
      queryClient.invalidateQueries({ queryKey: expensesKeys.detail(id) });
      commonInvalidateQueries(queryClient);
    },
  });
}

export function useBulkDeleteExpenses(
  props?: UseMutationOptions<void, Error, BulkDeleteExpensesBody>,
) {
  const queryClient = useQueryClient();
  const fetcher = useApiFetcher();
  return useMutation({
    ...props,
    mutationFn: ({ ids, skipUndeletable = false }: BulkDeleteExpensesBody) =>
      bulkDeleteExpenses(fetcher, { ids, skipUndeletable }),
    onSuccess: () => {
      commonInvalidateQueries(queryClient);
    },
  });
}

export function useValidateBulkDeleteExpenses(
  props?: UseMutationOptions<
    ValidateBulkDeleteExpensesResponse,
    Error,
    number[]
  >,
) {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  return useMutation({
    ...props,
    mutationFn: (ids: number[]) =>
      validateBulkDeleteExpenses(fetcher, { ids, skipUndeletable: false }),
  });
}

export function useExpenses(
  query?: GetExpensesQuery | null,
  props?: Omit<UseQueryOptions<ExpensesListResponse>, 'queryKey' | 'queryFn'>,
) {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  return useQuery({
    ...props,
    queryKey: expensesKeys.list(query ?? undefined),
    queryFn: () => fetchExpenses(fetcher, query ?? {}),
  });
}

export function useExpense(
  id: number | null | undefined,
  props?: Omit<UseQueryOptions<Expense>, 'queryKey' | 'queryFn'>,
) {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  return useQuery({
    ...props,
    queryKey: expensesKeys.detail(id),
    queryFn: () => fetchExpense(fetcher, id!),
  });
}

export function useRefreshExpenses() {
  const queryClient = useQueryClient();
  return {
    refresh: () => {
      queryClient.invalidateQueries({ queryKey: expensesKeys.all() });
    },
  };
}

type MileageQuoteQuery = {
  paymentDate: string;
  vehicleType: string;
  miles: number;
  /** When editing a claim, so its own miles are not counted twice. */
  expenseId?: number;
};

export type MileageQuoteResponse = {
  vehicleType: string;
  miles: number;
  milesAlreadyClaimed: number;
  bands: Array<{ miles: number; rate: number; amount: number }>;
  amount: number;
  taxYear: { start: string; end: string };
};

/**
 * What a journey is worth at the HMRC flat rate, given the miles already
 * claimed this tax year.
 */
export function useMileageQuote(
  query: MileageQuoteQuery,
  props?: Record<string, unknown>,
) {
  return useRequestQuery<MileageQuoteResponse>(
    expensesKeys.mileageQuote(query),
    { method: 'get', url: 'expenses/mileage/quote', params: query },
    {
      select: (res: { data: MileageQuoteResponse }) => res.data,
      ...props,
    },
  );
}

export type CreateMileageExpenseBody = {
  paymentDate: string;
  vehicleType: string;
  miles: number;
  expenseAccountId: number;
  paymentAccountId: number;
  description?: string;
  referenceNo?: string;
  branchId?: number;
  projectId?: number;
  publish?: boolean;
};

/**
 * Records a journey as a flat-rate mileage expense.
 */
export function useCreateMileageExpense(
  props?: UseMutationOptions<unknown, Error, CreateMileageExpenseBody>,
) {
  const queryClient = useQueryClient();
  const apiRequest = useApiRequest();
  return useMutation({
    ...props,
    mutationFn: (values: CreateMileageExpenseBody) =>
      apiRequest.post('expenses/mileage', values),
    onSuccess: () => {
      commonInvalidateQueries(queryClient);
    },
  });
}

/**
 * Changes a mileage claim; the server works the allowance out again.
 */
export function useEditMileageExpense(
  props?: UseMutationOptions<
    unknown,
    Error,
    [number, CreateMileageExpenseBody]
  >,
) {
  const queryClient = useQueryClient();
  const apiRequest = useApiRequest();
  return useMutation({
    ...props,
    mutationFn: ([id, values]: [number, CreateMileageExpenseBody]) =>
      apiRequest.put(`expenses/mileage/${id}`, values),
    onSuccess: (_res, [id]) => {
      queryClient.invalidateQueries({ queryKey: expensesKeys.detail(id) });
      commonInvalidateQueries(queryClient);
    },
  });
}

type UseOfHomeQuoteQuery = {
  month: string;
  hours: number;
  /** When editing a claim, so it is not taken for the month's claim. */
  expenseId?: number;
};

export type UseOfHomeQuoteResponse = {
  month: string;
  hours: number;
  eligible: boolean;
  amount: number;
  minimumHours: number;
  existingClaimId: number | null;
};

/**
 * What a month's use of home claim is worth at the HMRC flat rate, and
 * whether the month is already claimed.
 */
export function useUseOfHomeQuote(
  query: UseOfHomeQuoteQuery,
  props?: Record<string, unknown>,
) {
  return useRequestQuery<UseOfHomeQuoteResponse>(
    expensesKeys.useOfHomeQuote(query),
    { method: 'get', url: 'expenses/use-of-home/quote', params: query },
    {
      select: (res: { data: UseOfHomeQuoteResponse }) => res.data,
      ...props,
    },
  );
}

export type UseOfHomeExpenseBody = {
  month: string;
  hours: number;
  paymentAccountId: number;
  description?: string;
  referenceNo?: string;
  branchId?: number;
  publish?: boolean;
};

/**
 * Claims a month's use of home at the flat rate.
 */
export function useCreateUseOfHomeExpense(
  props?: UseMutationOptions<unknown, Error, UseOfHomeExpenseBody>,
) {
  const queryClient = useQueryClient();
  const apiRequest = useApiRequest();
  return useMutation({
    ...props,
    mutationFn: (values: UseOfHomeExpenseBody) =>
      apiRequest.post('expenses/use-of-home', values),
    onSuccess: () => {
      commonInvalidateQueries(queryClient);
    },
  });
}

/**
 * Changes a use of home claim.
 */
export function useEditUseOfHomeExpense(
  props?: UseMutationOptions<unknown, Error, [number, UseOfHomeExpenseBody]>,
) {
  const queryClient = useQueryClient();
  const apiRequest = useApiRequest();
  return useMutation({
    ...props,
    mutationFn: ([id, values]: [number, UseOfHomeExpenseBody]) =>
      apiRequest.put(`expenses/use-of-home/${id}`, values),
    onSuccess: (_res, [id]) => {
      queryClient.invalidateQueries({ queryKey: expensesKeys.detail(id) });
      commonInvalidateQueries(queryClient);
    },
  });
}
