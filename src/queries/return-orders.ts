import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { fetchReturnOrderDetail, fetchReturnOrders } from '@/services/return-orders';
import { ReturnOrderStatus, ReturnOrderType } from '@/types';

const PAGE_SIZE = 20;

export function useReturnOrdersInfiniteQuery(params: {
  search?: string;
  statuses?: ReturnOrderStatus[];
  types?: ReturnOrderType[];
  fromDate?: string;
  toDate?: string;
}) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const search = params.search || undefined;
  const statusKey =
    params.statuses && params.statuses.length > 0
      ? params.statuses.join(',')
      : undefined;
  const typeKey =
    params.types && params.types.length > 0 ? params.types.join(',') : undefined;

  return useInfiniteQuery({
    queryKey: queryKeys.returnOrders.list({
      search,
      status: statusKey,
      type: typeKey,
      fromDate: params.fromDate,
      toDate: params.toDate,
    }),
    queryFn: ({ pageParam }) =>
      fetchReturnOrders(accessToken!, {
        search,
        status: params.statuses && params.statuses.length > 0 ? params.statuses : undefined,
        type: params.types && params.types.length > 0 ? params.types : undefined,
        fromDate: params.fromDate,
        toDate: params.toDate,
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

export function useReturnOrderDetailQuery(
  posReturnOrderId: number | string | undefined,
) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const numericId = Number(posReturnOrderId);
  const isValidId = Number.isFinite(numericId) && numericId > 0;

  return useQuery({
    queryKey: queryKeys.returnOrders.detail(isValidId ? numericId : 0),
    queryFn: () => fetchReturnOrderDetail(accessToken!, numericId),
    enabled: Boolean(accessToken && isValidId),
  });
}
