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
