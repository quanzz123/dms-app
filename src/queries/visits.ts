import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchCurrentVisit,
  fetchVisitById,
  fetchVisitExceptionReasons,
  fetchVisitResults,
  fetchVisitSettings,
} from '@/services/visits';

export function useCurrentVisitQuery(safeNullOnError = false) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: queryKeys.visits.current,
    queryFn: () =>
      safeNullOnError
        ? fetchCurrentVisit(accessToken!).catch(() => null)
        : fetchCurrentVisit(accessToken!),
    enabled: Boolean(accessToken),
  });
}

export function useVisitSettingsQuery() {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ['visits', 'settings'],
    queryFn: () => fetchVisitSettings(accessToken!),
    enabled: Boolean(accessToken),
  });
}

export function useVisitExceptionReasonsQuery() {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ['visits', 'exceptionReasons'],
    queryFn: () => fetchVisitExceptionReasons(accessToken!),
    enabled: Boolean(accessToken),
  });
}

export function useVisitResultsQuery(enabled = true) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: ['visits', 'results'],
    queryFn: () => fetchVisitResults(accessToken!),
    enabled: Boolean(accessToken && enabled),
  });
}

export function useVisitDetailQuery(visitId: number) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const hasValidId = Number.isInteger(visitId) && visitId > 0;

  return useQuery({
    queryKey: queryKeys.visits.detail(visitId),
    queryFn: () => fetchVisitById(accessToken!, visitId),
    enabled: Boolean(accessToken && hasValidId),
  });
}
