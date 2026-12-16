import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { createOrder } from '@/services/orders';
import { CreateOrderPayload } from '@/types';

export function useCreateOrderMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: (payload: CreateOrderPayload) => createOrder(accessToken!, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
    },
  });
}
