export type RouteDayStartMode = 'start' | 'add_missing' | 'replace';

export type RouteDayStopStatus =
  | 'not_visited'
  | 'visiting'
  | 'visited'
  | 'gps_exception'
  | 'skipped';

export interface RouteDayStopCustomer {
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

export interface RouteDayStop {
  id: number;
  position: number;
  posCustomerId: number;
  status: RouteDayStopStatus;
  customer: RouteDayStopCustomer | null;
  reason?: { code: string; name: string; note: string | null } | null;
  reasonPending?: boolean;
  addedDuringDay?: boolean;
  skippedAt?: string | null;
  visit?: {
    id: number;
    checkInAt: string;
    checkOutAt: string | null;
    gpsStatus: string;
    isShort: boolean;
  } | null;
  pinnedNote?: {
    id: number;
    content: string;
    authorName: string;
    createdAt: string;
  } | null;
  onBehalfOf?: {
    userId: number;
    fullName: string;
  } | null;
}

export interface RouteDay {
  id: number;
  status: string;
  endKind: string | null;
  endedAt: string | null;
  totalStops: number;
  progress: {
    done: number;
    total: number;
    percent: number;
  };
  routeDate: string;
  name: string;
  sourceRouteId: number | null;
  startedAt: string | null;
  stops: RouteDayStop[];
}

export interface StartRouteDayPayload {
  routeId: number;
  mergeRouteIds?: number[];
  mode?: RouteDayStartMode;
}

export interface SkipReasonOption {
  code: string;
  name: string;
  requiresNote?: boolean;
}

export interface EndRouteDayReasonItem {
  stopId: number;
  reasonCode: string;
  note?: string;
}

export interface EndRouteDayPayload {
  reasons: EndRouteDayReasonItem[];
}

export interface EndRouteDayResult {
  routeDay: Record<string, unknown>;
  skippedStopIds: number[];
}
