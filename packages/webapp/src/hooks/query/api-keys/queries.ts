import {
  fetchApiKeyUsage,
  fetchApiKeys,
  generateApiKey,
  revokeApiKey,
  rotateApiKey,
} from '@bigcapital/sdk-ts';
import {
  useMutation,
  useQuery,
  useQueryClient,
  UseMutationOptions,
  UseQueryOptions,
} from '@tanstack/react-query';
import { useApiFetcher } from '../../useRequest';
import { apiKeysKeys } from './query-keys';
import type {
  ApiKeyUsage,
  ApiKeysList,
  GenerateApiKeyBody,
  GenerateApiKeyResponse,
  RotateApiKeyResponse,
} from '@bigcapital/sdk-ts';

/**
 * The api-keys responses go through the global snake_case serializer, so
 * `lastUsedAt` arrives as `last_used_at` and silently reads as undefined
 * without this. It hid two bugs at once: last-used showed "Never" for a key
 * that had just been used, and `moment(undefined)` renders *now*, so the
 * generated-at column showed today's date for every key regardless of age.
 */
const CAMEL_CASE = { enableCamelCaseTransform: true };

const commonInvalidateQueries = (
  queryClient: ReturnType<typeof useQueryClient>,
) => {
  queryClient.invalidateQueries({ queryKey: apiKeysKeys.all() });
};

export function useApiKeys(
  props?: Omit<UseQueryOptions<ApiKeysList>, 'queryKey' | 'queryFn'>,
) {
  const fetcher = useApiFetcher(CAMEL_CASE);
  return useQuery({
    ...props,
    queryKey: apiKeysKeys.list(),
    queryFn: () => fetchApiKeys(fetcher),
  });
}

/**
 * Generates an api key and resolves with it. The mutation result carries the
 * plaintext key, which the server returns here and nowhere else — it persists
 * only the digest — so the caller must show it before the dialog closes.
 */
export function useGenerateApiKey(
  props?: UseMutationOptions<GenerateApiKeyResponse, Error, GenerateApiKeyBody>,
) {
  const client = useQueryClient();
  const fetcher = useApiFetcher(CAMEL_CASE);

  return useMutation({
    ...props,
    mutationFn: (values: GenerateApiKeyBody) => generateApiKey(fetcher, values),
    onSuccess: () => commonInvalidateQueries(client),
  });
}

/**
 * Recent calls made with one api key. Enabled only when a key is selected, so
 * opening the page does not fetch a log per row.
 */
export function useApiKeyUsage(
  apiKeyId: number | null,
  props?: Omit<UseQueryOptions<ApiKeyUsage>, 'queryKey' | 'queryFn'>,
) {
  const fetcher = useApiFetcher(CAMEL_CASE);

  return useQuery({
    ...props,
    queryKey: apiKeysKeys.usage(apiKeyId),
    queryFn: () => fetchApiKeyUsage(fetcher, apiKeyId as number),
    enabled: apiKeyId !== null,
  });
}

/**
 * Rotates an api key, resolving with its successor. Like generation, the
 * plaintext key reaches the client here and nowhere else, so the caller has to
 * show it before the dialog closes.
 */
export function useRotateApiKey(
  props?: UseMutationOptions<
    RotateApiKeyResponse,
    Error,
    { id: number; graceDays?: number }
  >,
) {
  const client = useQueryClient();
  const fetcher = useApiFetcher(CAMEL_CASE);

  return useMutation({
    ...props,
    mutationFn: ({ id, graceDays }: { id: number; graceDays?: number }) =>
      rotateApiKey(fetcher, id, graceDays === undefined ? {} : { graceDays }),
    onSuccess: () => commonInvalidateQueries(client),
  });
}

export function useRevokeApiKey(
  props?: UseMutationOptions<void, Error, number>,
) {
  const client = useQueryClient();
  const fetcher = useApiFetcher(CAMEL_CASE);

  return useMutation({
    ...props,
    mutationFn: (id: number) => revokeApiKey(fetcher, id),
    onSuccess: () => commonInvalidateQueries(client),
  });
}
