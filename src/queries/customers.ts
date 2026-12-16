import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchCustomerDetail,
  fetchCustomerNotes,
  fetchCustomerOverdueDebt,
  fetchCustomers,
} from '@/services/customers';

const PAGE_SIZE = 20;

export function useCustomersInfiniteQuery(params: { search?: string; mine?: boolean } = {}) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const search = params.search || undefined;

  return useInfiniteQuery({
    queryKey: params.mine
      ? [...queryKeys.customers.list({ search }), { mine: true }]
      : queryKeys.customers.list({ search }),
    queryFn: ({ pageParam }) =>
      fetchCustomers(accessToken!, {
        mine: params.mine,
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

export function useCustomerDetailQuery(posCustomerId?: number | string) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const numericId = posCustomerId ? Number(posCustomerId) : NaN;

  return useQuery({
    queryKey: queryKeys.customers.detail(numericId),
    queryFn: () => fetchCustomerDetail(accessToken!, posCustomerId!),
    enabled: Boolean(accessToken && posCustomerId),
  });
}

export function useCustomerOverdueDebtQuery(posCustomerId?: number | string) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const numericId = posCustomerId ? Number(posCustomerId) : NaN;

  return useQuery({
    queryKey: [...queryKeys.customers.detail(numericId), 'overdueDebt'],
    queryFn: () => fetchCustomerOverdueDebt(accessToken!, posCustomerId!),
    enabled: Boolean(accessToken && posCustomerId),
  });
}

export function useCustomerNotesPreviewQuery(
  posCustomerId?: number | string,
  limit = 3,
  tag = 'preview',
) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const numericId = posCustomerId ? Number(posCustomerId) : 0;

  return useQuery({
    queryKey: [...queryKeys.customers.notes(numericId), tag],
    queryFn: () => fetchCustomerNotes(accessToken!, posCustomerId!, { limit, offset: 0 }),
    enabled: Boolean(accessToken && posCustomerId),
  });
}

export function useCustomerNotesInfiniteQuery(posCustomerId?: string) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const numericId = posCustomerId ? Number(posCustomerId) : NaN;

  return useInfiniteQuery({
    queryKey: queryKeys.customers.notes(numericId),
    queryFn: ({ pageParam }) =>
      fetchCustomerNotes(accessToken!, posCustomerId!, {
        limit: PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(accessToken && posCustomerId),
  });
}
