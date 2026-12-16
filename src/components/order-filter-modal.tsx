import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BirthDateModal } from '@/components/birth-date-modal';
import { useSaleOrderFiltersQuery } from '@/queries';
import { SaleOrderSource, SaleOrderStatus } from '@/types';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

export type OrderDatePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'last7days'
  | 'thisMonth'
  | 'lastMonth'
  | 'custom';

export interface OrderFilterState {
  datePreset: OrderDatePreset;
  customFromDate: string;
  customToDate: string;
  statuses: SaleOrderStatus[];
  sources: SaleOrderSource[];
  creatorIds: number[];
}

export const INITIAL_ORDER_FILTERS: OrderFilterState = {
  datePreset: 'all',
  customFromDate: '',
  customToDate: '',
  statuses: [],
  sources: [],
  creatorIds: [],
};

const DATE_PRESETS: { key: OrderDatePreset; label: string }[] = [
  { key: 'all', label: 'Tất cả thời gian' },
  { key: 'today', label: 'Hôm nay' },
  { key: 'yesterday', label: 'Hôm qua' },
  { key: 'last7days', label: '7 ngày qua' },
  { key: 'thisMonth', label: 'Tháng này' },
  { key: 'lastMonth', label: 'Tháng trước' },
  { key: 'custom', label: 'Tuỳ chọn ngày' },
];

const STATUS_ITEMS: {
  key: SaleOrderStatus;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
}[] = [
  { key: 'draft', label: 'Đơn tạm', icon: 'pencil', iconBg: '#94A3B8' },
  { key: 'in_progress', label: 'Đang xử lý', icon: 'time', iconBg: BRAND_BLUE },
  { key: 'completed', label: 'Hoàn thành', icon: 'checkmark-circle', iconBg: '#10B981' },
  { key: 'cancelled', label: 'Đã huỷ', icon: 'close-circle', iconBg: '#EF4444' },
  { key: 'undeliverable', label: 'Không giao được', icon: 'car', iconBg: '#F59E0B' },
];

const SOURCE_ITEMS: {
  key: SaleOrderSource;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
}[] = [
  { key: 'dms', label: 'DMS', icon: 'phone-portrait', iconBg: BRAND_BLUE },
  { key: 'pos', label: 'POS', icon: 'storefront', iconBg: '#6366F1' },
  { key: 'app', label: 'App', icon: 'cart', iconBg: '#10B981' },
];

function formatYmd(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toIsoYmd(ddmmyyyy: string): string | undefined {
  const parts = ddmmyyyy.trim().split('/');
  if (parts.length !== 3) return undefined;
  const [dd, mm, yyyy] = parts;
  if (!dd || !mm || !yyyy || yyyy.length !== 4) return undefined;
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

/**
 * Resolves the selected date preset into YYYY-MM-DD bounds for GET /orders/sale.
 */
export function resolveOrderDateRange(filters: OrderFilterState): {
  fromDate?: string;
  toDate?: string;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (filters.datePreset) {
    case 'today': {
      const ymd = formatYmd(today);
      return { fromDate: ymd, toDate: ymd };
    }
    case 'yesterday': {
      const y = new Date(today);
      y.setDate(today.getDate() - 1);
      const ymd = formatYmd(y);
      return { fromDate: ymd, toDate: ymd };
    }
    case 'last7days': {
      const start = new Date(today);
      start.setDate(today.getDate() - 6);
      return { fromDate: formatYmd(start), toDate: formatYmd(today) };
    }
    case 'thisMonth': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { fromDate: formatYmd(start), toDate: formatYmd(today) };
    }
    case 'lastMonth': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      return { fromDate: formatYmd(start), toDate: formatYmd(end) };
    }
    case 'custom': {
      return {
        fromDate: toIsoYmd(filters.customFromDate),
        toDate: toIsoYmd(filters.customToDate),
      };
    }
    default:
      return {};
  }
}

interface OrderFilterModalProps {
  visible: boolean;
  initialFilters: OrderFilterState;
  onClose: () => void;
  onApply: (next: OrderFilterState) => void;
}

export function OrderFilterModal({
  visible,
  initialFilters,
  onClose,
  onApply,
}: OrderFilterModalProps) {
  const [draft, setDraft] = useState<OrderFilterState>(initialFilters);
  const [pickingCreators, setPickingCreators] = useState(false);
  const [creatorSearch, setCreatorSearch] = useState('');
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to' | null>(null);

  const filtersQuery = useSaleOrderFiltersQuery(visible);
  const staffList = useMemo(
    () => filtersQuery.data?.staff ?? [],
    [filtersQuery.data],
  );

  const filteredStaffList = useMemo(() => {
    const q = creatorSearch.trim().toLowerCase();
    if (!q) return staffList;
    return staffList.filter((staff) =>
      (staff.name || staff.fullName || '').toLowerCase().includes(q),
    );
  }, [creatorSearch, staffList]);

  const toggleStatus = (key: SaleOrderStatus) => {
    setDraft((prev) => ({
      ...prev,
      statuses: prev.statuses.includes(key)
        ? prev.statuses.filter((s) => s !== key)
        : [...prev.statuses, key],
    }));
  };

  const toggleSource = (key: SaleOrderSource) => {
    setDraft((prev) => ({
      ...prev,
      sources: prev.sources.includes(key)
        ? prev.sources.filter((s) => s !== key)
        : [...prev.sources, key],
    }));
  };

  const toggleCreator = (posUserId: number) => {
    setDraft((prev) => ({
      ...prev,
      creatorIds: prev.creatorIds.includes(posUserId)
        ? prev.creatorIds.filter((id) => id !== posUserId)
        : [...prev.creatorIds, posUserId],
    }));
  };

  const creatorLabel = useMemo(() => {
    if (draft.creatorIds.length === 0) return 'Tất cả';
    if (draft.creatorIds.length === 1) {
      const found = staffList.find((s) => s.posUserId === draft.creatorIds[0]);
      return found?.name || found?.fullName || '1 nhân viên';
    }
    return `${draft.creatorIds.length} nhân viên`;
  }, [draft.creatorIds, staffList]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (pickingCreators) {
          setPickingCreators(false);
          return;
        }
        onClose();
      }}>
      <View style={styles.backdrop}>
        <Pressable style={styles.overlay} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />

          {/* Header */}
          <View style={styles.header}>
            {pickingCreators ? (
              <Pressable
                style={styles.circleBtn}
                onPress={() => setPickingCreators(false)}
                hitSlop={8}>
                <Ionicons name="chevron-back" size={18} color={BRAND_BLUE} />
              </Pressable>
            ) : (
              <View style={styles.headerSpacer} />
            )}
            <Text style={styles.title}>
              {pickingCreators ? 'Chọn người tạo' : 'Lọc đơn hàng'}
            </Text>
            <Pressable style={styles.circleBtn} onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={18} color={BRAND_BLUE} />
            </Pressable>
          </View>

          {pickingCreators ? (
            <>
              <View style={styles.creatorSearchPill}>
                <Ionicons name="search-outline" size={18} color="#9CA3AF" />
                <TextInput
                  style={styles.creatorSearchInput}
                  placeholder="Tìm theo tên nhân viên..."
                  placeholderTextColor="#9CA3AF"
                  value={creatorSearch}
                  onChangeText={setCreatorSearch}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {creatorSearch.length > 0 && (
                  <Pressable onPress={() => setCreatorSearch('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={17} color="#9CA3AF" />
                  </Pressable>
                )}
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}>
                {filtersQuery.isPending ? (
                  <View style={styles.stateBox}>
                    <ActivityIndicator color={BRAND_BLUE} />
                    <Text style={styles.stateText}>Đang tải danh sách nhân viên...</Text>
                  </View>
                ) : filteredStaffList.length === 0 ? (
                  <View style={styles.stateBox}>
                    <Ionicons name="people-outline" size={32} color="#9CA3AF" />
                    <Text style={styles.stateText}>
                      {creatorSearch.trim()
                        ? 'Không tìm thấy nhân viên phù hợp.'
                        : 'Không có danh sách nhân viên.'}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.groupedCard}>
                    {filteredStaffList.map((staff, idx) => {
                      const checked = draft.creatorIds.includes(staff.posUserId);
                      return (
                        <View key={staff.posUserId}>
                          {idx > 0 && <View style={styles.divider} />}
                          <Pressable
                            style={({ pressed }) => [
                              styles.row,
                              pressed && styles.pressed,
                            ]}
                            onPress={() => toggleCreator(staff.posUserId)}>
                            <Text style={styles.rowLabel}>
                              {staff.name || staff.fullName || `Nhân viên #${staff.posUserId}`}
                            </Text>
                            <View
                              style={[
                                styles.checkbox,
                                checked && styles.checkboxChecked,
                              ]}>
                              {checked && (
                                <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                              )}
                            </View>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                )}
              </ScrollView>
            </>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}>
              {/* THỜI GIAN TẠO */}
              <Text style={styles.sectionHeader}>THỜI GIAN TẠO</Text>
              <View style={styles.groupedCard}>
                {DATE_PRESETS.map((preset, idx) => {
                  const selected = draft.datePreset === preset.key;
                  return (
                    <View key={preset.key}>
                      {idx > 0 && <View style={styles.divider} />}
                      <Pressable
                        style={({ pressed }) => [
                          styles.row,
                          pressed && styles.pressed,
                        ]}
                        onPress={() =>
                          setDraft((prev) => ({ ...prev, datePreset: preset.key }))
                        }>
                        <Text style={styles.rowLabel}>{preset.label}</Text>
                        {selected ? (
                          <Ionicons name="checkmark" size={18} color={BRAND_BLUE} />
                        ) : null}
                      </Pressable>
                    </View>
                  );
                })}
              </View>

              {draft.datePreset === 'custom' && (
                <View style={[styles.groupedCard, styles.customDateCard]}>
                  <Pressable
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                    onPress={() => setDatePickerTarget('from')}>
                    <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                      <Ionicons name="calendar" size={16} color="#FFFFFF" />
                    </View>
                    <Text style={styles.rowLabel}>Từ ngày</Text>
                    <Text
                      style={[
                        styles.dateValueText,
                        draft.customFromDate && styles.dateValueTextActive,
                      ]}>
                      {draft.customFromDate || 'Chọn ngày'}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                  </Pressable>

                  <View style={styles.divider} />

                  <Pressable
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                    onPress={() => setDatePickerTarget('to')}>
                    <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                      <Ionicons name="calendar" size={16} color="#FFFFFF" />
                    </View>
                    <Text style={styles.rowLabel}>Đến ngày</Text>
                    <Text
                      style={[
                        styles.dateValueText,
                        draft.customToDate && styles.dateValueTextActive,
                      ]}>
                      {draft.customToDate || 'Chọn ngày'}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                  </Pressable>
                </View>
              )}

              {/* TRẠNG THÁI */}
              <Text style={styles.sectionHeader}>TRẠNG THÁI</Text>
              <View style={styles.groupedCard}>
                {STATUS_ITEMS.map((item, idx) => {
                  const checked = draft.statuses.includes(item.key);
                  return (
                    <View key={item.key}>
                      {idx > 0 && <View style={styles.divider} />}
                      <Pressable
                        style={({ pressed }) => [
                          styles.row,
                          pressed && styles.pressed,
                        ]}
                        onPress={() => toggleStatus(item.key)}>
                        <View
                          style={[styles.iconBox, { backgroundColor: item.iconBg }]}>
                          <Ionicons name={item.icon} size={16} color="#FFFFFF" />
                        </View>
                        <Text style={styles.rowLabel}>{item.label}</Text>
                        <View
                          style={[
                            styles.checkbox,
                            checked && styles.checkboxChecked,
                          ]}>
                          {checked && (
                            <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                          )}
                        </View>
                      </Pressable>
                    </View>
                  );
                })}
              </View>

              {/* NGUỒN ĐƠN */}
              <Text style={styles.sectionHeader}>NGUỒN ĐƠN</Text>
              <View style={styles.groupedCard}>
                {SOURCE_ITEMS.map((item, idx) => {
                  const checked = draft.sources.includes(item.key);
                  return (
                    <View key={item.key}>
                      {idx > 0 && <View style={styles.divider} />}
                      <Pressable
                        style={({ pressed }) => [
                          styles.row,
                          pressed && styles.pressed,
                        ]}
                        onPress={() => toggleSource(item.key)}>
                        <View
                          style={[styles.iconBox, { backgroundColor: item.iconBg }]}>
                          <Ionicons name={item.icon} size={16} color="#FFFFFF" />
                        </View>
                        <Text style={styles.rowLabel}>{item.label}</Text>
                        <View
                          style={[
                            styles.checkbox,
                            checked && styles.checkboxChecked,
                          ]}>
                          {checked && (
                            <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                          )}
                        </View>
                      </Pressable>
                    </View>
                  );
                })}
              </View>

              {/* NGƯỜI TẠO */}
              <Text style={styles.sectionHeader}>NGƯỜI TẠO</Text>
              <View style={styles.groupedCard}>
                <Pressable
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                  onPress={() => setPickingCreators(true)}>
                  <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                    <Ionicons name="pencil" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.rowLabel}>Người tạo</Text>
                  <Text style={styles.creatorValue}>{creatorLabel}</Text>
                  <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                </Pressable>
              </View>
            </ScrollView>
          )}

          {/* Bottom Actions */}
          <View style={styles.footerRow}>
            <Pressable
              style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
              onPress={() => {
                setDraft(INITIAL_ORDER_FILTERS);
                setPickingCreators(false);
              }}>
              <Text style={styles.clearBtnText}>Xoá lọc</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.applyBtn, pressed && styles.pressed]}
              onPress={() => {
                setPickingCreators(false);
                onApply(draft);
              }}>
              <Text style={styles.applyBtnText}>Áp dụng</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {datePickerTarget !== null && (
        <BirthDateModal
          visible={datePickerTarget !== null}
          value={
            datePickerTarget === 'from'
              ? draft.customFromDate
              : draft.customToDate
          }
          title={datePickerTarget === 'from' ? 'Từ ngày' : 'Đến ngày'}
          defaultToToday
          onClose={() => setDatePickerTarget(null)}
          onConfirm={(formatted) => {
            setDraft((prev) =>
              datePickerTarget === 'from'
                ? { ...prev, customFromDate: formatted }
                : { ...prev, customToDate: formatted },
            );
            setDatePickerTarget(null);
          }}
        />
      )}
    </Modal>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  android: {
    elevation: 1,
  },
  web: {
    boxShadow: '0px 1px 6px rgba(15, 23, 42, 0.04)',
  },
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    backgroundColor: SCREEN_BG,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerSpacer: {
    width: 34,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  circleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EBF2FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: 16,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '600',
    color: TEXT_MUTED,
    letterSpacing: 0.4,
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
  },
  groupedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    ...cardShadow,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    borderColor: BRAND_BLUE,
    backgroundColor: BRAND_BLUE,
  },
  creatorValue: {
    fontSize: 15,
    color: TEXT_MUTED,
  },
  creatorSearchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    height: 42,
    paddingHorizontal: 12,
    gap: 8,
    marginTop: 4,
    marginBottom: 12,
    ...cardShadow,
  },
  creatorSearchInput: {
    flex: 1,
    fontSize: 14,
    color: TEXT_DARK,
  },
  customDateCard: {
    marginTop: 12,
  },
  dateValueText: {
    fontSize: 15,
    color: TEXT_MUTED,
  },
  dateValueTextActive: {
    color: TEXT_DARK,
    fontWeight: '500',
  },
  stateBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 8,
  },
  stateText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
  },
  clearBtn: {
    flex: 1,
    height: 48,
    borderRadius: 999,
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  applyBtn: {
    flex: 1,
    height: 48,
    borderRadius: 999,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.78,
  },
});
