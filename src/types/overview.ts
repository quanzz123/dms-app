export type OverviewPeriodType = 'day' | 'month' | 'quarter' | 'year';

export interface OverviewRouteDay {
  id: number;
  status: string;
}

export interface OverviewStops {
  total: number;
  visited: number;
  gpsException: number;
  notVisited: number;
  visiting: number;
  skipped: number;
  progress: {
    done: number;
    total: number;
    percent: number;
  };
}

export interface OverviewTodayOrders {
  count: number;
  totalValue: number;
}

export interface OverviewMonthly {
  month: string;
  newCustomers: number;
  revenue: number;
  revenueBasis: string;
  kpi: {
    target: number | null;
    achievedPercent: number | null;
  };
}

export interface OverviewPerformance {
  period: {
    type: OverviewPeriodType;
    from: string;
    to: string;
  };
  completedOrderCount: number;
  revenue: number;
  pointsDone: number;
  pointsTotal: number;
}

export interface OverviewData {
  date: string;
  routeDay: OverviewRouteDay | null;
  stops: OverviewStops | null;
  todayOrders: OverviewTodayOrders;
  monthly: OverviewMonthly;
  performance: OverviewPerformance;
}

export interface FetchOverviewParams {
  period?: OverviewPeriodType;
  date?: string;
  year?: number;
  month?: number;
  quarter?: number;
}
