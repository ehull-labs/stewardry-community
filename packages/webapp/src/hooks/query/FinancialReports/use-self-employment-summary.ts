import { fetchSelfEmploymentSummary } from '@bigcapital/sdk-ts';
import { useQuery, UseQueryOptions } from '@tanstack/react-query';
import { useApiFetcher } from '../../useRequest';
import { financialReportsKeys } from './query-keys';
import type {
  SelfEmploymentSummaryQuery,
  SelfEmploymentSummaryResponse,
} from '@bigcapital/sdk-ts';

/**
 * The self-employment summary: a period's income and expenses in HMRC's
 * SA103F boxes, with the accounts that have no tax category.
 */
export function useSelfEmploymentSummary(
  query: SelfEmploymentSummaryQuery,
  props?: Omit<
    UseQueryOptions<SelfEmploymentSummaryResponse, Error>,
    'queryKey' | 'queryFn'
  >,
) {
  const fetcher = useApiFetcher({ enableCamelCaseTransform: true });
  return useQuery({
    ...props,
    queryKey: financialReportsKeys.selfEmploymentSummary(query),
    queryFn: () => fetchSelfEmploymentSummary(fetcher, query),
  });
}
