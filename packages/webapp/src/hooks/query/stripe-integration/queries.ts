import {
  fetchConnectStripeAccount,
  fetchRefreshStripeAccount,
} from '@bigcapital/sdk-ts';
import {
  useMutation,
  useQueryClient,
  UseMutationOptions,
  UseMutationResult,
} from '@tanstack/react-query';
import { useApiFetcher } from '../../useRequest';
import { paymentServicesKeys } from '../payment-services/query-keys';
import type {
  ConnectStripeAccountResponse,
  RefreshStripeAccountResponse,
} from '@bigcapital/sdk-ts';

// Connect Stripe (Stripe-hosted onboarding)
// ------------------------------------
export const useConnectStripeAccount = (
  options?: UseMutationOptions<ConnectStripeAccountResponse, Error, void>,
): UseMutationResult<ConnectStripeAccountResponse, Error, void> => {
  const fetcher = useApiFetcher();

  return useMutation({
    mutationFn: () => fetchConnectStripeAccount(fetcher),
    ...options,
  });
};

// Refresh the connected Stripe account status
// ------------------------------------
export const useRefreshStripeAccount = (
  options?: UseMutationOptions<RefreshStripeAccountResponse, Error, void>,
): UseMutationResult<RefreshStripeAccountResponse, Error, void> => {
  const fetcher = useApiFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => fetchRefreshStripeAccount(fetcher),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: paymentServicesKeys.state() });
      queryClient.invalidateQueries({ queryKey: paymentServicesKeys.list() });
    },
    ...options,
  });
};
