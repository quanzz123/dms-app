import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export interface VisitSettings {
  radiusM: number;
  maxAccuracyM: number;
  retrySeconds: number;
  gpsWaitSeconds: number;
  autoCheckoutMinutes: number;
  shortVisitMinutes: number;
  routeDayCloseTime: string;
}

export interface CheckInPayload {
  latitude: number;
  longitude: number;
  accuracyM: number;
  clientId: string;
  stopId: number;
  capturedAt: string;
  isMockLocation?: boolean;
  clientGpsStatus?: 'inside' | 'outside' | 'weak_gps';
  exceptionReasonCode?: string;
  exceptionNote?: string;
  note?: string;
  photoMediaIds: number[];
}

export interface CheckOutByIdPayload {
  clientId: string;
  capturedAt: string;
  resultCode: string;
  resultReason?: string;
  resultNote?: string;
  latitude?: number;
  longitude?: number;
  accuracyM?: number;
  isMockLocation?: boolean;
}

export interface CheckOutPayload extends CheckOutByIdPayload {
  checkInClientId: string;
}

export interface VisitExceptionReason {
  code: string;
  name: string;
  requiresNote: boolean;
}

export interface VisitResultOption {
  code: string;
  name: string;
  requiresNote: boolean;
}

export interface VisitPhoto {
  mediaId: number;
  url: string;
}

export interface VisitOrderItem {
  posInvoiceId: number;
  code: string;
  itemCount?: number;
  createdAt?: string | null;
  totalAmount?: number | null;
}

export interface VisitDetailResponse {
  visit: CurrentVisit | null;
  orders: VisitOrderItem[];
}

export interface CurrentVisit {
  id: number;
  clientId: string;
  routeDayStopId: number;
  posCustomerId: number;
  checkInAt: string;
  gpsStatus: string;
  distanceM: number | null;
  setsCustomerLocation: boolean;
  exceptionReason: {
    code: string;
    name: string;
    note: string | null;
  } | null;
  photos: VisitPhoto[];
  checkOutAt: string | null;
  checkOutKind: string | null;
  note: string | null;
  result: {
    code?: string;
    name?: string;
    note?: string | null;
    reason?: string | null;
  } | null;
  isShort: boolean;
  autoCheckOutAt: string | null;
}

interface ApiResponse<T> {
  success?: boolean;
  data?: T;
  message?: string | string[];
  error?: string | { code?: string; message?: string };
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
  if (payload.error && typeof payload.error === 'object') {
    const errMsg = payload.error.message;
    const errCode = payload.error.code;
    if (typeof errMsg === 'string' && errMsg.trim().length > 0) {
      return errCode ? `${errMsg} (${errCode})` : errMsg;
    }
    if (typeof errCode === 'string' && errCode.trim().length > 0) {
      return errCode;
    }
  }
  return fallback;
}

/**
 * Fetches dynamic check-in/check-out GPS parameters from GET /visits/settings.
 */
export async function fetchVisitSettings(accessToken: string): Promise<VisitSettings> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/visits/settings`;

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

  let payload: ApiResponse<VisitSettings> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<VisitSettings>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải cấu hình check-in.'),
    );
  }

  return payload.data;
}

/**
 * Fetches active GPS exception reasons from GET /visits/exception-reasons.
 */
export async function fetchVisitExceptionReasons(
  accessToken: string,
): Promise<VisitExceptionReason[]> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/visits/exception-reasons`;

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

  let payload: ApiResponse<{ items: VisitExceptionReason[] }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ items: VisitExceptionReason[] }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách lý do ngoại lệ GPS.'),
    );
  }

  return payload.data.items;
}

/**
 * Fetches active check-out result options from GET /visits/results.
 */
export async function fetchVisitResults(
  accessToken: string,
): Promise<VisitResultOption[]> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/visits/results`;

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

  let payload: ApiResponse<{ items: VisitResultOption[] }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ items: VisitResultOption[] }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách kết quả lượt ghé.'),
    );
  }

  return payload.data.items;
}

/**
 * Fetches the currently open (checked-in, not checked-out) visit from GET /visits/current.
 */
export async function fetchCurrentVisit(
  accessToken: string,
): Promise<CurrentVisit | null> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/visits/current`;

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

  let payload: ApiResponse<{ visit?: CurrentVisit | null }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ visit?: CurrentVisit | null }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải lượt ghé đang mở.'),
    );
  }

  return payload.data.visit ?? null;
}

interface RawVisitOrder {
  posInvoiceId?: number;
  id?: number;
  code?: string;
  invoiceCode?: string;
  itemCount?: number;
  itemsCount?: number;
  totalItems?: number;
  items?: unknown[];
  createdAt?: string | null;
  purchaseDate?: string | null;
  date?: string | null;
  total?: number | null;
  totalAmount?: number | null;
  finalTotal?: number | null;
  amount?: number | null;
}

interface RawVisitDetailData {
  visit?: (CurrentVisit & { orders?: RawVisitOrder[]; invoices?: RawVisitOrder[] }) | null;
  orders?: RawVisitOrder[];
  invoices?: RawVisitOrder[];
  id?: number;
}

function normalizeVisitOrders(rawList: RawVisitOrder[] | undefined): VisitOrderItem[] {
  if (!Array.isArray(rawList)) return [];
  const result: VisitOrderItem[] = [];
  for (const item of rawList) {
    const posInvoiceId = Number(item.posInvoiceId ?? item.id ?? 0);
    if (!Number.isInteger(posInvoiceId) || posInvoiceId <= 0) {
      continue;
    }
    const itemCount =
      item.itemCount ??
      item.itemsCount ??
      item.totalItems ??
      (Array.isArray(item.items) ? item.items.length : undefined);
    const createdAt = item.createdAt ?? item.purchaseDate ?? item.date ?? null;
    const totalAmount =
      item.totalAmount ?? item.total ?? item.finalTotal ?? item.amount ?? null;
    result.push({
      posInvoiceId,
      code: item.code ?? item.invoiceCode ?? `HD${String(posInvoiceId).padStart(6, '0')}`,
      itemCount,
      createdAt,
      totalAmount,
    });
  }
  return result;
}

/**
 * Fetches visit detail and associated orders from GET /visits/:id.
 */
export async function fetchVisitById(
  accessToken: string,
  id: number | string,
): Promise<VisitDetailResponse> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/visits/${id}`;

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

  let payload: ApiResponse<RawVisitDetailData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<RawVisitDetailData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải chi tiết lượt ghé.'),
    );
  }

  const data = payload.data;
  const rawOrders =
    data.orders ??
    data.invoices ??
    data.visit?.orders ??
    data.visit?.invoices ??
    [];

  return {
    visit: data.visit ?? (data.id ? (data as unknown as CurrentVisit) : null),
    orders: normalizeVisitOrders(rawOrders),
  };
}

/**
 * Checks in at a route stop via POST /visits/check-in.
 */
export async function checkInVisit(
  accessToken: string,
  body: CheckInPayload,
): Promise<CurrentVisit> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/visits/check-in`;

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

  let payload: ApiResponse<{ visit?: CurrentVisit }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ visit?: CurrentVisit }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data?.visit) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể check-in tại điểm này.'),
    );
  }

  return payload.data.visit;
}

/**
 * Checks out an open visit using checkInClientId via POST /visits/check-out.
 */
export async function checkOutVisit(
  accessToken: string,
  body: CheckOutPayload,
): Promise<CurrentVisit> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/visits/check-out`;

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

  let payload: ApiResponse<{ visit?: CurrentVisit }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ visit?: CurrentVisit }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data?.visit) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể check-out lượt ghé này.'),
    );
  }

  return payload.data.visit;
}

/**
 * Checks out an open visit by its server id via POST /visits/{id}/check-out.
 */
export async function checkOutVisitById(
  accessToken: string,
  id: number | string,
  body: CheckOutByIdPayload,
): Promise<CurrentVisit> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/visits/${id}/check-out`;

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

  let payload: ApiResponse<{ visit?: CurrentVisit }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ visit?: CurrentVisit }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data?.visit) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể check-out lượt ghé này.'),
    );
  }

  return payload.data.visit;
}
