import {
  fetchOrganizationCurrent,
  buildOrganization,
  updateOrganization,
  fetchOrgBaseCurrencyMutateAbilities,
} from '@bigcapital/sdk-ts';
import {
  useMutation,
  useQuery,
  useQueryClient,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query';
import { useRequestQuery } from '../../useQueryRequest';
import { useApiFetcher } from '../../useRequest';
import useApiRequest from '../../useRequest';
import { organizationKeys } from './query-keys';
import type {
  OrganizationCurrent,
  UpdateOrganizationBody,
  BuildOrganizationBody,
  OrgBaseCurrencyMutateAbilitiesResponse,
} from '@bigcapital/sdk-ts';

/**
 * Retrieve organizations of the authenticated user.
 * Uses useRequestQuery because organization/all is not in OpenAPI schema.
 */
export function useOrganizations(props?: Record<string, unknown>) {
  return useRequestQuery(
    organizationKeys.all(),
    { method: 'get', url: `organization/all` },
    {
      select: (res: { data: { organizations: unknown[] } }) =>
        res.data.organizations,
      initialDataUpdatedAt: 0,
      initialData: {
        data: {
          organizations: [],
        },
      },
      ...props,
    },
  );
}

/**
 * Retrieve the current organization. Response keys are transformed to camelCase
 * to match the SDK types (the API serializes to snake_case).
 */
export function useCurrentOrganization(
  props?: Omit<UseQueryOptions<OrganizationCurrent>, 'queryKey' | 'queryFn'>,
) {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });

  return useQuery({
    ...props,
    queryKey: organizationKeys.current(),
    queryFn: () => fetchOrganizationCurrent(fetcher),
  });
}

/**
 * The current organization's metadata object.
 */
export function useCurrentOrganizationMetadata() {
  const { data } = useCurrentOrganization();
  return data?.metadata;
}

/**
 * The current organization's base currency code (e.g. "USD").
 */
export function useCurrentOrganizationBaseCurrency() {
  return useCurrentOrganizationMetadata()?.baseCurrency;
}

/**
 * The current organization's display name (empty string while loading).
 */
export function useCurrentOrganizationName() {
  return useCurrentOrganizationMetadata()?.name ?? '';
}

/**
 * Organization setup.
 */
export function useOrganizationSetup(
  props?: UseMutationOptions<void, Error, BuildOrganizationBody>,
) {
  const fetcher = useApiFetcher();
  const queryClient = useQueryClient();

  return useMutation({
    ...props,
    mutationFn: (values: BuildOrganizationBody) =>
      buildOrganization(fetcher, values) as Promise<void>,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.current() });
      queryClient.invalidateQueries({ queryKey: organizationKeys.all() });
      props?.onSuccess?.(...args);
    },
  });
}

/**
 * Saves the organization.
 */
export function useUpdateOrganization(
  props?: UseMutationOptions<void, Error, UpdateOrganizationBody>,
) {
  const queryClient = useQueryClient();
  const fetcher = useApiFetcher();

  return useMutation({
    ...props,
    mutationFn: (information: UpdateOrganizationBody) =>
      updateOrganization(fetcher, information),
    onSuccess: (...args) => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.current() });
      queryClient.invalidateQueries({ queryKey: organizationKeys.all() });
      props?.onSuccess?.(...args);
    },
  });
}

export function useOrgBaseCurrencyMutateAbilities(
  props?: Omit<
    UseQueryOptions<OrgBaseCurrencyMutateAbilitiesResponse>,
    'queryKey' | 'queryFn'
  >,
) {
  const fetcher = useApiFetcher();

  return useQuery({
    ...props,
    queryKey: organizationKeys.mutateAbilities(),
    queryFn: () => fetchOrgBaseCurrencyMutateAbilities(fetcher),
    select: (data: OrgBaseCurrencyMutateAbilitiesResponse) =>
      data?.abilities ?? [],
  });
}

/**
 * The organisation's verified company record.
 *
 * Not in the OpenAPI schema yet, so it goes through useRequestQuery like the
 * other hand-rolled organisation routes. Returns null for an organisation
 * that has never been verified, which the UI shows as an invitation rather
 * than an error.
 */
export function useCompanyProfile(props?: Record<string, unknown>) {
  return useRequestQuery(
    organizationKeys.companyProfile(),
    { method: 'get', url: `organization/company-profile` },
    {
      select: (res: { data: any }) => res.data ?? null,
      defaultData: null,
      ...props,
    },
  );
}

/**
 * Asks Companies House, now.
 *
 * Invalidates the organisation alongside the profile: verifying can change
 * the company name the rest of the app displays, and leaving the two out of
 * step would show a freshly verified name beside a stale one.
 */
export function useVerifyCompanyProfile(props?: Record<string, unknown>) {
  const queryClient = useQueryClient();
  const apiRequest = useApiRequest();

  return useMutation({
    mutationFn: (values: { companyNumber: string }) =>
      apiRequest.post('organization/company-profile/verify', {
        company_number: values.companyNumber,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: organizationKeys.companyProfile(),
      });
      queryClient.invalidateQueries({ queryKey: organizationKeys.current() });
    },
    ...props,
  });
}
