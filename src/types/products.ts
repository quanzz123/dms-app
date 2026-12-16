import { PaginationMeta } from './api';

export interface ProductVariant {
  posVariantId: number;
  name: string;
  sku: string;
  price: number;
  quantity: number;
  qtyInOrder?: number;
}

export interface ProductItem {
  posProductId: number;
  name: string;
  sku: string;
  unit?: string | null;
  price: number;
  discountedPrice?: number | null;
  quantity: number;
  qtyInOrder?: number;
  imageUrl?: string | null;
  shortDescription?: string | null;
  isActive?: boolean;
  variants?: ProductVariant[];
}

export type ProductsMeta = PaginationMeta;

export interface ProductsListData {
  items: ProductItem[];
  meta: ProductsMeta;
}

export interface FetchProductsParams {
  branchId?: number;
  search?: string;
  priceBookId?: number;
  isDiscount?: boolean;
  isBestSell?: boolean;
  limit?: number;
  offset?: number;
}

export interface PriceBookItem {
  id: number;
  name: string;
  isActive: boolean;
  commodityDisplayType?: string;
}

export interface PriceBooksListData {
  items: PriceBookItem[];
  meta: ProductsMeta;
}

export interface FetchPriceBooksParams {
  branchId?: number;
  posCustomerId?: number | string;
}

export interface PurchasedProductItem {
  posProductId: number;
  posVariantId?: number | null;
  name: string;
  sku: string;
  variantName?: string | null;
  variantSku?: string | null;
  unit?: string | null;
  price: number;
  quantity: number;
  imageUrl?: string | null;
  totalQuantity: number;
  orderCount: number;
  lastPurchasedAt: string | null;
}

export interface PurchasedProductsData {
  items: PurchasedProductItem[];
  meta: ProductsMeta;
}

export interface FetchPurchasedProductsParams {
  branchId?: number;
  sort?: 'recent' | 'most';
  limit?: number;
}

export interface ProductPriceBookItem {
  id: number;
  priceBookId: number;
  priceBookName: string;
  posVariantId: number | null;
  price: number;
}

export interface RecentOrderProductItem {
  posInvoiceId: number;
  invoiceCode: string;
  purchasedAt: string | null;
  purchasedQuantity: number;
  posProductId: number;
  posVariantId?: number | null;
  name: string;
  sku: string;
  variantName?: string | null;
  variantSku?: string | null;
  unit?: string | null;
  price: number;
  quantity: number;
  imageUrl?: string | null;
  variants?: ProductVariant[];
  priceBookItems?: ProductPriceBookItem[];
}

export interface RecentOrderProductsData {
  items: RecentOrderProductItem[];
  meta: ProductsMeta;
}

export interface FetchRecentOrderProductsParams {
  branchId?: number;
  limit?: number;
  offset?: number;
}
