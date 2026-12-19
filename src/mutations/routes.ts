import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { endRouteDay, startRouteDay } from '@/services/route-days';
import { createRoute, deleteRoute, updateRoute } from '@/services/routes';
import { CreateRoutePayload, EndRouteDayPayload } from '@/types';

export function useStartRouteMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: (routeId: number) =>
      startRouteDay(accessToken!, {
        routeId,
        mode: 'start',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
    },
  });
}

export function useDeleteRouteMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: (routeId: number) => deleteRoute(accessToken!, routeId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routes.all });
    },
  });
}

export function useEndRouteDayMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: (payload: EndRouteDayPayload) => endRouteDay(accessToken!, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
    },
  });
}

export function useSaveRouteMutation(editRouteId?: number) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: (payload: CreateRoutePayload) =>
      editRouteId !== undefined
        ? updateRoute(accessToken!, editRouteId, payload)
        : createRoute(accessToken!, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routes.all });
    },
  });
}
