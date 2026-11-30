import { useMutation } from '@tanstack/react-query';
import useApiRequest from '../../useRequest';
import { transformToCamelCase } from '@/utils';

export interface BillingLaunch {
  url: string;
  expiresAt: string;
}

/**
 * Signs a launch into the billing service. A mutation, never a query: a signed
 * link lasts two minutes, so one must not be cached.
 */
export function useLaunchBilling() {
  const apiRequest = useApiRequest();

  return useMutation<BillingLaunch, Error, void>({
    mutationFn: () =>
      apiRequest
        .post('billing/launch')
        .then((res) => transformToCamelCase(res.data) as BillingLaunch),
  });
}
