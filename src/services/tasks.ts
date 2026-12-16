import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export type TaskStatus = 'todo' | 'overdue' | 'done' | 'failed';

export interface TaskItem {
  id: number;
  taskId: number;
  title: string;
  content: string;
  dueAt: string | null;
  status: TaskStatus;
  completedAt: string | null;
  explainedAt: string | null;
  createdAt: string;
}

export interface TaskPhoto {
  mediaId: number;
  url: string;
}

export interface TaskDetail extends TaskItem {
  assignedBy: {
    id: number;
    fullName: string;
  } | null;
  result: {
    completedAt: string;
    note: string | null;
    photos: TaskPhoto[];
  } | null;
  explanation: {
    explainedAt: string;
    reasonCode: string;
    reasonName: string;
    content: string | null;
    photos: TaskPhoto[];
  } | null;
  canComplete: boolean;
  canExplain: boolean;
}

export interface CompleteTaskPayload {
  photoMediaIds: number[];
  note: string;
  clientId: string;
}

export interface ExplainTaskPayload {
  reasonCode: string;
  content: string;
  photoMediaIds: number[];
  clientId: string;
}

export interface TasksMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface TasksListData {
  items: TaskItem[];
  meta: TasksMeta;
}

export interface FetchTasksParams {
  limit?: number;
  offset?: number;
  search?: string;
  dueFrom?: string;
  dueTo?: string;
  status?: TaskStatus[];
}

interface ApiResponse<T> {
  success?: boolean;
  data?: T;
  message?: string | string[];
  error?: string;
}

function extractErrorMessage<T>(payload: ApiResponse<T> | null, fallback: string): string {
  if (!payload) {
    return fallback;
  }
  if (Array.isArray(payload.message) && payload.message.length > 0) {
    return payload.message.join('\n');
  }
  if (typeof payload.message === 'string' && payload.message.trim().length > 0) {
    return payload.message;
  }
  if (typeof payload.error === 'string' && payload.error.trim().length > 0) {
    return payload.error;
  }
  return fallback;
}

/**
 * Fetches the authenticated user's tasks from GET /tasks.
 */
export async function fetchTasks(
  accessToken: string,
  params: FetchTasksParams = {},
): Promise<TasksListData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();

  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.offset !== undefined) {
    query.set('offset', String(params.offset));
  }
  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }
  if (params.dueFrom) {
    query.set('dueFrom', params.dueFrom);
  }
  if (params.dueTo) {
    query.set('dueTo', params.dueTo);
  }
  if (params.status && params.status.length > 0) {
    query.set('status', params.status.join(','));
  }

  const queryString = query.toString();
  const url = `${baseUrl}/tasks${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<TasksListData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<TasksListData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải danh sách nhiệm vụ.'),
    );
  }

  return payload.data;
}

/**
 * Fetches full details of a single task from GET /tasks/{id}.
 */
export async function fetchTaskDetail(
  accessToken: string,
  id: number | string,
): Promise<TaskDetail> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/tasks/${id}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<TaskDetail> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<TaskDetail>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không tìm thấy thông tin nhiệm vụ.'),
    );
  }

  return payload.data;
}

/**
 * Marks a task as completed via POST /tasks/{id}/complete.
 */
export async function completeTask(
  accessToken: string,
  id: number | string,
  body: CompleteTaskPayload,
): Promise<TaskDetail> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/tasks/${id}/complete`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<TaskDetail> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<TaskDetail>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể hoàn thành nhiệm vụ.'),
    );
  }

  return payload.data;
}

/**
 * Submits an explanation for an incomplete/overdue task via POST /tasks/{id}/explain.
 */
export async function explainTask(
  accessToken: string,
  id: number | string,
  body: ExplainTaskPayload,
): Promise<TaskDetail> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/tasks/${id}/explain`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<TaskDetail> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<TaskDetail>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể gửi giải trình nhiệm vụ.'),
    );
  }

  return payload.data;
}
