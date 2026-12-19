import { PaginationMeta } from './api';

export type SaleOrderStatus =
  | 'draft'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'undeliverable';

export type SaleOrderSource = 'dms' | 'pos' | 'app';

export interface SaleOrderItem {
  posInvoiceId: number;
  code: string;
  customerName: string;
  status: SaleOrderStatus;
  source: SaleOrderSource;
  createdAt: string;
  completedAt: string | null;
  total: number;
  itemCount: number;
  totalQuantity: number;
}

export interface SaleOrdersListData {
  items: SaleOrderItem[];
  meta: PaginationMeta;
}

export interface FetchSaleOrdersParams {
  search?: string;
  status?: SaleOrderStatus[];
  source?: SaleOrderSource[];
  fromDate?: string;
  toDate?: string;
  limit?: number;
  offset?: number;
  creatorIds?: number[];
}

export interface SaleOrderFilterStaff {
  posUserId: number;
  name: string;
  fullName?: string;
}

export interface SaleOrderFiltersData {
  canFilterSeller?: boolean;
  staff: SaleOrderFilterStaff[];
}

export interface OrderDetailCustomer {
  posCustomerId?: number | null;
  code?: string | null;
  name?: string | null;
  phone?: string | null;
  location?: {
    latitude: number;
    longitude: number;
  } | null;
}

export interface OrderDetailItem {
  productName?: string | null;
  variantName?: string | null;
  unit?: string | null;
  quantity: number;
  price: number;
  lineTotal: number;
  isPromotion?: boolean;
  imageUrl?: string | null;
  note?: string | null;
  discount?: number | null;
  discountType?: string | null;
  discountAmount?: number | null;
}

export interface OrderDetailReturnRequest {
  id: number;
  code: string;
  type: string;
  createdAt: string;
  content: string;
  status: string;
}

export interface OrderDetailDeliveryAttempt {
  id: number;
  attemptNo: number;
  driverName?: string | null;
  result?: string | null;
  reason?: { code?: string; name?: string; note?: string | null } | null;
  note?: string | null;
  doneAt?: string | null;
  returnRequests?: OrderDetailReturnRequest[];
}

export interface OrderDetailDelivery {
  status?: string | null;
  attemptCount?: number;
  isRedelivery?: boolean;
  lastFailureReason?: { code?: string; name?: string; note?: string | null } | null;
  attempts?: OrderDetailDeliveryAttempt[];
}

export interface OrderDetailData {
  posInvoiceId: number;
  code: string;
  status?: SaleOrderStatus;
  createdBy?: { id?: number; fullName?: string; name?: string } | string | null;
  seller?: { id?: number; fullName?: string; name?: string } | string | null;
  createdAt?: string | null;
  completedAt?: string | null;
  customer?: OrderDetailCustomer | null;
  deliveryAddress?: string | null;
  total: number;
  subTotal?: number | null;
  note?: string | null;
  items: OrderDetailItem[];
  discount?: number | null;
  discountType?: string | null;
  discountValue?: number | null;
  discountAmount?: number | null;
  totalReduction?: number | null;
  saleChannel?: string | null;
  priceBook?: { id?: number; name?: string } | string | null;
  priceBookName?: string | null;
  delivery?: OrderDetailDelivery | null;
  returnRequests?: OrderDetailReturnRequest[];
}

export interface CreateOrderItemPayload {
  posProductId: number;
  posVariantId?: number;
  quantity: number;
  price: number;
  productName?: string;
  variantName?: string;
  unit?: string;
  discountType?: 'FIXED' | 'PERCENT';
  discount?: number;
  note?: string;
  originalPrice?: number;
}

export interface CreateOrderPayload {
  posCustomerId: number;
  posBranchId?: number;
  items: CreateOrderItemPayload[];
  visitId?: number;
  clientId: string;
  note?: string;
  priceBookId?: number;
  saleChannel?: string;
  discountType?: 'FIXED' | 'PERCENT';
  totalDiscount?: number;
}

export interface CreatedOrderData {
  id?: number;
  code?: string;
  posInvoiceId?: number;
  posInvoiceCode?: string;
  total?: number;
}
