import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export interface ProductVariant {
  posVariantId: number;
  name: string;
  sku: string;
  price: number;
  quantity: number;
  qtyInOrder?: number;
}

export interface ProductItem {
  posProductId: number;
  name: string;
  sku: string;
  unit?: string | null;
  price: number;
  discountedPrice?: number | null;
  quantity: number;
  qtyInOrder?: number;
  imageUrl?: string | null;
  shortDescription?: string | null;
  isActive?: boolean;
  variants?: ProductVariant[];
}

export interface ProductsMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface ProductsListData {
  items: ProductItem[];
  meta: ProductsMeta;
}

export interface FetchProductsParams {
  branchId?: number;
  search?: string;
  priceBookId?: number;
  isDiscount?: boolean;
  isBestSell?: boolean;
  limit?: number;
  offset?: number;
}

export interface PriceBookItem {
  id: number;
  name: string;
  isActive: boolean;
  commodityDisplayType?: string;
}

export interface PriceBooksListData {
  items: PriceBookItem[];
  meta: ProductsMeta;
}

export interface FetchPriceBooksParams {
  branchId?: number;
  posCustomerId?: number | string;
}

export interface PurchasedProductItem {
  posProductId: number;
  posVariantId?: number | null;
  name: string;
  sku: string;
  variantName?: string | null;
  variantSku?: string | null;
  unit?: string | null;
  price: number;
  quantity: number;
  imageUrl?: string | null;
  totalQuantity: number;
  orderCount: number;
  lastPurchasedAt: string | null;
}

export interface PurchasedProductsData {
  items: PurchasedProductItem[];
  meta: ProductsMeta;
}

export interface FetchPurchasedProductsParams {
  branchId?: number;
  sort?: 'recent' | 'most';
  limit?: number;
}

export interface ProductPriceBookItem {
  id: number;
  priceBookId: number;
  priceBookName: string;
  posVariantId: number | null;
  price: number;
}

export interface RecentOrderProductItem {
  posInvoiceId: number;
  invoiceCode: string;
  purchasedAt: string | null;
  purchasedQuantity: number;
  posProductId: number;
  posVariantId?: number | null;
  name: string;
  sku: string;
  variantName?: string | null;
  variantSku?: string | null;
  unit?: string | null;
  price: number;
  quantity: number;
  imageUrl?: string | null;
  variants?: ProductVariant[];
  priceBookItems?: ProductPriceBookItem[];
}

export interface RecentOrderProductsData {
  items: RecentOrderProductItem[];
  meta: ProductsMeta;
}

export interface FetchRecentOrderProductsParams {
  branchId?: number;
  limit?: number;
  offset?: number;
}

interface ApiResponse<T> {
  success?: boolean;
  data?: T;
  message?: string | string[];
  error?: string;
}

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
