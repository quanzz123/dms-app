import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export type RouteScope = 'mine' | 'delegated';
export type RouteScheduleType = 'recurring' | 'custom';
export type RouteRecurrence = 'weekly' | 'biweekly' | 'monthly';

export interface RouteOwnerSale {
  id: number;
  fullName: string;
}

export interface RouteRemovedCustomer {
  posCustomerId: number;
  fullName: string;
}

export interface RouteItem {
  id: number;
  name: string;
  scheduleType: RouteScheduleType;
  recurrence: RouteRecurrence | null;
  weekdays: number[] | null;
  monthDays: number[] | null;
  startsOn: string | null;
  endsOn: string | null;
  customerCount: number;
  ownerSale: RouteOwnerSale | null;
  readOnly: boolean;
  removedCustomers?: RouteRemovedCustomer[];
  createdAt: string;
  updatedAt: string;
}

export interface RouteStopCustomer {
  posCustomerId: number;
  code: string;
  fullName: string;
  isDeleted: boolean;
  phoneNumber: string | null;
  fullAddress: string | null;
  status: string;
  debt: number;
  location: { latitude: number; longitude: number } | null;
}

export interface RouteStop {
  position: number;
  posCustomerId: number;
  assigned: boolean;
  customer: RouteStopCustomer | null;
}

export interface RouteDetail extends RouteItem {
  stops: RouteStop[];
}

export interface CreateRoutePayload {
  name: string;
  customerIds: number[];
  scheduleType: RouteScheduleType;
  recurrence?: RouteRecurrence;
  weekdays?: number[];
  monthDays?: number[];
  startsOn?: string;
  endsOn?: string;
}

export interface RoutesMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface RoutesListData {
  items: RouteItem[];
  meta: RoutesMeta;
}

export interface FetchRoutesParams {
  scope?: RouteScope;
  search?: string;
  scheduleType?: RouteScheduleType;
  scheduledOn?: string;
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
 * Fetches saved route templates from GET /routes.
 */
export async function fetchRoutes(
  accessToken: string,
  params: FetchRoutesParams = {},
): Promise<RoutesListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.scope) {
    query.set('scope', params.scope);
  }
  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }
  if (params.scheduleType) {
    query.set('scheduleType', params.scheduleType);
  }
  if (params.scheduledOn) {
    query.set('scheduledOn', params.scheduledOn);
  }
  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }

  const queryString = query.toString();
  const url = `${baseUrl}/routes${queryString ? `?${queryString}` : ''}`;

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

  let payload: ApiResponse<RoutesListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<RoutesListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách tuyến đi.'),
    );
  }

  return payload.data;
}

/**
 * Creates a new saved route template via POST /routes.
 */
export async function createRoute(
  accessToken: string,
  body: CreateRoutePayload,
): Promise<RouteItem> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/routes`;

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

  let payload: ApiResponse<RouteItem> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<RouteItem>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tạo tuyến mới.'),
    );
  }

  return payload.data;
}

/**
 * Fetches full details and ordered stops of a saved route from GET /routes/{id}.
 */
export async function fetchRouteDetail(
  accessToken: string,
  id: number | string,
): Promise<RouteDetail> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/routes/${id}`;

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

  let payload: ApiResponse<RouteDetail> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<RouteDetail>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không tìm thấy thông tin tuyến.'),
    );
  }

  return payload.data;
}

/**
 * Updates a saved route template via PUT /routes/{id}.
 */
export async function updateRoute(
  accessToken: string,
  id: number | string,
  body: CreateRoutePayload,
): Promise<RouteDetail> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/routes/${id}`;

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

  let payload: ApiResponse<RouteDetail> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<RouteDetail>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể cập nhật tuyến.'),
    );
  }

  return payload.data;
}

/**
 * Soft-deletes a saved route template via DELETE /routes/{id}.
 */
export async function deleteRoute(
  accessToken: string,
  id: number | string,
): Promise<void> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/routes/${id}`;

  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<unknown> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<unknown>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    throw new Error(extractErrorMessage(payload, 'Không thể xoá tuyến.'));
  }
}
