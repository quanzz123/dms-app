import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { AppState, AppStateStatus, Platform } from 'react-native';

import { UnauthorizedError } from '@/services/auth';

type UnauthorizedHandler = () => void | Promise<void>;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let isHandlingUnauthorized = false;

/**
 * Registers a callback invoked whenever a query or mutation fails with UnauthorizedError.
 */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function handleQueryError(error: unknown): void {
  if (!(error instanceof UnauthorizedError) || !unauthorizedHandler || isHandlingUnauthorized) {
    return;
  }
  isHandlingUnauthorized = true;
  Promise.resolve(unauthorizedHandler()).finally(() => {
    isHandlingUnauthorized = false;
  });
}

/**
 * Shared TanStack Query client configured for mobile API requests.
 */
export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: handleQueryError,
  }),
  mutationCache: new MutationCache({
    onError: handleQueryError,
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => {
        if (error instanceof UnauthorizedError) {
          return false;
        }
        return failureCount < 2;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

/**
 * Syncs React Native AppState with TanStack Query's focusManager so active
 * queries refetch when the app returns to the foreground.
 */
export function subscribeAppStateFocus(): () => void {
  if (Platform.OS === 'web') {
    return () => {};
  }

  const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
    focusManager.setFocused(status === 'active');
  });

  return () => {
    subscription.remove();
  };
}
