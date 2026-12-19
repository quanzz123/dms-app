import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';
import {
  ApiResponse,
  CreatedOrderData,
  CreateOrderPayload,
  FetchSaleOrdersParams,
  OrderDetailData,
  SaleOrderFiltersData,
  SaleOrdersListData,
} from '@/types';

function extractErrorMessage<T>(payload: ApiResponse<T> | null, fallback: string): string {
  if (!payload) {
    return fallback;
  }
  if (payload.error && typeof payload.error === 'object') {
    const reason = payload.error.detail?.reason;
    const msg = payload.error.message;
    const code = payload.error.code;
    if (typeof reason === 'string' && reason.trim().length > 0) {
      return msg ? `${msg}: ${reason}` : reason;
    }
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return code ? `${msg} (${code})` : msg;
    }
    if (typeof code === 'string' && code.trim().length > 0) {
      return code;
    }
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
 * Creates a draft sales order on POS via POST /orders.
 */
export async function createOrder(
  accessToken: string,
  body: CreateOrderPayload,
): Promise<CreatedOrderData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/orders`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<CreatedOrderData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<CreatedOrderData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(extractErrorMessage(payload, 'Không thể tạo đơn hàng.'));
  }

  return payload.data;
}

/**
 * Fetches paginated sale orders from POS via GET /orders/sale.
 */
export async function fetchSaleOrders(
  accessToken: string,
  params: FetchSaleOrdersParams = {},
): Promise<SaleOrdersListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.search) query.set('search', params.search);
  if (params.status && params.status.length > 0) {
    query.set('status', params.status.join(','));
  }
  if (params.source && params.source.length > 0) {
    query.set('source', params.source.join(','));
  }
  if (params.fromDate) query.set('fromDate', params.fromDate);
  if (params.toDate) query.set('toDate', params.toDate);
  if (params.limit !== undefined) query.set('limit', String(params.limit));
  if (params.offset !== undefined) query.set('offset', String(params.offset));
  if (params.creatorIds && params.creatorIds.length > 0) {
    query.set('creatorIds', params.creatorIds.join(','));
  }

  const qs = query.toString();
  const url = `${baseUrl}/orders/sale${qs ? `?${qs}` : ''}`;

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

  let payload: ApiResponse<SaleOrdersListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<SaleOrdersListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(extractErrorMessage(payload, 'Không thể tải danh sách đơn hàng.'));
  }

  return payload.data;
}

/**
 * Fetches detail of an order from POS via GET /orders/{posInvoiceId}.
 */
export async function fetchOrderDetail(
  accessToken: string,
  posInvoiceId: number | string,
): Promise<OrderDetailData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/orders/${posInvoiceId}`;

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

  let payload: ApiResponse<OrderDetailData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<OrderDetailData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(extractErrorMessage(payload, 'Không thể tải chi tiết đơn hàng.'));
  }

  return payload.data;
}

/**
 * Fetches filter metadata (staff list) for sale orders via GET /orders/sale/filters.
 */
export async function fetchSaleOrderFilters(
  accessToken: string,
): Promise<SaleOrderFiltersData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/orders/sale/filters`;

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

  let payload: ApiResponse<SaleOrderFiltersData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<SaleOrderFiltersData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(extractErrorMessage(payload, 'Không thể tải bộ lọc đơn hàng.'));
  }

  return payload.data;
}
