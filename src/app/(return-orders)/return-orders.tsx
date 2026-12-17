import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BirthDateModal } from '@/components/birth-date-modal';
import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { useReturnOrdersInfiniteQuery } from '@/queries';
import {
  ReturnOrderItem,
  ReturnOrderStatus,
  ReturnOrderType,
} from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

interface ReturnOrderFilters {
  fromDate: string; // DD/MM/YYYY
  toDate: string; // DD/MM/YYYY
  statuses: ReturnOrderStatus[];
  types: ReturnOrderType[];
}

const INITIAL_FILTERS: ReturnOrderFilters = {
  fromDate: '',
  toDate: '',
  statuses: [],
  types: [],
};

const STATUS_ITEMS: {
  key: ReturnOrderStatus;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  badgeBg: string;
  badgeText: string;
}[] = [
  {
    key: 'returned',
    label: 'Đã trả',
    icon: 'checkmark-circle',
    iconBg: '#10B981',
    badgeBg: '#D1FAE5',
    badgeText: '#059669',
  },
  {
    key: 'cancelled',
    label: 'Đã huỷ',
    icon: 'close-circle',
    iconBg: '#EF4444',
    badgeBg: '#FEE2E2',
    badgeText: '#DC2626',
  },
];

const STATUS_MAP: Record<
  ReturnOrderStatus,
  { label: string; badgeBg: string; badgeText: string }
> = {
  returned: STATUS_ITEMS[0],
  cancelled: STATUS_ITEMS[1],
};

const TYPE_ITEMS: {
  key: ReturnOrderType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
}[] = [
  {
    key: 'invoice',
    label: 'Trả theo hoá đơn',
    icon: 'receipt',
    iconBg: '#F59E0B',
  },
  {
    key: 'express',
    label: 'Trả nhanh',
    icon: 'return-down-back',
    iconBg: '#6366F1',
  },
  {
    key: 'exchange',
    label: 'Đổi hàng',
    icon: 'swap-horizontal',
    iconBg: BRAND_BLUE,
  },
];

const TYPE_LABEL_MAP: Record<ReturnOrderType, string> = {
  invoice: 'Trả theo hoá đơn',
  express: 'Trả nhanh',
  exchange: 'Đổi hàng',
};

function toIsoYmd(ddmmyyyy: string): string | undefined {
  const parts = ddmmyyyy.trim().split('/');
  if (parts.length !== 3) return undefined;
  const [dd, mm, yyyy] = parts;
  if (!dd || !mm || !yyyy || yyyy.length !== 4) return undefined;
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

function EmptyReceiptIllustration() {
  return (
    <View style={styles.emptyIllustrationWrap}>
      <View style={styles.emptyCircleBg}>
        <View style={styles.receiptPaper}>
          <View style={styles.receiptLine} />
          <View style={styles.receiptEyesRow}>
            <View style={styles.receiptEye} />
            <View style={styles.receiptEye} />
          </View>
          <View style={styles.receiptSmile} />
        </View>
      </View>
      <View style={styles.coinBadge}>
        <View style={styles.coinInner} />
      </View>
    </View>
  );
}

export default function ReturnOrdersScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState<ReturnOrderFilters>(INITIAL_FILTERS);
  const [draftFilters, setDraftFilters] = useState<ReturnOrderFilters>(INITIAL_FILTERS);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'from' | 'to' | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const returnOrdersQuery = useReturnOrdersInfiniteQuery({
    search: debouncedSearch || undefined,
    statuses: filters.statuses,
    types: filters.types,
    fromDate: toIsoYmd(filters.fromDate),
    toDate: toIsoYmd(filters.toDate),
  });

  useRefreshOnFocus(returnOrdersQuery.refetch);

  const items = useMemo(
    () => returnOrdersQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [returnOrdersQuery.data],
  );
  const isLoading = returnOrdersQuery.isPending && Boolean(accessToken);
  const isRefreshing =
    returnOrdersQuery.isRefetching && !returnOrdersQuery.isFetchingNextPage;
  const isLoadingMore = returnOrdersQuery.isFetchingNextPage;
  const errorMessage =
    returnOrdersQuery.error instanceof Error
      ? returnOrdersQuery.error.message
      : returnOrdersQuery.isError
        ? 'Không thể tải danh sách phiếu trả hàng.'
        : null;

  const hasActiveFilters =
    Boolean(filters.fromDate) ||
    Boolean(filters.toDate) ||
    filters.statuses.length > 0 ||
    filters.types.length > 0;

  const openFilterModal = () => {
    setDraftFilters(filters);
    setFilterModalVisible(true);
  };

  const toggleDraftStatus = (status: ReturnOrderStatus) => {
    setDraftFilters((prev) => ({
      ...prev,
      statuses: prev.statuses.includes(status)
        ? prev.statuses.filter((s) => s !== status)
        : [...prev.statuses, status],
    }));
  };

  const toggleDraftType = (type: ReturnOrderType) => {
    setDraftFilters((prev) => ({
      ...prev,
      types: prev.types.includes(type)
        ? prev.types.filter((t) => t !== type)
        : [...prev.types, type],
    }));
  };

  const renderItem = ({ item }: { item: ReturnOrderItem }) => {
    const statusMeta = STATUS_MAP[item.status] ?? {
      label: item.status,
      badgeBg: '#F1F5F9',
      badgeText: '#64748B',
    };
    const typeLabel = TYPE_LABEL_MAP[item.type] ?? item.type;

    return (
      <Pressable
        style={({ pressed }) => [styles.rowCard, pressed && styles.pressed]}
        onPress={() =>
          router.push({
            pathname: '/return-order-detail',
            params: {
              posReturnOrderId: String(item.posReturnOrderId),
              code: item.code,
              status: item.status,
            },
          })
        }>
        <View style={styles.rowTop}>
          <Text style={styles.customerName} numberOfLines={1}>
            {item.customerName || 'Khách lẻ'}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: statusMeta.badgeBg }]}>
            <Text style={[styles.statusBadgeText, { color: statusMeta.badgeText }]}>
              {statusMeta.label}
            </Text>
          </View>
        </View>

        <View style={styles.rowMid}>
          <Text style={styles.codeText}>{item.code}</Text>
          <View style={styles.typeBadge}>
            <Text style={styles.typeBadgeText}>{typeLabel}</Text>
          </View>
        </View>

        <View style={styles.rowBottom}>
          <View style={styles.timeWrap}>
            <Ionicons name="time-outline" size={15} color={BRAND_BLUE} />
            <Text style={styles.timeText}>{formatDateTime(item.createdAt)}</Text>
          </View>
          <Text style={styles.totalText}>{formatVnd(item.total)}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <SafeAreaView edges={['top']} style={styles.safeTop}>
        {__DEV__ && (
          <View style={styles.stagingBadge}>
            <Text style={styles.stagingText}>STAGING</Text>
          </View>
        )}

        <View style={styles.headerRow}>
          <Pressable
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Quay lại">
            <Ionicons name="chevron-back" size={22} color={BRAND_BLUE} />
          </Pressable>
          <Text style={styles.headerTitle}>Phiếu trả hàng</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchPill}>
            <Ionicons name="search-outline" size={19} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm theo khách hàng hoặc mã phiếu..."
              placeholderTextColor="#9CA3AF"
              value={searchInput}
              onChangeText={setSearchInput}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {searchInput.length > 0 && (
              <Pressable onPress={() => setSearchInput('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </Pressable>
            )}
          </View>

          <Pressable
            style={({ pressed }) => [styles.filterBtn, pressed && styles.pressed]}
            onPress={openFilterModal}
            accessibilityRole="button"
            accessibilityLabel="Lọc phiếu trả hàng">
            <Ionicons name="funnel-outline" size={19} color={BRAND_BLUE} />
            {hasActiveFilters && <View style={styles.filterDot} />}
          </Pressable>
        </View>
      </SafeAreaView>

      <View style={styles.content}>
        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
            <Text style={styles.stateText}>Đang tải phiếu trả hàng...</Text>
          </View>
        ) : errorMessage && items.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => void returnOrdersQuery.refetch()}>
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => String(item.posReturnOrderId)}
            renderItem={renderItem}
            ItemSeparatorComponent={() => <View style={styles.divider} />}
            contentContainerStyle={[
              items.length === 0 ? styles.emptyListContent : styles.listCard,
              { paddingBottom: Math.max(insets.bottom, 20) },
            ]}
            showsVerticalScrollIndicator={false}
            onEndReached={() => {
              if (!isLoading && !isRefreshing && !isLoadingMore && returnOrdersQuery.hasNextPage) {
                void returnOrdersQuery.fetchNextPage();
              }
            }}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => void returnOrdersQuery.refetch()}
                tintColor={BRAND_BLUE}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyCard}>
                <EmptyReceiptIllustration />
                <Text style={styles.emptyTitle}>
                  {debouncedSearch || hasActiveFilters
                    ? 'Không tìm thấy phiếu trả hàng phù hợp'
                    : 'Chưa có phiếu trả hàng nào'}
                </Text>
              </View>
            }
            ListFooterComponent={
              isLoadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator color={BRAND_BLUE} />
                </View>
              ) : undefined
            }
          />
        )}
      </View>

      {/* Filter Modal */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalOverlay}
            onPress={() => setFilterModalVisible(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalGrabber} />
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderSpacer} />
              <Text style={styles.modalTitle}>Lọc phiếu trả hàng</Text>
              <Pressable
                style={styles.modalCloseBtn}
                onPress={() => setFilterModalVisible(false)}
                hitSlop={8}>
                <Ionicons name="close" size={18} color={BRAND_BLUE} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}>
              {/* Thời gian */}
              <Text style={styles.filterSectionLabel}>Thời gian</Text>
              <View style={styles.groupedCard}>
                <Pressable
                  style={({ pressed }) => [styles.filterRow, pressed && styles.pressed]}
                  onPress={() => setDatePickerTarget('from')}>
                  <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                    <Ionicons name="calendar" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.filterRowLabel}>Từ ngày</Text>
                  <Text
                    style={[
                      styles.dateValueText,
                      draftFilters.fromDate && styles.dateValueTextActive,
                    ]}>
                    {draftFilters.fromDate || 'Chọn ngày'}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                </Pressable>

                <View style={styles.divider} />

                <Pressable
                  style={({ pressed }) => [styles.filterRow, pressed && styles.pressed]}
                  onPress={() => setDatePickerTarget('to')}>
                  <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                    <Ionicons name="calendar" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.filterRowLabel}>Đến ngày</Text>
                  <Text
                    style={[
                      styles.dateValueText,
                      draftFilters.toDate && styles.dateValueTextActive,
                    ]}>
                    {draftFilters.toDate || 'Chọn ngày'}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                </Pressable>
              </View>

              {/* Trạng thái */}
              <Text style={styles.filterSectionLabel}>Trạng thái</Text>
              <View style={styles.groupedCard}>
                {STATUS_ITEMS.map((opt, idx) => {
                  const checked = draftFilters.statuses.includes(opt.key);
                  return (
                    <View key={opt.key}>
                      {idx > 0 && <View style={styles.divider} />}
                      <Pressable
                        style={({ pressed }) => [
                          styles.filterRow,
                          pressed && styles.pressed,
                        ]}
                        onPress={() => toggleDraftStatus(opt.key)}>
                        <View style={[styles.iconBox, { backgroundColor: opt.iconBg }]}>
                          <Ionicons name={opt.icon} size={16} color="#FFFFFF" />
                        </View>
                        <Text style={styles.filterRowLabel}>{opt.label}</Text>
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

              {/* Loại phiếu */}
              <Text style={styles.filterSectionLabel}>Loại phiếu</Text>
              <View style={styles.groupedCard}>
                {TYPE_ITEMS.map((opt, idx) => {
                  const checked = draftFilters.types.includes(opt.key);
                  return (
                    <View key={opt.key}>
                      {idx > 0 && <View style={styles.divider} />}
                      <Pressable
                        style={({ pressed }) => [
                          styles.filterRow,
                          pressed && styles.pressed,
                        ]}
                        onPress={() => toggleDraftType(opt.key)}>
                        <View style={[styles.iconBox, { backgroundColor: opt.iconBg }]}>
                          <Ionicons name={opt.icon} size={16} color="#FFFFFF" />
                        </View>
                        <Text style={styles.filterRowLabel}>{opt.label}</Text>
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
            </ScrollView>

            <View style={styles.footerRow}>
              <Pressable
                style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
                onPress={() => setDraftFilters(INITIAL_FILTERS)}>
                <Text style={styles.clearBtnText}>Xoá lọc</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [styles.applyBtn, pressed && styles.pressed]}
                onPress={() => {
                  setFilters(draftFilters);
                  setFilterModalVisible(false);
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
                ? draftFilters.fromDate
                : draftFilters.toDate
            }
            title={datePickerTarget === 'from' ? 'Từ ngày' : 'Đến ngày'}
            defaultToToday
            onClose={() => setDatePickerTarget(null)}
            onConfirm={(formatted) => {
              setDraftFilters((prev) =>
                datePickerTarget === 'from'
                  ? { ...prev, fromDate: formatted }
                  : { ...prev, toDate: formatted },
              );
              setDatePickerTarget(null);
            }}
          />
        )}
      </Modal>
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  android: {
    elevation: 2,
  },
  web: {
    boxShadow: '0px 2px 10px rgba(15, 23, 42, 0.05)',
  },
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  safeTop: {
    backgroundColor: SCREEN_BG,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  stagingBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DC2626',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    marginBottom: 4,
  },
  stagingText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  headerSpacer: {
    width: 38,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    height: 46,
    paddingHorizontal: 14,
    gap: 8,
    ...cardShadow,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: TEXT_DARK,
    paddingVertical: 8,
  },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    ...cardShadow,
  },
  filterDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_BLUE,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
  },
  stateText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  errorText: {
    fontSize: 14,
    color: '#DC2626',
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 4,
    backgroundColor: BRAND_BLUE,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyListContent: {
    flexGrow: 1,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
    ...cardShadow,
  },
  emptyIllustrationWrap: {
    width: 96,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  emptyCircleBg: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#EDF4FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptPaper: {
    width: 38,
    height: 46,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#1E293B',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    paddingTop: 9,
  },
  receiptLine: {
    width: 20,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: BRAND_BLUE,
    marginBottom: 9,
  },
  receiptEyesRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  receiptEye: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#1E293B',
  },
  receiptSmile: {
    width: 8,
    height: 4,
    borderBottomWidth: 2,
    borderColor: '#1E293B',
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  coinBadge: {
    position: 'absolute',
    bottom: 10,
    right: 12,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FBBF24',
    borderWidth: 2,
    borderColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    ...cardShadow,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
  },
  rowCard: {
    paddingVertical: 14,
    gap: 6,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  customerName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rowMid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  codeText: {
    fontSize: 13,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  typeBadge: {
    backgroundColor: '#E5F1FB',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typeBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  timeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeText: {
    fontSize: 13,
    color: '#4B5563',
  },
  totalText: {
    fontSize: 16,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  footerLoader: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  modalSheet: {
    backgroundColor: SCREEN_BG,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '86%',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
  },
  modalGrabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalHeaderSpacer: {
    width: 34,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EBF2FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScrollContent: {
    paddingBottom: 16,
  },
  filterSectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_MUTED,
    marginTop: 14,
    marginBottom: 8,
    marginLeft: 4,
  },
  groupedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    ...cardShadow,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  filterRowLabel: {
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
  dateValueText: {
    fontSize: 15,
    color: TEXT_MUTED,
  },
  dateValueTextActive: {
    color: TEXT_DARK,
    fontWeight: '500',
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
});
