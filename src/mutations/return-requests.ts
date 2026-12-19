import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { uploadMultipleMedia } from '@/services/media';
import {
  createReturnRequest,
  updateReturnRequest,
} from '@/services/return-requests';
import {
  CreateReturnRequestPayload,
  LocalImageAsset,
  UpdateReturnRequestPayload,
} from '@/types';

export function useCreateReturnRequestMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: async (input: {
      payload: Omit<CreateReturnRequestPayload, 'photoMediaIds'>;
      photos: LocalImageAsset[];
    }) => {
      const uploaded = await uploadMultipleMedia(
        accessToken!,
        input.photos,
        'return-request',
      );
      const photoMediaIds = uploaded.map((item) => item.id);

      return createReturnRequest(accessToken!, {
        ...input.payload,
        photoMediaIds,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.returnRequests.all });
    },
  });
}

export function useUpdateReturnRequestMutation(requestId: number) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: async (input: {
      remoteMediaIds: number[];
      localAssets: LocalImageAsset[];
      content: UpdateReturnRequestPayload['content'];
      posInvoiceIds: UpdateReturnRequestPayload['posInvoiceIds'];
    }) => {
      let uploadedIds: number[] = [];
      if (input.localAssets.length > 0) {
        const uploaded = await uploadMultipleMedia(
          accessToken!,
          input.localAssets,
          'return-request',
        );
        uploadedIds = uploaded.map((m) => m.id);
      }

      const photoMediaIds = [...input.remoteMediaIds, ...uploadedIds].slice(0, 5);

      return updateReturnRequest(accessToken!, requestId, {
        content: input.content,
        photoMediaIds,
        posInvoiceIds: input.posInvoiceIds,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.returnRequests.all });
    },
  });
}
