import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export interface LocationItem {
  id: number;
  name: string;
  code: number;
}

export interface DistrictItem extends LocationItem {
  provinceId: number;
}

export interface WardItem extends LocationItem {
  districtId: number;
}

interface LocationListData {
  items: LocationItem[];
  meta?: {
    total: number;
    limit: number;
    offset: number;
  };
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
 * Fetches provinces from GET /provinces with optional name search.
 */
export async function fetchProvinces(
  accessToken: string,
  search?: string,
): Promise<LocationItem[]> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();
  if (search && search.trim().length > 0) {
    query.set('search', search.trim());
  }

  const queryString = query.toString();
  const url = `${baseUrl}/provinces${queryString ? `?${queryString}` : ''}`;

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

  let payload: ApiResponse<LocationListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<LocationListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách tỉnh / thành phố.'),
    );
  }

  return payload.data.items;
}

/**
 * Fetches districts of a province from GET /districts with optional name search.
 */
export async function fetchDistricts(
  accessToken: string,
  provinceId: number,
  search?: string,
): Promise<DistrictItem[]> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();
  query.set('provinceId', String(provinceId));
  if (search && search.trim().length > 0) {
    query.set('search', search.trim());
  }

  const url = `${baseUrl}/districts?${query.toString()}`;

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

  let payload: ApiResponse<{ items: DistrictItem[] }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ items: DistrictItem[] }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách quận / huyện.'),
    );
  }

  return payload.data.items;
}

/**
 * Fetches wards of a district from GET /wards with optional name search.
 */
export async function fetchWards(
  accessToken: string,
  districtId: number,
  search?: string,
): Promise<WardItem[]> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();
  query.set('districtId', String(districtId));
  if (search && search.trim().length > 0) {
    query.set('search', search.trim());
  }

  const url = `${baseUrl}/wards?${query.toString()}`;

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

  let payload: ApiResponse<{ items: WardItem[] }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ items: WardItem[] }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách phường / xã.'),
    );
  }

  return payload.data.items;
}
