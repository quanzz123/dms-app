import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export type OverviewPeriodType = 'day' | 'month' | 'quarter' | 'year';

export interface OverviewRouteDay {
  id: number;
  status: string;
}

export interface OverviewStops {
  total: number;
  visited: number;
  gpsException: number;
  notVisited: number;
  visiting: number;
  skipped: number;
  progress: {
    done: number;
    total: number;
    percent: number;
  };
}

export interface OverviewTodayOrders {
  count: number;
  totalValue: number;
}

export interface OverviewMonthly {
  month: string;
  newCustomers: number;
  revenue: number;
  revenueBasis: string;
  kpi: {
    target: number | null;
    achievedPercent: number | null;
  };
}

export interface OverviewPerformance {
  period: {
    type: OverviewPeriodType;
    from: string;
    to: string;
  };
  completedOrderCount: number;
  revenue: number;
  pointsDone: number;
  pointsTotal: number;
}

export interface OverviewData {
  date: string;
  routeDay: OverviewRouteDay | null;
  stops: OverviewStops | null;
  todayOrders: OverviewTodayOrders;
  monthly: OverviewMonthly;
  performance: OverviewPerformance;
}

export interface FetchOverviewParams {
  period?: OverviewPeriodType;
  date?: string;
  year?: number;
  month?: number;
  quarter?: number;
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
 * Fetches the sales overview and performance metrics from GET /overview.
 */
export async function fetchOverview(
  accessToken: string,
  params: FetchOverviewParams = {},
): Promise<OverviewData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.period) {
    query.set('period', params.period);
  }
  if (params.date) {
    query.set('date', params.date);
  }
  if (params.year !== undefined) {
    query.set('year', String(params.year));
  }
  if (params.month !== undefined) {
    query.set('month', String(params.month));
  }
  if (params.quarter !== undefined) {
    query.set('quarter', String(params.quarter));
  }

  const queryString = query.toString();
  const url = `${baseUrl}/overview${queryString ? `?${queryString}` : ''}`;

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

  let payload: ApiResponse<OverviewData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<OverviewData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải dữ liệu tổng quan từ hệ thống.'),
    );
  }

  return payload.data;
}
