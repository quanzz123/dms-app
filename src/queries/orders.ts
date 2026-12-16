import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchOrderDetail,
  fetchSaleOrderFilters,
  fetchSaleOrders,
} from '@/services/orders';
import { SaleOrderSource, SaleOrderStatus } from '@/types';

const PAGE_SIZE = 20;

export function useSaleOrdersInfiniteQuery(params: {
  search?: string;
  statuses?: SaleOrderStatus[];
  sources?: SaleOrderSource[];
  fromDate?: string;
  toDate?: string;
  creatorIds?: number[];
  enabled?: boolean;
}) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const search = params.search || undefined;
  const statusKey =
    params.statuses && params.statuses.length > 0
      ? params.statuses.join(',')
      : undefined;
  const sourceKey =
    params.sources && params.sources.length > 0
      ? params.sources.join(',')
      : undefined;
  const creatorKey =
    params.creatorIds && params.creatorIds.length > 0
      ? params.creatorIds.join(',')
      : undefined;

  return useInfiniteQuery({
    queryKey: queryKeys.orders.saleList({
      search,
      status: statusKey,
      source: sourceKey,
      fromDate: params.fromDate,
      toDate: params.toDate,
      creatorIds: creatorKey,
    }),
    queryFn: ({ pageParam }) =>
      fetchSaleOrders(accessToken!, {
        search,
        status: params.statuses && params.statuses.length > 0 ? params.statuses : undefined,
        source: params.sources && params.sources.length > 0 ? params.sources : undefined,
        fromDate: params.fromDate,
        toDate: params.toDate,
        creatorIds:
          params.creatorIds && params.creatorIds.length > 0
            ? params.creatorIds
            : undefined,
        limit: PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(accessToken) && (params.enabled ?? true),
  });
}

export function useSaleOrderFiltersQuery(enabled = true) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: queryKeys.orders.saleFilters,
    queryFn: () => fetchSaleOrderFilters(accessToken!),
    enabled: Boolean(accessToken && enabled),
  });
}

export function useOrderDetailQuery(posInvoiceId?: number | string) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const numericId = posInvoiceId ? Number(posInvoiceId) : NaN;

  return useQuery({
    queryKey: queryKeys.orders.detail(numericId),
    queryFn: () => fetchOrderDetail(accessToken!, posInvoiceId!),
    enabled: Boolean(accessToken && posInvoiceId),
  });
}
