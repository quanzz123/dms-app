import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { fetchReturnRequests } from '@/services/return-requests';
import { ReturnRequestStatus, ReturnRequestType } from '@/types';

const PAGE_SIZE = 20;
const STATUS_LIST: ReturnRequestStatus[] = ['pending', 'processed', 'rejected'];

export function usePendingReturnRequestsCountQuery() {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: queryKeys.returnRequests.list({ status: 'pending' }),
    queryFn: () => fetchReturnRequests(accessToken!, { status: 'pending', limit: 1, offset: 0 }),
    enabled: Boolean(accessToken),
  });
}

export function useReturnRequestsCountsQuery(activeType: ReturnRequestType) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: [...queryKeys.returnRequests.all, 'counts', { activeType }],
    queryFn: async () => {
      const [returnRes, warrantyRes, ...statusResults] = await Promise.all([
        fetchReturnRequests(accessToken!, { type: 'return', limit: 1, offset: 0 }),
        fetchReturnRequests(accessToken!, { type: 'warranty', limit: 1, offset: 0 }),
        ...STATUS_LIST.map((status) =>
          fetchReturnRequests(accessToken!, {
            type: activeType,
            status,
            limit: 1,
            offset: 0,
          }),
        ),
      ]);

      return {
        typeCounts: {
          return: returnRes.meta.total,
          warranty: warrantyRes.meta.total,
        },
        statusCounts: {
          pending: statusResults[0].meta.total,
          processed: statusResults[1].meta.total,
          rejected: statusResults[2].meta.total,
        },
      };
    },
    enabled: Boolean(accessToken),
  });
}

export function useReturnRequestsInfiniteQuery(params: {
  type: ReturnRequestType;
  status: ReturnRequestStatus | null;
  search?: string;
}) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const search = params.search || undefined;

  return useInfiniteQuery({
    queryKey: [
      ...queryKeys.returnRequests.list({
        status: params.status ?? undefined,
        search,
      }),
      { type: params.type },
    ],
    queryFn: ({ pageParam }) =>
      fetchReturnRequests(accessToken!, {
        type: params.type,
        status: params.status ?? undefined,
        search,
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
