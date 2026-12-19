import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';
import {
  ApiResponse,
  CreateCustomerNotePayload,
  CreateCustomerPayload,
  CustomerDetail,
  CustomerItem,
  CustomerNote,
  CustomerNotesData,
  CustomerOverdueDebt,
  CustomersListData,
  FetchCustomerNotesParams,
  FetchCustomersParams,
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
 * Fetches POS customers with debt and pagination from GET /customers.
 */
export async function fetchCustomers(
  accessToken: string,
  params: FetchCustomersParams = {},
): Promise<CustomersListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }
  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }
  if (params.name && params.name.trim().length > 0) {
    query.set('name', params.name.trim());
  }
  if (params.phone && params.phone.trim().length > 0) {
    query.set('phone', params.phone.trim());
  }
  if (params.address && params.address.trim().length > 0) {
    query.set('address', params.address.trim());
  }
  if (params.excludeIds) {
    query.set('excludeIds', params.excludeIds);
  }
  if (params.mine !== undefined) {
    query.set('mine', String(params.mine));
  }
  if (params.routeId !== undefined) {
    query.set('routeId', String(params.routeId));
  }
  if (params.covered !== undefined) {
    query.set('covered', String(params.covered));
  }
  if (params.excludeTodayRoute !== undefined) {
    query.set('excludeTodayRoute', String(params.excludeTodayRoute));
  }

  const queryString = query.toString();
  const url = `${baseUrl}/customers${queryString ? `?${queryString}` : ''}`;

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

  let payload: ApiResponse<CustomersListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<CustomersListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách khách hàng từ POS.'),
    );
  }

  return payload.data;
}

/**
 * Fetches basic customer details and live POS debt from GET /customers/{posCustomerId}.
 */
export async function fetchCustomerDetail(
  accessToken: string,
  posCustomerId: number | string,
): Promise<CustomerDetail> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/customers/${posCustomerId}`;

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

  let payload: ApiResponse<CustomerDetail> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<CustomerDetail>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải chi tiết khách hàng.'),
    );
  }

  return payload.data;
}

/**
 * Fetches overdue debt total and overdue invoice count from GET /customers/{posCustomerId}/overdue-debt.
 */
export async function fetchCustomerOverdueDebt(
  accessToken: string,
  posCustomerId: number | string,
): Promise<CustomerOverdueDebt> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/customers/${posCustomerId}/overdue-debt`;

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

  let payload: ApiResponse<CustomerOverdueDebt> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<CustomerOverdueDebt>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải thông tin nợ quá hạn.'),
    );
  }

  return payload.data;
}

/**
 * Creates a new customer on POS & DMS via POST /customers.
 */
export async function createCustomer(
  accessToken: string,
  body: CreateCustomerPayload,
): Promise<CustomerItem> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/customers`;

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

  let payload: ApiResponse<CustomerItem> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<CustomerItem>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tạo khách hàng mới.'),
    );
  }

  return payload.data;
}

/**
 * Fetches visible customer experience notes from GET /customers/:posCustomerId/notes.
 */
export async function fetchCustomerNotes(
  accessToken: string,
  posCustomerId: number | string,
  params: FetchCustomerNotesParams = {},
): Promise<CustomerNotesData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();
  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }
  const qs = query.toString();
  const url = `${baseUrl}/customers/${posCustomerId}/notes${qs ? `?${qs}` : ''}`;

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

  let payload: ApiResponse<CustomerNotesData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<CustomerNotesData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải ghi chú kinh nghiệm.'),
    );
  }

  return payload.data;
}

/**
 * Creates a customer experience note via POST /customers/:posCustomerId/notes.
 */
export async function createCustomerNote(
  accessToken: string,
  posCustomerId: number | string,
  body: CreateCustomerNotePayload,
): Promise<CustomerNote> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/customers/${posCustomerId}/notes`;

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

  let payload: ApiResponse<CustomerNote> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<CustomerNote>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể lưu ghi chú kinh nghiệm.'),
    );
  }

  return payload.data;
}
