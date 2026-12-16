import { PaginationMeta } from './api';

export type RouteScope = 'mine' | 'delegated';
export type RouteScheduleType = 'recurring' | 'custom';
export type RouteRecurrence = 'weekly' | 'biweekly' | 'monthly';

export interface RouteOwnerSale {
  id: number;
  fullName: string;
}

export interface RouteRemovedCustomer {
  posCustomerId: number;
  fullName: string;
}

export interface RouteItem {
  id: number;
  name: string;
  scheduleType: RouteScheduleType;
  recurrence: RouteRecurrence | null;
  weekdays: number[] | null;
  monthDays: number[] | null;
  startsOn: string | null;
  endsOn: string | null;
  customerCount: number;
  ownerSale: RouteOwnerSale | null;
  readOnly: boolean;
  removedCustomers?: RouteRemovedCustomer[];
  createdAt: string;
  updatedAt: string;
}

export interface RouteStopCustomer {
  posCustomerId: number;
  code: string;
  fullName: string;
  isDeleted: boolean;
  phoneNumber: string | null;
  fullAddress: string | null;
  status: string;
  debt: number;
  location: { latitude: number; longitude: number } | null;
}

export interface RouteStop {
  position: number;
  posCustomerId: number;
  assigned: boolean;
  customer: RouteStopCustomer | null;
}

export interface RouteDetail extends RouteItem {
  stops: RouteStop[];
}

export interface CreateRoutePayload {
  name: string;
  customerIds: number[];
  scheduleType: RouteScheduleType;
  recurrence?: RouteRecurrence;
  weekdays?: number[];
  monthDays?: number[];
  startsOn?: string;
  endsOn?: string;
}

export type RoutesMeta = PaginationMeta;

export interface RoutesListData {
  items: RouteItem[];
  meta: RoutesMeta;
}

export interface FetchRoutesParams {
  scope?: RouteScope;
  search?: string;
  scheduleType?: RouteScheduleType;
  scheduledOn?: string;
  limit?: number;
  offset?: number;
}
