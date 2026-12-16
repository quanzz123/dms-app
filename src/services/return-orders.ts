import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';
import {
  ApiResponse,
  FetchReturnOrdersParams,
  ReturnOrderDetail,
  ReturnOrdersListData,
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
 * Fetches paginated POS return orders via GET /return-orders.
 */
export async function fetchReturnOrders(
  accessToken: string,
  params: FetchReturnOrdersParams = {},
): Promise<ReturnOrdersListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.search) query.set('search', params.search);
  if (params.status && params.status.length > 0) {
    query.set('status', params.status.join(','));
  }
  if (params.type && params.type.length > 0) {
    query.set('type', params.type.join(','));
  }
  if (params.fromDate) query.set('fromDate', params.fromDate);
  if (params.toDate) query.set('toDate', params.toDate);
  if (params.limit !== undefined) query.set('limit', String(params.limit));
  if (params.offset !== undefined) query.set('offset', String(params.offset));

  const qs = query.toString();
  const url = `${baseUrl}/return-orders${qs ? `?${qs}` : ''}`;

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

  let payload: ApiResponse<ReturnOrdersListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<ReturnOrdersListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(extractErrorMessage(payload, 'Không thể tải danh sách phiếu trả hàng.'));
  }

  return payload.data;
}

/**
 * Fetches POS return order detail via GET /return-orders/{posReturnOrderId}.
 */
export async function fetchReturnOrderDetail(
  accessToken: string,
  posReturnOrderId: number | string,
): Promise<ReturnOrderDetail> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/return-orders/${encodeURIComponent(String(posReturnOrderId))}`;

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

  let payload: ApiResponse<ReturnOrderDetail> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<ReturnOrderDetail>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(extractErrorMessage(payload, 'Không thể tải chi tiết phiếu trả hàng.'));
  }

  return payload.data;
}
