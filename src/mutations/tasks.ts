import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { uploadMultipleMedia } from '@/services/media';
import { completeTask, explainTask } from '@/services/tasks';
import { LocalImageAsset } from '@/types';

export function useCompleteTaskMutation(taskId: number) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: async (input: {
      photos: LocalImageAsset[];
      note: string;
      clientId: string;
    }) => {
      let photoMediaIds: number[] = [];
      if (input.photos.length > 0) {
        const uploaded = await uploadMultipleMedia(accessToken!, input.photos, 'task');
        photoMediaIds = uploaded.map((m) => m.id);
      }

      return completeTask(accessToken!, taskId, {
        photoMediaIds,
        note: input.note,
        clientId: input.clientId,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.tasks.detail(taskId), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
    },
  });
}

export function useExplainTaskMutation(taskId: number) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: async (input: {
      reasonCode: string;
      content: string;
      photos: LocalImageAsset[];
      clientId: string;
    }) => {
      let photoMediaIds: number[] = [];
      if (input.photos.length > 0) {
        const uploaded = await uploadMultipleMedia(accessToken!, input.photos, 'task');
        photoMediaIds = uploaded.map((m) => m.id);
      }

      return explainTask(accessToken!, taskId, {
        reasonCode: input.reasonCode,
        content: input.content,
        photoMediaIds,
        clientId: input.clientId,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.tasks.detail(taskId), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    },
  });
}
