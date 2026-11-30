import type { ApiFetcher } from "./fetch-utils";
import { paths } from "./schema";
import { OpForPath, OpRequestBody, OpResponseBody } from "./utils";

export const API_KEYS_ROUTES = {
  LIST: "/api/api-keys",
  GENERATE: "/api/api-keys/generate",
  REVOKE: "/api/api-keys/{id}/revoke",
  ROTATE: "/api/api-keys/{id}/rotate",
  SCOPES: "/api/api-keys/scopes",
  USAGE: "/api/api-keys/{id}/usage",
} as const satisfies Record<string, keyof paths>;

export type ApiKeysList = OpResponseBody<
  OpForPath<typeof API_KEYS_ROUTES.LIST, "get">
>;
export type GenerateApiKeyBody = OpRequestBody<
  OpForPath<typeof API_KEYS_ROUTES.GENERATE, "post">
>;

/**
 * The generated key and its id. The plaintext key is returned by this call and
 * by no other: the server stores only its sha256 digest, so a caller that drops
 * this body has destroyed the credential it just created.
 */
export type GenerateApiKeyResponse = OpResponseBody<
  OpForPath<typeof API_KEYS_ROUTES.GENERATE, "post">
>;

export async function fetchApiKeys(fetcher: ApiFetcher): Promise<ApiKeysList> {
  const get = fetcher.path(API_KEYS_ROUTES.LIST).method("get").create();
  const { data } = await get({});
  return data;
}

export async function generateApiKey(
  fetcher: ApiFetcher,
  body: GenerateApiKeyBody,
): Promise<GenerateApiKeyResponse> {
  const post = fetcher.path(API_KEYS_ROUTES.GENERATE).method("post").create();
  const { data } = await post(body);
  return data;
}

export type RotateApiKeyBody = OpRequestBody<
  OpForPath<typeof API_KEYS_ROUTES.ROTATE, "post">
>;

/**
 * The successor key and when the rotated one stops working. As with generation,
 * the plaintext key is returned by this call and by no other.
 */
export type RotateApiKeyResponse = OpResponseBody<
  OpForPath<typeof API_KEYS_ROUTES.ROTATE, "post">
>;

export async function rotateApiKey(
  fetcher: ApiFetcher,
  id: number,
  body: RotateApiKeyBody = {},
): Promise<RotateApiKeyResponse> {
  const post = fetcher.path(API_KEYS_ROUTES.ROTATE).method("post").create();
  const { data } = await post({ id, ...body });
  return data;
}

export type ApiKeyUsage = OpResponseBody<
  OpForPath<typeof API_KEYS_ROUTES.USAGE, "get">
>;

export async function fetchApiKeyUsage(
  fetcher: ApiFetcher,
  id: number,
): Promise<ApiKeyUsage> {
  const get = fetcher.path(API_KEYS_ROUTES.USAGE).method("get").create();
  const { data } = await get({ id });
  return data;
}

export async function revokeApiKey(
  fetcher: ApiFetcher,
  id: number,
): Promise<void> {
  const put = fetcher.path(API_KEYS_ROUTES.REVOKE).method("put").create();
  await put({ id });
}
