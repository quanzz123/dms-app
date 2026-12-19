import { PaginationMeta } from './api';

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

export type TasksMeta = PaginationMeta;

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
