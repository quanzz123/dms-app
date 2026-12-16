import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { createCustomer, createCustomerNote } from '@/services/customers';
import { uploadMultipleMedia } from '@/services/media';
import {
  CreateCustomerNotePayload,
  CreateCustomerPayload,
  LocalImageAsset,
} from '@/types';

export function useCreateCustomerMutation() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: async (input: {
      payload: Omit<CreateCustomerPayload, 'avatar'>;
      avatarAsset?: LocalImageAsset | null;
    }) => {
      let avatarUrl: string | undefined;
      if (input.avatarAsset) {
        const uploaded = await uploadMultipleMedia(
          accessToken!,
          [input.avatarAsset],
          'general',
        );
        avatarUrl = uploaded[0]?.secureUrl;
      }

      return createCustomer(accessToken!, {
        ...input.payload,
        avatar: avatarUrl,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
    },
  });
}

export function useCreateCustomerNoteMutation(posCustomerId: number | string) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: (payload: CreateCustomerNotePayload) =>
      createCustomerNote(accessToken!, posCustomerId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.customers.notes(Number(posCustomerId)),
      });
    },
  });
}
