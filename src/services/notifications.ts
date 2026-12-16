import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export type NotificationCategory = 'system' | 'internal';

export interface NotificationItem {
  id: number;
  type: string;
  category: NotificationCategory;
  title: string;
  body: string;
  refType: string | null;
  refId: number | null;
  data: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationAttachment {
  mediaId: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  url: string;
}

export interface NotificationDetail extends NotificationItem {
  attachments?: NotificationAttachment[];
}

export interface NotificationUnreadCount {
  total: number;
  system: number;
  internal: number;
}

export interface NotificationsMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface NotificationsListData {
  items: NotificationItem[];
  meta: NotificationsMeta;
}

export interface FetchNotificationsParams {
  limit?: number;
  offset?: number;
  category?: NotificationCategory;
  unreadOnly?: boolean;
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
 * Fetches paginated notifications for the current user from GET /notifications.
 */
export async function fetchNotifications(
  accessToken: string,
  params: FetchNotificationsParams = {},
): Promise<NotificationsListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }
  if (params.category) {
    query.set('category', params.category);
  }
  if (params.unreadOnly === true) {
    query.set('unreadOnly', 'true');
  }

  const queryString = query.toString();
  const url = `${baseUrl}/notifications${queryString ? `?${queryString}` : ''}`;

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

  let payload: ApiResponse<NotificationsListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<NotificationsListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách thông báo.'),
    );
  }

  return payload.data;
}

/**
 * Fetches total and per-category unread notification counts from GET /notifications/unread-count.
 */
export async function fetchNotificationUnreadCount(
  accessToken: string,
): Promise<NotificationUnreadCount> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/notifications/unread-count`;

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

  let payload: ApiResponse<NotificationUnreadCount> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<NotificationUnreadCount>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải số thông báo chưa đọc.'),
    );
  }

  return payload.data;
}

/**
 * Marks all unread notifications (optionally scoped to a category) as read via PUT /notifications/read-all.
 */
export async function markAllNotificationsRead(
  accessToken: string,
  category?: NotificationCategory,
): Promise<{ updated: number }> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/notifications/read-all`;

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(category ? { category } : {}),
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<{ updated: number }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ updated: number }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể đánh dấu đã đọc tất cả thông báo.'),
    );
  }

  return payload.data;
}

/**
 * Marks a single notification as read via PUT /notifications/{id}/read.
 */
export async function markNotificationRead(
  accessToken: string,
  id: number | string,
): Promise<NotificationItem> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/notifications/${id}/read`;

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<NotificationItem> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<NotificationItem>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể đánh dấu đã đọc thông báo.'),
    );
  }

  return payload.data;
}

/**
 * Fetches full details (including attachments) of a single notification from GET /notifications/{id}.
 */
export async function fetchNotificationDetail(
  accessToken: string,
  id: number | string,
): Promise<NotificationDetail> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/notifications/${id}`;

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

  let payload: ApiResponse<NotificationDetail> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<NotificationDetail>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không tìm thấy thông báo.'),
    );
  }

  return payload.data;
}
