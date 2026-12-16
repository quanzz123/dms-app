import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchCustomerPurchasedProducts,
  fetchCustomerRecentOrderProducts,
  fetchPriceBooks,
  fetchProducts,
} from '@/services/products';

export function useProductsPreviewQuery(limit = 10) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: queryKeys.products.list({}),
    queryFn: () => fetchProducts(accessToken!, { limit, offset: 0 }),
    enabled: Boolean(accessToken),
  });
}

export function useProductsInfiniteQuery(params: {
  search?: string;
  isDiscount?: boolean;
  isBestSell?: boolean;
  priceBookId?: number;
  limit?: number;
  enabled?: boolean;
}) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const search = params.search || undefined;
  const limit = params.limit ?? 20;

  return useInfiniteQuery({
    queryKey: [
      ...queryKeys.products.list({ search }),
      {
        isDiscount: params.isDiscount ?? false,
        isBestSell: params.isBestSell ?? false,
        priceBookId: params.priceBookId ?? null,
      },
    ],
    queryFn: ({ pageParam }) =>
      fetchProducts(accessToken!, {
        search,
        isDiscount: params.isDiscount || undefined,
        isBestSell: params.isBestSell || undefined,
        priceBookId: params.priceBookId,
        limit,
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

export function usePriceBooksQuery(posCustomerId?: string) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ['priceBooks', posCustomerId ?? null],
    queryFn: () => fetchPriceBooks(accessToken!, { posCustomerId: posCustomerId! }),
    enabled: Boolean(accessToken && posCustomerId),
  });
}

export function useCustomerPurchasedProductsQuery(
  posCustomerId: number | undefined,
  sort: 'recent' | 'most',
) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ['customers', posCustomerId ?? 0, 'purchasedProducts', sort],
    queryFn: () =>
      fetchCustomerPurchasedProducts(accessToken!, posCustomerId!, {
        sort,
        limit: 5,
      }),
    enabled: Boolean(accessToken && posCustomerId),
  });
}

export function useCustomerRecentOrderProductsInfiniteQuery(
  posCustomerId: number | string | undefined,
  enabled = true,
) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useInfiniteQuery({
    queryKey: ['customers', posCustomerId ?? null, 'recentOrderProducts'],
    queryFn: ({ pageParam }) =>
      fetchCustomerRecentOrderProducts(accessToken!, posCustomerId!, {
        limit: 20,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(accessToken && posCustomerId && enabled),
  });
}
