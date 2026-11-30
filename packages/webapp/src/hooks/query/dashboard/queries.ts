import { useRequestQuery } from '../../useQueryRequest';
import { dashboardKeys } from './query-keys';
import type { DashboardSummary } from './types';
import { transformToCamelCase } from '@/utils';

/**
 * Home dashboard figures.
 * Uses useRequestQuery until `dashboard/summary` lands in the generated SDK.
 */
export function useDashboardSummary(props?: Record<string, unknown>) {
  return useRequestQuery<DashboardSummary>(
    dashboardKeys.summary(),
    { method: 'get', url: 'dashboard/summary' },
    {
      // The app-wide 30s staleTime would hide a just-created invoice.
      refetchOnMount: 'always',
      select: (res: { data: unknown }) =>
        transformToCamelCase(res.data) as DashboardSummary,
      ...props,
    },
  );
}
