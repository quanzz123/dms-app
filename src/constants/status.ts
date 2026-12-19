import { Ionicons } from '@expo/vector-icons';

import { AppColors } from '@/constants/theme';
import {
  ReturnOrderStatus,
  ReturnOrderType,
  ReturnRequestStatus,
  RouteDayStopStatus,
  SaleOrderSource,
  SaleOrderStatus,
  TaskStatus,
} from '@/types';

export interface SaleOrderStatusMeta {
  key: SaleOrderStatus;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  badgeBg: string;
  badgeText: string;
}

export const SALE_ORDER_STATUS_OPTIONS: SaleOrderStatusMeta[] = [
  {
    key: 'draft',
    label: 'Đơn tạm',
    icon: 'pencil',
    iconBg: AppColors.neutralIconBg,
    badgeBg: AppColors.neutralBadgeBg,
    badgeText: AppColors.neutralBadgeText,
  },
  {
    key: 'in_progress',
    label: 'Đang xử lý',
    icon: 'time',
    iconBg: AppColors.brandBlue,
    badgeBg: AppColors.lightBlueBg,
    badgeText: AppColors.brandBlue,
  },
  {
    key: 'completed',
    label: 'Hoàn thành',
    icon: 'checkmark-circle',
    iconBg: AppColors.successIconBg,
    badgeBg: AppColors.successBg,
    badgeText: AppColors.success,
  },
  {
    key: 'cancelled',
    label: 'Đã huỷ',
    icon: 'close-circle',
    iconBg: AppColors.dangerIconBg,
    badgeBg: AppColors.dangerBg,
    badgeText: AppColors.danger,
  },
  {
    key: 'undeliverable',
    label: 'Không giao được',
    icon: 'car',
    iconBg: AppColors.warningIconBg,
    badgeBg: AppColors.warningBg,
    badgeText: AppColors.warning,
  },
];

export const SALE_ORDER_STATUS_MAP: Record<SaleOrderStatus, SaleOrderStatusMeta> = {
  draft: SALE_ORDER_STATUS_OPTIONS[0],
  in_progress: SALE_ORDER_STATUS_OPTIONS[1],
  completed: SALE_ORDER_STATUS_OPTIONS[2],
  cancelled: SALE_ORDER_STATUS_OPTIONS[3],
  undeliverable: SALE_ORDER_STATUS_OPTIONS[4],
};

export interface SaleOrderSourceMeta {
  key: SaleOrderSource;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  solidIcon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
}

export const SALE_ORDER_SOURCE_OPTIONS: SaleOrderSourceMeta[] = [
  {
    key: 'dms',
    label: 'DMS',
    icon: 'phone-portrait-outline',
    solidIcon: 'phone-portrait',
    iconBg: AppColors.brandBlue,
  },
  {
    key: 'pos',
    label: 'POS',
    icon: 'storefront-outline',
    solidIcon: 'storefront',
    iconBg: AppColors.indigoIconBg,
  },
  {
    key: 'app',
    label: 'App',
    icon: 'apps-outline',
    solidIcon: 'cart',
    iconBg: AppColors.successIconBg,
  },
];

export const SALE_ORDER_SOURCE_MAP: Record<SaleOrderSource, SaleOrderSourceMeta> = {
  dms: SALE_ORDER_SOURCE_OPTIONS[0],
  pos: SALE_ORDER_SOURCE_OPTIONS[1],
  app: SALE_ORDER_SOURCE_OPTIONS[2],
};

export interface ReturnOrderStatusMeta {
  key: ReturnOrderStatus;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  badgeBg: string;
  badgeText: string;
}

export const RETURN_ORDER_STATUS_OPTIONS: ReturnOrderStatusMeta[] = [
  {
    key: 'returned',
    label: 'Đã trả',
    icon: 'checkmark-circle',
    iconBg: AppColors.successIconBg,
    badgeBg: AppColors.successBg,
    badgeText: AppColors.success,
  },
  {
    key: 'cancelled',
    label: 'Đã huỷ',
    icon: 'close-circle',
    iconBg: AppColors.dangerIconBg,
    badgeBg: AppColors.dangerBg,
    badgeText: AppColors.danger,
  },
];

export const RETURN_ORDER_STATUS_MAP: Record<
  ReturnOrderStatus,
  ReturnOrderStatusMeta
> = {
  returned: RETURN_ORDER_STATUS_OPTIONS[0],
  cancelled: RETURN_ORDER_STATUS_OPTIONS[1],
};

export interface ReturnOrderTypeMeta {
  key: ReturnOrderType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
}

export const RETURN_ORDER_TYPE_OPTIONS: ReturnOrderTypeMeta[] = [
  {
    key: 'invoice',
    label: 'Trả theo hoá đơn',
    icon: 'receipt',
    iconBg: AppColors.warningIconBg,
  },
  {
    key: 'express',
    label: 'Trả nhanh',
    icon: 'return-down-back',
    iconBg: AppColors.indigoIconBg,
  },
  {
    key: 'exchange',
    label: 'Đổi hàng',
    icon: 'swap-horizontal',
    iconBg: AppColors.brandBlue,
  },
];

export const RETURN_ORDER_TYPE_LABEL: Record<ReturnOrderType, string> = {
  invoice: RETURN_ORDER_TYPE_OPTIONS[0].label,
  express: RETURN_ORDER_TYPE_OPTIONS[1].label,
  exchange: RETURN_ORDER_TYPE_OPTIONS[2].label,
};

export interface ReturnRequestStatusMeta {
  key: ReturnRequestStatus;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  badgeBg: string;
  badgeText: string;
}

export const RETURN_REQUEST_STATUS_OPTIONS: ReturnRequestStatusMeta[] = [
  {
    key: 'pending',
    label: 'Chờ xử lý',
    icon: 'time',
    iconBg: AppColors.warningIconBg,
    badgeBg: AppColors.warningBg,
    badgeText: AppColors.warning,
  },
  {
    key: 'processed',
    label: 'Đã xử lý',
    icon: 'checkmark-circle',
    iconBg: AppColors.successIconBg,
    badgeBg: AppColors.successBg,
    badgeText: AppColors.success,
  },
  {
    key: 'rejected',
    label: 'Từ chối',
    icon: 'close-circle',
    iconBg: AppColors.dangerIconBg,
    badgeBg: AppColors.dangerBg,
    badgeText: AppColors.danger,
  },
];

export const RETURN_REQUEST_STATUS_MAP: Record<
  ReturnRequestStatus,
  ReturnRequestStatusMeta
> = {
  pending: RETURN_REQUEST_STATUS_OPTIONS[0],
  processed: RETURN_REQUEST_STATUS_OPTIONS[1],
  rejected: RETURN_REQUEST_STATUS_OPTIONS[2],
};

export interface TaskStatusMeta {
  key: TaskStatus;
  label: string;
  detailLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  badgeBg: string;
  badgeText: string;
  dateColor: string;
}

export const TASK_STATUS_OPTIONS: TaskStatusMeta[] = [
  {
    key: 'todo',
    label: 'Chưa làm',
    detailLabel: 'Cần làm',
    icon: 'time',
    iconBg: AppColors.brandBlue,
    badgeBg: AppColors.lightBlueBg,
    badgeText: AppColors.brandBlue,
    dateColor: AppColors.textMuted,
  },
  {
    key: 'overdue',
    label: 'Quá hạn',
    detailLabel: 'Quá hạn',
    icon: 'alarm',
    iconBg: AppColors.dangerIconBg,
    badgeBg: AppColors.dangerBg,
    badgeText: AppColors.dangerDark,
    dateColor: AppColors.dangerDark,
  },
  {
    key: 'done',
    label: 'Hoàn thành',
    detailLabel: 'Hoàn thành',
    icon: 'checkmark-circle',
    iconBg: AppColors.successIconBg,
    badgeBg: AppColors.successBg,
    badgeText: AppColors.success,
    dateColor: AppColors.textMuted,
  },
  {
    key: 'failed',
    label: 'Không hoàn thành',
    detailLabel: 'Không hoàn thành',
    icon: 'alert-circle',
    iconBg: AppColors.warningIconBg,
    badgeBg: AppColors.warningBg,
    badgeText: AppColors.warning,
    dateColor: AppColors.warning,
  },
];

export const TASK_STATUS_MAP: Record<TaskStatus, TaskStatusMeta> = {
  todo: TASK_STATUS_OPTIONS[0],
  overdue: TASK_STATUS_OPTIONS[1],
  done: TASK_STATUS_OPTIONS[2],
  failed: TASK_STATUS_OPTIONS[3],
};

export function getStopBadgeColors(status: RouteDayStopStatus): {
  bg: string;
  text: string;
  showCheck: boolean;
} {
  if (status === 'visited') {
    return { bg: AppColors.successIconBg, text: AppColors.cardBg, showCheck: true };
  }
  if (status === 'visiting') {
    return { bg: AppColors.brandBlue, text: AppColors.cardBg, showCheck: false };
  }
  if (status === 'gps_exception' || status === 'skipped') {
    return { bg: AppColors.warningIconBg, text: AppColors.cardBg, showCheck: false };
  }
  return { bg: AppColors.neutralIconBg, text: AppColors.cardBg, showCheck: false };
}
