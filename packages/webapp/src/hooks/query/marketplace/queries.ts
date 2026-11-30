import {
  useMutation,
  useQuery,
  useQueryClient,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query';
import useApiRequest from '../../useRequest';
import { apiKeysKeys } from '../api-keys/query-keys';
import { marketplaceKeys } from './query-keys';
import type {
  ApiScopeDescriptor,
  AppInstallation,
  InstallMarketplaceAppResponse,
  InstallMarketplaceAppValues,
  MarketplaceApp,
  MarketplaceAppsQuery,
  MarketplaceAppsResponse,
  UninstallMarketplaceAppResponse,
} from './types';
import { transformToCamelCase } from '@/utils';

/**
 * Unwraps an axios response and normalizes the snake_case payload the server
 * returns into the camelCase shape the webapp works with.
 * @param {{ data?: unknown }} response - The raw axios response.
 * @returns {T} The camelCased response payload.
 */
const toCamelCaseData = <T>(response: { data?: unknown }): T =>
  transformToCamelCase(response?.data) as T;

/**
 * Invalidates every query that a marketplace mutation can affect. Connecting
 * or removing an app mints or revokes an API key behind the scenes, so the
 * API keys list is refreshed alongside the marketplace queries.
 * @param {ReturnType<typeof useQueryClient>} queryClient - The query client.
 */
const commonInvalidateQueries = (
  queryClient: ReturnType<typeof useQueryClient>,
) => {
  queryClient.invalidateQueries({ queryKey: marketplaceKeys.all() });
  queryClient.invalidateQueries({ queryKey: marketplaceKeys.installations() });
  queryClient.invalidateQueries({ queryKey: apiKeysKeys.all() });
};

/**
 * Retrieves the published apps of the marketplace directory. Searching and
 * paging happen on the server, so the term typed in the search field belongs
 * in the query rather than in a client-side filter.
 * @param {MarketplaceAppsQuery} query - Optional search and paging parameters.
 * @param {UseQueryOptions} props - Optional react-query options.
 * @returns {UseQueryResult<MarketplaceAppsResponse>}
 */
export function useMarketplaceApps(
  query?: MarketplaceAppsQuery,
  props?: Omit<
    UseQueryOptions<MarketplaceAppsResponse>,
    'queryKey' | 'queryFn'
  >,
) {
  const apiRequest = useApiRequest();

  return useQuery({
    ...props,
    queryKey: marketplaceKeys.apps(query),
    queryFn: () =>
      apiRequest
        .get('marketplace/apps', { params: query })
        .then((res) => toCamelCaseData<MarketplaceAppsResponse>(res)),
  });
}

/**
 * Retrieves the details of the given marketplace app.
 * @param {string} slug - The app slug.
 * @param {UseQueryOptions} props - Optional react-query options.
 * @returns {UseQueryResult<MarketplaceApp>}
 */
export function useMarketplaceApp(
  slug: string | null | undefined,
  props?: Omit<UseQueryOptions<MarketplaceApp>, 'queryKey' | 'queryFn'>,
) {
  const apiRequest = useApiRequest();

  return useQuery({
    ...props,
    queryKey: marketplaceKeys.app(slug),
    queryFn: () =>
      apiRequest
        .get(`marketplace/apps/${slug}`)
        .then((res) => toCamelCaseData<MarketplaceApp>(res)),
    enabled: (props?.enabled ?? true) && !!slug,
  });
}

/**
 * Retrieves the apps the current organization has connected.
 * @param {UseQueryOptions} props - Optional react-query options.
 * @returns {UseQueryResult<AppInstallation[]>}
 */
export function useMarketplaceInstallations(
  props?: Omit<UseQueryOptions<AppInstallation[]>, 'queryKey' | 'queryFn'>,
) {
  const apiRequest = useApiRequest();

  return useQuery({
    ...props,
    queryKey: marketplaceKeys.installations(),
    queryFn: () =>
      apiRequest
        .get('marketplace/installations')
        .then((res) => toCamelCaseData<AppInstallation[]>(res)),
  });
}

/**
 * Retrieves the permissions an app can ask for, with their plain-language
 * labels for the consent screen and the risk tier the review console orders
 * them by. Tiering is server-owned so it cannot drift from the scope table;
 * `tier` and `implies` are absent against a server that predates it.
 * @param {UseQueryOptions} props - Optional react-query options.
 * @returns {UseQueryResult<ApiScopeDescriptor[]>}
 */
export function useApiKeyScopes(
  props?: Omit<UseQueryOptions<ApiScopeDescriptor[]>, 'queryKey' | 'queryFn'>,
) {
  const apiRequest = useApiRequest();

  return useQuery({
    ...props,
    queryKey: marketplaceKeys.scopes(),
    queryFn: () =>
      apiRequest
        .get('api-keys/scopes')
        .then((res) => toCamelCaseData<ApiScopeDescriptor[]>(res)),
  });
}

/**
 * Connects the given app to the current organization and returns the newly
 * minted API key. The plaintext key is only available on this response.
 * @param {UseMutationOptions} props - Optional react-query options.
 * @returns {UseMutationResult<InstallMarketplaceAppResponse>}
 */
export function useInstallMarketplaceApp(
  props?: UseMutationOptions<
    InstallMarketplaceAppResponse,
    Error,
    InstallMarketplaceAppValues
  >,
) {
  const queryClient = useQueryClient();
  const apiRequest = useApiRequest();

  return useMutation({
    ...props,
    mutationFn: ({ slug, scopes }: InstallMarketplaceAppValues) =>
      apiRequest
        .post(`marketplace/apps/${slug}/install`, { scopes })
        .then((res) => toCamelCaseData<InstallMarketplaceAppResponse>(res)),
    onSuccess: (data, values, onMutateResult, context) => {
      queryClient.invalidateQueries({
        queryKey: marketplaceKeys.app(values.slug),
      });
      commonInvalidateQueries(queryClient);
      props?.onSuccess?.(data, values, onMutateResult, context);
    },
  });
}

/**
 * Removes the given app from the current organization.
 * @param {UseMutationOptions} props - Optional react-query options.
 * @returns {UseMutationResult<UninstallMarketplaceAppResponse, Error, number>}
 */
export function useUninstallMarketplaceApp(
  props?: UseMutationOptions<UninstallMarketplaceAppResponse, Error, number>,
) {
  const queryClient = useQueryClient();
  const apiRequest = useApiRequest();

  return useMutation({
    ...props,
    mutationFn: (installationId: number) =>
      apiRequest
        .delete(`marketplace/installations/${installationId}`)
        .then((res) => toCamelCaseData<UninstallMarketplaceAppResponse>(res)),
    onSuccess: (data, values, onMutateResult, context) => {
      commonInvalidateQueries(queryClient);
      props?.onSuccess?.(data, values, onMutateResult, context);
    },
  });
}

/**
 * Widens an installation to the access its listing now asks for.
 * @returns {UseMutationResult<AppInstallation, Error, number>}
 */
export function useApproveInstallationScopes(
  props?: UseMutationOptions<AppInstallation, Error, number>,
) {
  const queryClient = useQueryClient();
  const apiRequest = useApiRequest();

  return useMutation({
    ...props,
    mutationFn: (installationId: number) =>
      apiRequest
        .post(`marketplace/installations/${installationId}/approve-scopes`)
        .then((res) => toCamelCaseData<AppInstallation>(res)),
    onSuccess: (data, values, onMutateResult, context) => {
      commonInvalidateQueries(queryClient);
      props?.onSuccess?.(data, values, onMutateResult, context);
    },
  });
}

/**
 * Asks the platform to sign a short-lived launch into an installed app.
 *
 * A mutation rather than a query because it mints a credential: it should
 * happen when someone chooses to open an app, not whenever a component
 * mounts, and the result must never be cached — a signed launch is valid for
 * about two minutes and reusing a stale one is a confusing failure.
 *
 * @returns {UseMutationResult<{ url: string; expiresAt: string }, Error, number>}
 */
export function useLaunchInstalledApp() {
  const apiRequest = useApiRequest();

  return useMutation<{ url: string; expiresAt: string }, Error, number>({
    mutationFn: (installationId: number) =>
      apiRequest
        .post(`marketplace/installations/${installationId}/launch`)
        .then((res) =>
          toCamelCaseData<{ url: string; expiresAt: string }>(res),
        ),
  });
}
