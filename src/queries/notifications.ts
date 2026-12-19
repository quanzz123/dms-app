import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchNotificationDetail,
  fetchNotifications,
  fetchNotificationUnreadCount,
  markNotificationRead,
} from '@/services/notifications';
import { NotificationCategory } from '@/types';

const PAGE_SIZE = 20;

export function useNotificationUnreadCountQuery() {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: queryKeys.notifications.unreadCount,
    queryFn: () => fetchNotificationUnreadCount(accessToken!),
    enabled: Boolean(accessToken),
  });
}

export function useNotificationsInfiniteQuery(category: NotificationCategory) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useInfiniteQuery({
    queryKey: queryKeys.notifications.list({ filter: category }),
    queryFn: ({ pageParam }) =>
      fetchNotifications(accessToken!, {
        category,
        limit: PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(accessToken),
  });
}

export function useNotificationDetailQuery(id?: string) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;
  const numericId = id ? Number(id) : NaN;

  return useQuery({
    queryKey: queryKeys.notifications.detail(numericId),
    queryFn: async () => {
      const data = await fetchNotificationDetail(accessToken!, id!);
      if (!data.isRead) {
        markNotificationRead(accessToken!, data.id)
          .then(() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
          })
          .catch(() => {});
      }
      return data;
    },
    enabled: Boolean(accessToken && id),
  });
}
