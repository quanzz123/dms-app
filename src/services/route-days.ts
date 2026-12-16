import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export type RouteDayStartMode = 'start' | 'add_missing' | 'replace';

export type RouteDayStopStatus =
  | 'not_visited'
  | 'visiting'
  | 'visited'
  | 'gps_exception'
  | 'skipped';

export interface RouteDayStopCustomer {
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

export interface RouteDayStop {
  id: number;
  position: number;
  posCustomerId: number;
  status: RouteDayStopStatus;
  customer: RouteDayStopCustomer | null;
  reason?: { code: string; name: string; note: string | null } | null;
  reasonPending?: boolean;
  addedDuringDay?: boolean;
  skippedAt?: string | null;
  visit?: {
    id: number;
    checkInAt: string;
    checkOutAt: string | null;
    gpsStatus: string;
    isShort: boolean;
  } | null;
  pinnedNote?: {
    id: number;
    content: string;
    authorName: string;
    createdAt: string;
  } | null;
  onBehalfOf?: {
    userId: number;
    fullName: string;
  } | null;
}

export interface RouteDay {
  id: number;
  status: string;
  endKind: string | null;
  endedAt: string | null;
  totalStops: number;
  progress: {
    done: number;
    total: number;
    percent: number;
  };
  routeDate: string;
  name: string;
  sourceRouteId: number | null;
  startedAt: string | null;
  stops: RouteDayStop[];
}

export interface StartRouteDayPayload {
  routeId: number;
  mergeRouteIds?: number[];
  mode?: RouteDayStartMode;
}

export interface SkipReasonOption {
  code: string;
  name: string;
  requiresNote?: boolean;
}

export interface EndRouteDayReasonItem {
  stopId: number;
  reasonCode: string;
  note?: string;
}

export interface EndRouteDayPayload {
  reasons: EndRouteDayReasonItem[];
}

export interface EndRouteDayResult {
  routeDay: Record<string, unknown>;
  skippedStopIds: number[];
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
 * Starts a route for today via POST /route-days.
 */
export async function startRouteDay(
  accessToken: string,
  body: StartRouteDayPayload,
): Promise<RouteDay> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/route-days`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      routeId: body.routeId,
      mergeRouteIds: body.mergeRouteIds,
      mode: body.mode ?? 'start',
    }),
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<{ routeDay?: RouteDay }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ routeDay?: RouteDay }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data?.routeDay) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể bắt đầu tuyến hôm nay.'),
    );
  }

  return payload.data.routeDay;
}

/**
 * Fetches today's active route and ordered stops from GET /route-days/today.
 */
export async function fetchTodayRouteDay(
  accessToken: string,
): Promise<RouteDay | null> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/route-days/today`;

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

  let payload: ApiResponse<{ routeDay?: RouteDay | null }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ routeDay?: RouteDay | null }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải tuyến đi hôm nay.'),
    );
  }

  return payload.data.routeDay ?? null;
}

const DEFAULT_SKIP_REASONS: SkipReasonOption[] = [
  { code: 'closed', name: 'Khách đóng cửa', requiresNote: false },
  { code: 'rescheduled', name: 'Hẹn hôm khác', requiresNote: false },
  { code: 'out_of_time', name: 'Hết thời gian', requiresNote: false },
  { code: 'other', name: 'Khác', requiresNote: true },
];

/**
 * Fetches active skip reasons for unvisited stops from GET /route-days/skip-reasons.
 */
export async function fetchSkipReasons(
  accessToken: string,
): Promise<SkipReasonOption[]> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/route-days/skip-reasons`;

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

  let payload: ApiResponse<{ items: SkipReasonOption[] }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ items: SkipReasonOption[] }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data?.items) {
    if (response.status === 404) {
      return DEFAULT_SKIP_REASONS;
    }
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách lý do không ghé.'),
    );
  }

  return payload.data.items;
}

/**
 * Ends today's route with skip reasons via POST /route-days/today/end.
 */
export async function endRouteDay(
  accessToken: string,
  body: EndRouteDayPayload,
): Promise<EndRouteDayResult> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/route-days/today/end`;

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

  let payload: ApiResponse<EndRouteDayResult> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<EndRouteDayResult>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể kết thúc tuyến hôm nay.'),
    );
  }

  return payload.data;
}
