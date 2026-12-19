import { PaginationMeta } from './api';

export interface CustomerLocation {
  latitude: number;
  longitude: number;
}

export interface CustomerBehalfInfo {
  userId: number;
  fullName: string;
}

export interface CustomerItem {
  posCustomerId: number;
  code: string;
  fullName: string;
  phoneNumber: string | null;
  address: string | null;
  ward: string | null;
  district: string | null;
  province: string | null;
  fullAddress: string | null;
  avatarUrl: string | null;
  status: string;
  debt: number;
  location: CustomerLocation | null;
  onBehalfOf: CustomerBehalfInfo | null;
}

export interface CustomerDetail {
  posCustomerId: number;
  code: string;
  fullName: string;
  phoneNumber: string | null;
  fullAddress: string | null;
  debt: number;
}

export interface CustomerOverdueDebt {
  totalOverdueDebt: number;
  overdueInvoiceCount: number;
}

export interface CustomerNoteAuthor {
  id: number;
  fullName: string;
}

export interface CustomerNote {
  id: number;
  posCustomerId: number;
  content: string;
  isPinned: boolean;
  isHidden: boolean;
  author: CustomerNoteAuthor;
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CustomersMeta = PaginationMeta;

export interface CustomerNotesData {
  items: CustomerNote[];
  meta: CustomersMeta;
}

export interface FetchCustomerNotesParams {
  limit?: number;
  offset?: number;
}

export interface CreateCustomerNotePayload {
  clientId: string;
  content: string;
  pin?: boolean;
}

export interface CreateCustomerPayload {
  clientId: string;
  fullName: string;
  phoneNumber: string;
  address: string;
  province?: string;
  district?: string;
  ward?: string;
  dateOfBirth?: string;
  gender?: 'MALE' | 'FEMALE';
  customerType?: 'INDIVIDUAL' | 'COMPANY';
  taxCode?: string;
  description?: string;
  avatar?: string;
}

export interface CustomersListData {
  items: CustomerItem[];
  meta: CustomersMeta;
}

export interface FetchCustomersParams {
  limit?: number;
  offset?: number;
  search?: string;
  name?: string;
  phone?: string;
  address?: string;
  excludeIds?: string;
  mine?: boolean;
  routeId?: number;
  covered?: boolean;
  excludeTodayRoute?: boolean;
}
