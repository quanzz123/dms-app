/**
 * Centralized TanStack Query key factory for consistent cache lookup and invalidation.
 */
export const queryKeys = {
  overview: {
    all: ['overview'] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    unreadCount: ['notifications', 'unreadCount'] as const,
    list: (params: { filter?: string; search?: string }) =>
      ['notifications', 'list', params] as const,
    detail: (id: number) => ['notifications', 'detail', id] as const,
  },
  customers: {
    all: ['customers'] as const,
    list: (params: { search?: string }) => ['customers', 'list', params] as const,
    detail: (id: number) => ['customers', 'detail', id] as const,
    notes: (customerId: number) => ['customers', 'notes', customerId] as const,
  },
  products: {
    all: ['products'] as const,
    list: (params: { search?: string; branchId?: number }) =>
      ['products', 'list', params] as const,
  },
  tasks: {
    all: ['tasks'] as const,
    list: (params: { status?: string }) => ['tasks', 'list', params] as const,
    detail: (id: number) => ['tasks', 'detail', id] as const,
  },
  routes: {
    all: ['routes'] as const,
    list: ['routes', 'list'] as const,
    detail: (id: number) => ['routes', 'detail', id] as const,
  },
  routeDays: {
    all: ['routeDays'] as const,
    today: ['routeDays', 'today'] as const,
  },
  visits: {
    all: ['visits'] as const,
    current: ['visits', 'current'] as const,
    detail: (id: number) => ['visits', 'detail', id] as const,
  },
  returnRequests: {
    all: ['returnRequests'] as const,
    list: (params: { status?: string; search?: string }) =>
      ['returnRequests', 'list', params] as const,
    detail: (id: number) => ['returnRequests', 'detail', id] as const,
  },
  returnOrders: {
    all: ['returnOrders'] as const,
    list: (params: {
      search?: string;
      status?: string;
      type?: string;
      fromDate?: string;
      toDate?: string;
    }) => ['returnOrders', 'list', params] as const,
    detail: (posReturnOrderId: number) =>
      ['returnOrders', 'detail', posReturnOrderId] as const,
  },
  orders: {
    all: ['orders'] as const,
    saleList: (params: {
      search?: string;
      status?: string;
      source?: string;
      fromDate?: string;
      toDate?: string;
      creatorIds?: string;
    }) => ['orders', 'saleList', params] as const,
    saleFilters: ['orders', 'saleFilters'] as const,
    detail: (posInvoiceId: number) => ['orders', 'detail', posInvoiceId] as const,
  },
  locations: {
    provinces: ['locations', 'provinces'] as const,
    districts: (provinceCode: string) => ['locations', 'districts', provinceCode] as const,
    wards: (districtCode: string) => ['locations', 'wards', districtCode] as const,
  },
};
