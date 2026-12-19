import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';
import { ApiResponse, FetchOverviewParams, OverviewData } from '@/types';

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
