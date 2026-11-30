import {
  fetchRecurringInvoices,
  fetchRecurringInvoice,
  fetchRecurringGeneratedInvoices,
  createRecurringInvoice,
  editRecurringInvoice,
  deleteRecurringInvoice,
  pauseRecurringInvoice,
  resumeRecurringInvoice,
  runRecurringInvoiceNow,
} from '@bigcapital/sdk-ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApiFetcher } from '../../useRequest';
import { invoicesKeys } from '../invoices/query-keys';
import { recurringInvoicesKeys } from './query-keys';
import type {
  RecurringInvoice,
  RecurringInvoiceBody,
  RecurringInvoiceOccurrence,
} from '@bigcapital/sdk-ts';

/**
 * Everything a change to a recurring invoice can touch: the profiles, and the
 * invoices list, since saving or "run now" can make an invoice.
 */
function useInvalidate() {
  const queryClient = useQueryClient();
  return (id?: number) => {
    queryClient.invalidateQueries({ queryKey: recurringInvoicesKeys.all() });
    if (id != null) {
      queryClient.invalidateQueries({
        queryKey: recurringInvoicesKeys.detail(id),
      });
      queryClient.invalidateQueries({
        queryKey: recurringInvoicesKeys.invoices(id),
      });
    }
    queryClient.invalidateQueries({ queryKey: invoicesKeys.all() });
    queryClient.invalidateQueries({ queryKey: [invoicesKeys.detail(0)[0]] });
  };
}

export function useRecurringInvoices() {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  return useQuery({
    queryKey: recurringInvoicesKeys.list(),
    queryFn: async () =>
      (await fetchRecurringInvoices(fetcher)).recurringInvoices,
  });
}

export function useRecurringInvoice(id: number | null | undefined) {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  return useQuery({
    queryKey: recurringInvoicesKeys.detail(id),
    queryFn: () => fetchRecurringInvoice(fetcher, id as number),
    enabled: id != null,
  });
}

export function useRecurringGeneratedInvoices(id: number | null | undefined) {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  return useQuery({
    queryKey: recurringInvoicesKeys.invoices(id),
    queryFn: async () =>
      (await fetchRecurringGeneratedInvoices(fetcher, id as number))
        .saleInvoices,
    enabled: id != null,
  });
}

export function useCreateRecurringInvoice() {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  const invalidate = useInvalidate();
  return useMutation<RecurringInvoice, unknown, RecurringInvoiceBody>({
    mutationFn: (values) => createRecurringInvoice(fetcher, values),
    onSuccess: (profile) => invalidate(profile?.id),
  });
}

export function useEditRecurringInvoice() {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  const invalidate = useInvalidate();
  return useMutation<RecurringInvoice, unknown, [number, RecurringInvoiceBody]>(
    {
      mutationFn: ([id, values]) => editRecurringInvoice(fetcher, id, values),
      onSuccess: (_profile, [id]) => invalidate(id),
    },
  );
}

export function useDeleteRecurringInvoice() {
  const fetcher = useApiFetcher();
  const invalidate = useInvalidate();
  return useMutation<void, unknown, number>({
    mutationFn: (id) => deleteRecurringInvoice(fetcher, id),
    onSuccess: (_data, id) => invalidate(id),
  });
}

export function usePauseRecurringInvoice() {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  const invalidate = useInvalidate();
  return useMutation<RecurringInvoice, unknown, number>({
    mutationFn: (id) => pauseRecurringInvoice(fetcher, id),
    onSuccess: (_data, id) => invalidate(id),
  });
}

export function useResumeRecurringInvoice() {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  const invalidate = useInvalidate();
  return useMutation<RecurringInvoice, unknown, number>({
    mutationFn: (id) => resumeRecurringInvoice(fetcher, id),
    onSuccess: (_data, id) => invalidate(id),
  });
}

export function useRunRecurringInvoiceNow() {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  const invalidate = useInvalidate();
  return useMutation<RecurringInvoiceOccurrence, unknown, number>({
    mutationFn: (id) => runRecurringInvoiceNow(fetcher, id),
    onSuccess: (_data, id) => invalidate(id),
  });
}
