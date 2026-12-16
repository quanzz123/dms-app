import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';
import {
  ApiResponse,
  FetchPriceBooksParams,
  FetchProductsParams,
  FetchPurchasedProductsParams,
  FetchRecentOrderProductsParams,
  PriceBooksListData,
  ProductsListData,
  PurchasedProductsData,
  RecentOrderProductsData,
} from '@/types';

function extractErrorMessage<T>(payload: ApiResponse<T> | null, fallback: string): string {
  if (!payload) {
    return fallback;
  }
  if (Array.isArray(payload.message) && payload.message.length > 0) {
    return payload.message.join('\n');
  }
  if (typeof payload.message === 'string' && payload.message.trim().length > 0) {
    return payload.message;
  }
  if (typeof payload.error === 'string' && payload.error.trim().length > 0) {
    return payload.error;
  }
  return fallback;
}

/**
 * Fetches POS products for the Sale app from GET /products.
 */
export async function fetchProducts(
  accessToken: string,
  params: FetchProductsParams = {},
): Promise<ProductsListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.branchId !== undefined) {
    query.set('branchId', String(params.branchId));
  }
  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }
  if (params.priceBookId !== undefined) {
    query.set('priceBookId', String(params.priceBookId));
  }
  if (params.isDiscount === true) {
    query.set('isDiscount', 'true');
  }
  if (params.isBestSell === true) {
    query.set('isBestSell', 'true');
  }
  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }

  const queryString = query.toString();
  const url = `${baseUrl}/products${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<ProductsListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<ProductsListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách sản phẩm từ hệ thống POS.'),
    );
  }

  return payload.data;
}

/**
 * Fetches applicable price books from GET /price-books.
 */
export async function fetchPriceBooks(
  accessToken: string,
  params: FetchPriceBooksParams = {},
): Promise<PriceBooksListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.branchId !== undefined) {
    query.set('branchId', String(params.branchId));
  }
  if (params.posCustomerId !== undefined) {
    query.set('posCustomerId', String(params.posCustomerId));
  }

  const queryString = query.toString();
  const url = `${baseUrl}/price-books${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<PriceBooksListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<PriceBooksListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách bảng giá từ hệ thống POS.'),
    );
  }

  return payload.data;
}

/**
 * Fetches customer purchased products from GET /customers/:posCustomerId/purchased-products.
 */
export async function fetchCustomerPurchasedProducts(
  accessToken: string,
  posCustomerId: number | string,
  params: FetchPurchasedProductsParams = {},
): Promise<PurchasedProductsData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.branchId !== undefined) {
    query.set('branchId', String(params.branchId));
  }
  if (params.sort) {
    query.set('sort', params.sort);
  }
  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }

  const queryString = query.toString();
  const url = `${baseUrl}/customers/${posCustomerId}/purchased-products${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<PurchasedProductsData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<PurchasedProductsData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải sản phẩm khách đã mua.'),
    );
  }

  return payload.data;
}

/**
 * Fetches product lines from the customer's 2 most recent completed orders via
 * GET /customers/:posCustomerId/recent-order-products.
 */
export async function fetchCustomerRecentOrderProducts(
  accessToken: string,
  posCustomerId: number | string,
  params: FetchRecentOrderProductsParams = {},
): Promise<RecentOrderProductsData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.branchId !== undefined) {
    query.set('branchId', String(params.branchId));
  }
  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }

  const queryString = query.toString();
  const url = `${baseUrl}/customers/${posCustomerId}/recent-order-products${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<RecentOrderProductsData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<RecentOrderProductsData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải sản phẩm mua gần đây.'),
    );
  }

  return payload.data;
}
