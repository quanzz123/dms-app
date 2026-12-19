export interface VisitSettings {
  radiusM: number;
  maxAccuracyM: number;
  retrySeconds: number;
  gpsWaitSeconds: number;
  autoCheckoutMinutes: number;
  shortVisitMinutes: number;
  routeDayCloseTime: string;
}

export interface CheckInPayload {
  latitude: number;
  longitude: number;
  accuracyM: number;
  clientId: string;
  stopId: number;
  capturedAt: string;
  isMockLocation?: boolean;
  clientGpsStatus?: 'inside' | 'outside' | 'weak_gps';
  exceptionReasonCode?: string;
  exceptionNote?: string;
  note?: string;
  photoMediaIds: number[];
}

export interface CheckOutByIdPayload {
  clientId: string;
  capturedAt: string;
  resultCode: string;
  resultReason?: string;
  resultNote?: string;
  latitude?: number;
  longitude?: number;
  accuracyM?: number;
  isMockLocation?: boolean;
}

export interface CheckOutPayload extends CheckOutByIdPayload {
  checkInClientId: string;
}

export interface VisitExceptionReason {
  code: string;
  name: string;
  requiresNote: boolean;
}

export interface VisitResultOption {
  code: string;
  name: string;
  requiresNote: boolean;
}

export interface VisitPhoto {
  mediaId: number;
  url: string;
}

export interface VisitOrderItem {
  posInvoiceId: number;
  code: string;
  itemCount?: number;
  createdAt?: string | null;
  totalAmount?: number | null;
}

export interface VisitDetailResponse {
  visit: CurrentVisit | null;
  orders: VisitOrderItem[];
}

export interface CurrentVisit {
  id: number;
  clientId: string;
  routeDayStopId: number;
  posCustomerId: number;
  checkInAt: string;
  gpsStatus: string;
  distanceM: number | null;
  setsCustomerLocation: boolean;
  exceptionReason: {
    code: string;
    name: string;
    note: string | null;
  } | null;
  photos: VisitPhoto[];
  checkOutAt: string | null;
  checkOutKind: string | null;
  note: string | null;
  result: {
    code?: string;
    name?: string;
    note?: string | null;
    reason?: string | null;
  } | null;
  isShort: boolean;
  autoCheckOutAt: string | null;
}
