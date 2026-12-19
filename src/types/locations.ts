import { PaginationMeta } from './api';

export interface LocationItem {
  id: number;
  name: string;
  code: number;
}

export interface DistrictItem extends LocationItem {
  provinceId: number;
}

export interface WardItem extends LocationItem {
  districtId: number;
}

export interface LocationListData {
  items: LocationItem[];
  meta?: PaginationMeta;
}
