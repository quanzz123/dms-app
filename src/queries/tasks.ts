import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { fetchTaskDetail, fetchTasks } from '@/services/tasks';
import { TaskStatus } from '@/types';

const PAGE_SIZE = 20;
const STATUS_LIST: TaskStatus[] = ['todo', 'overdue', 'done', 'failed'];

export function usePendingTasksCountQuery() {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: queryKeys.tasks.list({ status: 'todo,overdue' }),
    queryFn: () => fetchTasks(accessToken!, { status: ['todo', 'overdue'], limit: 1, offset: 0 }),
    enabled: Boolean(accessToken),
  });
}

export function useTasksStatusCountsQuery() {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  return useQuery({
    queryKey: [...queryKeys.tasks.all, 'statusCounts'],
    queryFn: async () => {
      const results = await Promise.all(
        STATUS_LIST.map((status) =>
          fetchTasks(accessToken!, { status: [status], limit: 1, offset: 0 }),
        ),
      );
      return {
        todo: results[0].meta.total,
        overdue: results[1].meta.total,
        done: results[2].meta.total,
        failed: results[3].meta.total,
      };
    },
    enabled: Boolean(accessToken),
  });
}

export function useTasksInfiniteQuery(params: {
  search?: string;
  statuses: TaskStatus[];
}) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const search = params.search || undefined;

  return useInfiniteQuery({
    queryKey: [
      ...queryKeys.tasks.list({
        status: params.statuses.length > 0 ? params.statuses.join(',') : undefined,
      }),
      { search },
    ],
    queryFn: ({ pageParam }) =>
      fetchTasks(accessToken!, {
        search,
        status: params.statuses.length > 0 ? params.statuses : undefined,
        limit: PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(accessToken),
  });
}

export function useTaskDetailQuery(id?: string) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;
  const numericId = id ? Number(id) : NaN;

  return useQuery({
    queryKey: queryKeys.tasks.detail(numericId),
    queryFn: () => fetchTaskDetail(accessToken!, id!),
    enabled: Boolean(accessToken && id),
  });
}
