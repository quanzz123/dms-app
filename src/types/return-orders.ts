import { PaginationMeta } from './api';

export type ReturnOrderStatus = 'returned' | 'cancelled';
export type ReturnOrderType = 'invoice' | 'express' | 'exchange';

export interface ReturnOrderItem {
  posReturnOrderId: number;
  code: string;
  customerName: string;
  status: ReturnOrderStatus;
  type: ReturnOrderType;
  total: number;
  createdAt: string;
}

export interface ReturnOrdersListData {
  items: ReturnOrderItem[];
  meta: PaginationMeta;
}

export interface FetchReturnOrdersParams {
  search?: string;
  status?: ReturnOrderStatus[];
  type?: ReturnOrderType[];
  fromDate?: string;
  toDate?: string;
  limit?: number;
  offset?: number;
}

export interface ReturnOrderCustomer {
  posCustomerId: number;
  code: string | null;
  name: string;
  phone: string | null;
}

export interface ReturnOrderUser {
  posUserId: number;
  name: string;
}

export interface ReturnOrderOriginalInvoice {
  posInvoiceId: number;
  code: string;
}

export interface ReturnOrderDetailItem {
  posProductId: number;
  posVariantId: number | null;
  sku: string | null;
  name: string;
  unit: string | null;
  quantity: number;
  price: number;
  note: string | null;
}

export interface ReturnOrderDetail {
  posReturnOrderId: number;
  code: string;
  createdAt: string;
  status: ReturnOrderStatus;
  type: ReturnOrderType;
  customer: ReturnOrderCustomer | null;
  createdBy: ReturnOrderUser | null;
  seller: ReturnOrderUser | null;
  receiver: ReturnOrderUser | null;
  order: ReturnOrderOriginalInvoice | null;
  note: string | null;
  itemCount: number;
  items: ReturnOrderDetailItem[];
  total: number;
  discountAmount: number;
  refundFee: number;
  paidToCustomer: number;
  payableToCustomer: number;
}
