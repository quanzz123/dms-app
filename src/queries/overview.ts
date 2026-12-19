import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { fetchOverview } from '@/services/overview';
import { FetchOverviewParams } from '@/types';

/**
 * Fetches overview KPI and summary metrics for the given period.
 */
export function useOverviewQuery(params?: FetchOverviewParams) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  const key = params
    ? [
        ...queryKeys.overview.all,
        params.period ?? 'default',
        params.year ?? null,
        params.month ?? null,
        params.quarter ?? null,
        params.date ?? null,
      ]
    : [...queryKeys.overview.all, 'default'];

  return useQuery({
    queryKey: key,
    queryFn: () => fetchOverview(accessToken!, params),
    enabled: Boolean(accessToken),
  });
}
