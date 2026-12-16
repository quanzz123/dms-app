import { PaginationMeta } from './api';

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

export type NotificationsMeta = PaginationMeta;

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
