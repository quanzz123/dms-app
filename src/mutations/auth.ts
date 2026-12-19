import { useMutation } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { changePassword } from '@/services/auth';
import { ChangePasswordPayload } from '@/types';

export function useChangePasswordMutation() {
  const { session, updateAccessToken } = useAuth();
  const accessToken = session?.accessToken;

  return useMutation({
    mutationFn: async (payload: ChangePasswordPayload) => {
      if (!accessToken) {
        throw new Error('Phiên đăng nhập đã hết hạn.');
      }
      return changePassword(accessToken, payload);
    },
    onSuccess: async (result) => {
      await updateAccessToken(result.accessToken);
    },
  });
}
