import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { fetchSkipReasons, fetchTodayRouteDay } from '@/services/route-days';
import { fetchRouteDetail, fetchRoutes } from '@/services/routes';
import { RouteScheduleType } from '@/types';

const PAGE_SIZE = 20;

export function useTodayRouteDayQuery(enabled = true) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: queryKeys.routeDays.today,
    queryFn: () => fetchTodayRouteDay(accessToken!),
    enabled: Boolean(accessToken && enabled),
  });
}

export function useSkipReasonsQuery(enabled = true) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ['routeDays', 'skipReasons'],
    queryFn: () => fetchSkipReasons(accessToken!),
    enabled: Boolean(accessToken && enabled),
  });
}

export function useRoutesInfiniteQuery(params: {
  search?: string;
  filter: 'all' | RouteScheduleType;
}) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const search = params.search || undefined;

  return useInfiniteQuery({
    queryKey: [...queryKeys.routes.list, { search, filter: params.filter }],
    queryFn: ({ pageParam }) =>
      fetchRoutes(accessToken!, {
        search,
        scheduleType: params.filter === 'all' ? undefined : params.filter,
        limit: PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(accessToken),
  });
}

export function useRoutesCountsQuery(search?: string) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const normalizedSearch = search || undefined;

  return useQuery({
    queryKey: [...queryKeys.routes.list, 'counts', { search: normalizedSearch }],
    queryFn: async () => {
      const [allRes, recurringRes, customRes] = await Promise.all([
        fetchRoutes(accessToken!, { search: normalizedSearch, limit: 1, offset: 0 }),
        fetchRoutes(accessToken!, {
          search: normalizedSearch,
          scheduleType: 'recurring',
          limit: 1,
          offset: 0,
        }),
        fetchRoutes(accessToken!, {
          search: normalizedSearch,
          scheduleType: 'custom',
          limit: 1,
          offset: 0,
        }),
      ]);
      return {
        all: allRes.meta.total,
        recurring: recurringRes.meta.total,
        custom: customRes.meta.total,
      };
    },
    enabled: Boolean(accessToken),
  });
}

export function useRouteDetailQuery(id?: string) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const numericId = id ? Number(id) : NaN;

  return useQuery({
    queryKey: queryKeys.routes.detail(numericId),
    queryFn: () => fetchRouteDetail(accessToken!, id!),
    enabled: Boolean(accessToken && id),
  });
}
