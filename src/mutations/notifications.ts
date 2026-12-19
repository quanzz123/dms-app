import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { markAllNotificationsRead } from '@/services/notifications';
import { NotificationCategory } from '@/types';

export function useMarkAllNotificationsReadMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: (category: NotificationCategory) =>
      markAllNotificationsRead(accessToken!, category),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}
