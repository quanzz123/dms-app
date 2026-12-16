import { PaginationMeta } from './api';

export type ReturnRequestStatus = 'pending' | 'processed' | 'rejected';
export type ReturnRequestType = 'return' | 'warranty';

export interface ReturnRequestCustomer {
  posCustomerId: number;
  name: string;
  code: string;
  phone: string | null;
}

export interface ReturnRequestOrder {
  posInvoiceId: number;
  code: string;
}

export interface ReturnRequestPhoto {
  mediaId: number;
  url: string;
}

export interface ReturnRequestItem {
  id: number;
  code: string;
  type: ReturnRequestType;
  status: ReturnRequestStatus;
  content: string;
  customer: ReturnRequestCustomer | null;
  order: ReturnRequestOrder | null;
  orders?: ReturnRequestOrder[];
  photos: ReturnRequestPhoto[];
  rejectReason: string | null;
  returnCode: string | null;
  handleNote: string | null;
  handledAt: string | null;
  createdAt: string;
}

export interface UpdateReturnRequestPayload {
  content: string;
  photoMediaIds: number[];
  posInvoiceIds: number[];
}

export interface CreateReturnRequestPayload {
  clientId: string;
  type: ReturnRequestType;
  posCustomerId: number;
  source: string;
  visitId?: number;
  deliveryAttemptId?: number;
  content: string;
  photoMediaIds: number[];
  posInvoiceId?: number;
  posInvoiceIds?: number[];
}

export type ReturnRequestsMeta = PaginationMeta;

export interface ReturnRequestsListData {
  items: ReturnRequestItem[];
  meta: ReturnRequestsMeta;
}

export interface FetchReturnRequestsParams {
  limit?: number;
  offset?: number;
  status?: ReturnRequestStatus;
  type?: ReturnRequestType;
  search?: string;
}
