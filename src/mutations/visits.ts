import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { uploadMultipleMedia } from '@/services/media';
import { checkInVisit, checkOutVisitById } from '@/services/visits';
import {
  CheckInPayload,
  CheckOutByIdPayload,
  LocalImageAsset,
} from '@/types';

export function useCheckInVisitMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: async (input: {
      payload: Omit<CheckInPayload, 'photoMediaIds'>;
      photos: LocalImageAsset[];
    }) => {
      const uploaded = await uploadMultipleMedia(
        accessToken!,
        input.photos,
        'checkin',
      );
      const photoMediaIds = uploaded.map((m) => m.id);

      return checkInVisit(accessToken!, {
        ...input.payload,
        photoMediaIds,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
    },
  });
}

export function useCheckOutVisitMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: (input: { visitId: number; payload: CheckOutByIdPayload }) =>
      checkOutVisitById(accessToken!, input.visitId, input.payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
    },
  });
}
