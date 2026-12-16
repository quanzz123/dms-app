export interface ApiErrorObject {
  code?: string;
  message?: string;
  detail?: {
    reason?: string;
  };
}

export interface ApiResponse<T> {
  success?: boolean;
  data?: T;
  message?: string | string[];
  error?: string | ApiErrorObject;
}

export interface PaginationMeta {
  total: number;
  limit: number;
  offset: number;
}
