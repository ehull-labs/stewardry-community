import type { OpArgType } from 'openapi-typescript-fetch';
import type { ApiFetcher } from '../fetch-utils';
import type { paths } from '../schema';
import { OpForPath, OpQueryParams, OpResponseBody } from '../utils';

export const SELF_EMPLOYMENT_SUMMARY_ROUTE =
  '/api/reports/self-employment-summary' as const satisfies keyof paths;

type Op = OpForPath<typeof SELF_EMPLOYMENT_SUMMARY_ROUTE, 'get'>;
type Arg = OpArgType<Op>;

export type SelfEmploymentSummaryQuery = OpQueryParams<Op>;
export type SelfEmploymentSummaryResponse = OpResponseBody<Op>;

export async function fetchSelfEmploymentSummary(
  fetcher: ApiFetcher,
  query: SelfEmploymentSummaryQuery,
): Promise<SelfEmploymentSummaryResponse> {
  const get = fetcher
    .path(SELF_EMPLOYMENT_SUMMARY_ROUTE)
    .method('get')
    .create();
  const { data } = await get(query as Arg);
  return data;
}
