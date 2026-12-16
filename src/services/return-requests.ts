import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';
import {
  ApiResponse,
  CreateReturnRequestPayload,
  FetchReturnRequestsParams,
  ReturnRequestItem,
  ReturnRequestsListData,
  UpdateReturnRequestPayload,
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
 * Fetches return / warranty requests for the current user from GET /return-requests.
 */
export async function fetchReturnRequests(
  accessToken: string,
  params: FetchReturnRequestsParams = {},
): Promise<ReturnRequestsListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.type) {
    query.set('type', params.type);
  }
  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }

  const queryString = query.toString();
  const url = `${baseUrl}/return-requests${queryString ? `?${queryString}` : ''}`;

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

  let payload: ApiResponse<ReturnRequestsListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<ReturnRequestsListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách yêu cầu trả hàng / bảo hành.'),
    );
  }

  return payload.data;
}

/**
 * Updates a pending return/warranty request via PUT /return-requests/{id}.
 */
export async function updateReturnRequest(
  accessToken: string,
  id: number | string,
  body: UpdateReturnRequestPayload,
): Promise<ReturnRequestItem> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/return-requests/${id}`;

  const response = await fetch(url, {
    method: 'PUT',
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

  let payload: ApiResponse<ReturnRequestItem> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<ReturnRequestItem>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể cập nhật yêu cầu trả hàng / bảo hành.'),
    );
  }

  return payload.data;
}

/**
 * Creates a return/warranty request via POST /return-requests.
 */
export async function createReturnRequest(
  accessToken: string,
  body: CreateReturnRequestPayload,
): Promise<ReturnRequestItem> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/return-requests`;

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

  let payload: ApiResponse<ReturnRequestItem> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<ReturnRequestItem>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể gửi yêu cầu trả hàng / bảo hành.'),
    );
  }

  return payload.data;
}
