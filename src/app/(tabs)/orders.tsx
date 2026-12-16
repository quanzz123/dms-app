import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import ReanimatedSwipeable, {
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  INITIAL_ORDER_FILTERS,
  OrderFilterModal,
  OrderFilterState,
  resolveOrderDateRange,
} from '@/components/order-filter-modal';
import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { useSaleOrdersInfiniteQuery } from '@/queries';
import { OrderDraft, useOrderDraftStore } from '@/stores';
import {
  SaleOrderItem,
  SaleOrderSource,
  SaleOrderStatus,
} from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

type OrdersTab = 'draft' | 'system';

const STATUS_OPTIONS: {
  key: SaleOrderStatus;
  label: string;
  bg: string;
  text: string;
}[] = [
  { key: 'draft', label: 'Đơn tạm', bg: '#F1F5F9', text: '#64748B' },
  { key: 'in_progress', label: 'Đang xử lý', bg: '#E5F1FB', text: BRAND_BLUE },
  { key: 'completed', label: 'Hoàn thành', bg: '#D1FAE5', text: '#059669' },
  { key: 'cancelled', label: 'Đã hủy', bg: '#FEE2E2', text: '#DC2626' },
  { key: 'undeliverable', label: 'Không giao được', bg: '#FEF3C7', text: '#B45309' },
];

const STATUS_META_MAP: Record<
  SaleOrderStatus,
  { label: string; bg: string; text: string }
> = {
  draft: STATUS_OPTIONS[0],
  in_progress: STATUS_OPTIONS[1],
  completed: STATUS_OPTIONS[2],
  cancelled: STATUS_OPTIONS[3],
  undeliverable: STATUS_OPTIONS[4],
};

const SOURCE_OPTIONS: {
  key: SaleOrderSource;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'dms', label: 'DMS', icon: 'phone-portrait-outline' },
  { key: 'pos', label: 'POS', icon: 'storefront-outline' },
  { key: 'app', label: 'App', icon: 'apps-outline' },
];

const SOURCE_META_MAP: Record<
  SaleOrderSource,
  { label: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  dms: SOURCE_OPTIONS[0],
  pos: SOURCE_OPTIONS[1],
  app: SOURCE_OPTIONS[2],
};

function SleepingCartIllustration() {
  return (
    <View style={styles.cartIllustrationWrap}>
      <View style={styles.cartCircleBg}>
        <View style={styles.cartHandle} />
        <View style={styles.cartBasket}>
          <View style={styles.cartEyesRow}>
            <View style={styles.cartEye} />
            <View style={styles.cartEye} />
          </View>
          <View style={styles.cartMouth} />
        </View>
        <View style={styles.cartWheelsRow}>
          <View style={styles.cartWheel} />
          <View style={styles.cartWheel} />
        </View>
      </View>
      <Text style={styles.sleepZ1}>z</Text>
      <Text style={styles.sleepZ2}>z</Text>
    </View>
  );
}

function SadBoxIllustration() {
  return (
    <View style={styles.sadBoxWrap}>
      <View style={styles.sadBoxCircle}>
        <View style={styles.sadBoxFlapLeft} />
        <View style={styles.sadBoxFlapRight} />
        <View style={styles.sadBoxBody}>
          <View style={styles.sadBoxTape} />
          <View style={styles.sadBoxEyesRow}>
            <View style={styles.sadBoxEye} />
            <View style={styles.sadBoxEye} />
          </View>
          <View style={styles.sadBoxMouth} />
        </View>
      </View>
      <View style={styles.sadBoxAlertBadge}>
        <Text style={styles.sadBoxAlertText}>!</Text>
      </View>
    </View>
  );
}

function formatDraftTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} · ${dd}/${mo}`;
}

function formatOrderDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

export default function OrdersScreen() {
  const { tab } = useLocalSearchParams<{ tab?: OrdersTab }>();
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [activeTab, setActiveTab] = useState<OrdersTab>('draft');

  useEffect(() => {
    if (tab === 'draft' || tab === 'system') {
      const timer = setTimeout(() => {
        setActiveTab(tab);
        router.setParams({ tab: undefined });
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [tab, router]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [orderFilters, setOrderFilters] = useState<OrderFilterState>(
    INITIAL_ORDER_FILTERS,
  );
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [draftToDelete, setDraftToDelete] = useState<OrderDraft | null>(null);
  const swipeableRefs = useRef<Record<string, SwipeableMethods | null>>({});

  const draftsByCustomer = useOrderDraftStore((state) => state.draftsByCustomer);
  const clearDraft = useOrderDraftStore((state) => state.clearDraft);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { fromDate, toDate } = useMemo(
    () => resolveOrderDateRange(orderFilters),
    [orderFilters],
  );

  const saleOrdersQuery = useSaleOrdersInfiniteQuery({
    search: activeTab === 'system' ? debouncedSearch || undefined : undefined,
    statuses: orderFilters.statuses,
    sources: orderFilters.sources,
    fromDate,
    toDate,
    creatorIds: orderFilters.creatorIds,
  });

  useRefreshOnFocus(saleOrdersQuery.refetch);

  const allDrafts = useMemo(
    () => Object.values(draftsByCustomer).sort((a, b) => b.updatedAt - a.updatedAt),
    [draftsByCustomer],
  );

  const filteredDrafts = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    if (!q) return allDrafts;
    return allDrafts.filter((draft) => {
      const nameMatch = (draft.customerName ?? '').toLowerCase().includes(q);
      const codeMatch = (draft.customerCode ?? '').toLowerCase().includes(q);
      const itemMatch = draft.items.some((line) =>
        line.product.name.toLowerCase().includes(q),
      );
      return nameMatch || codeMatch || itemMatch;
    });
  }, [allDrafts, searchInput]);

  const systemOrders = useMemo(
    () => saleOrdersQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [saleOrdersQuery.data],
  );

  const draftCount = allDrafts.length;
  const systemCount = saleOrdersQuery.data?.pages[0]?.meta.total ?? 0;

  const isSystemLoading = saleOrdersQuery.isPending && Boolean(accessToken);
  const isSystemRefreshing =
    saleOrdersQuery.isRefetching && !saleOrdersQuery.isFetchingNextPage;
  const isSystemLoadingMore = saleOrdersQuery.isFetchingNextPage;
  const systemErrorMessage =
    saleOrdersQuery.error instanceof Error
      ? saleOrdersQuery.error.message
      : saleOrdersQuery.isError
        ? 'Không thể tải danh sách đơn hàng.'
        : null;

  const hasActiveFilters =
    orderFilters.datePreset !== 'all' ||
    orderFilters.statuses.length > 0 ||
    orderFilters.sources.length > 0 ||
    orderFilters.creatorIds.length > 0;

  const floatingCtaBottom = Math.max(insets.bottom, 12) + 72;
  const listBottomPadding = floatingCtaBottom + 76;

  const openFilterModal = () => {
    setFilterModalVisible(true);
  };

  const handleOpenDraft = (draft: OrderDraft) => {
    router.push({
      pathname: '/order-create',
      params: {
        posCustomerId: draft.customerId,
        customerName: draft.customerName,
        customerCode: draft.customerCode,
        debt: draft.debt !== undefined ? String(draft.debt) : undefined,
      },
    });
  };

  const handleRequestDeleteDraft = (draft: OrderDraft) => {
    swipeableRefs.current[draft.customerId]?.close();
    setDraftToDelete(draft);
  };

  const handleConfirmDeleteDraft = () => {
    if (!draftToDelete) return;
    clearDraft(draftToDelete.customerId);
    setDraftToDelete(null);
  };

  const renderDraftCard = ({ item }: { item: OrderDraft }) => {
    const totalQty = item.items.reduce((sum, line) => sum + line.quantity, 0);
    const totalAmount = item.items.reduce((sum, line) => {
      const price = line.product.discountedPrice ?? line.product.price;
      return sum + price * line.quantity;
    }, 0);

    return (
      <ReanimatedSwipeable
        ref={(ref) => {
          swipeableRefs.current[item.customerId] = ref;
        }}
        containerStyle={styles.swipeContainer}
        friction={2}
        rightThreshold={40}
        overshootRight={false}
        renderRightActions={() => (
          <Pressable
            style={styles.swipeDeleteAction}
            onPress={() => handleRequestDeleteDraft(item)}
            accessibilityRole="button"
            accessibilityLabel="Xoá đơn tạm">
            <Ionicons name="trash-outline" size={22} color="#FFFFFF" />
          </Pressable>
        )}>
        <Pressable
          style={({ pressed }) => [styles.draftCard, pressed && styles.pressed]}
          onPress={() => handleOpenDraft(item)}>
          <View style={styles.draftHeader}>
            <View style={styles.draftCustomerWrap}>
              <Text style={styles.draftCustomerName} numberOfLines={1}>
                {item.customerName || `Khách hàng #${item.customerId}`}
              </Text>
              {item.customerCode ? (
                <Text style={styles.draftCustomerCode}>{item.customerCode}</Text>
              ) : null}
            </View>

            <View style={styles.draftBadge}>
              <Text style={styles.draftBadgeText}>Nháp</Text>
            </View>
          </View>

          <View style={styles.draftMetaRow}>
            <Text style={styles.draftMetaText}>
              {totalQty} sản phẩm · {item.priceBook?.name ?? 'Bảng giá chung'}
            </Text>
            <Text style={styles.draftTimeText}>{formatDraftTime(item.updatedAt)}</Text>
          </View>

          <View style={styles.draftFooter}>
            <Text style={styles.draftTotalLabel}>Tạm tính</Text>
            <Text style={styles.draftTotalValue}>{formatVnd(totalAmount)}</Text>
          </View>
        </Pressable>
      </ReanimatedSwipeable>
    );
  };

  const renderSystemOrderRow = ({ item }: { item: SaleOrderItem }) => {
    const statusMeta = STATUS_META_MAP[item.status] ?? {
      label: item.status,
      bg: '#F1F5F9',
      text: '#64748B',
    };
    const sourceMeta = SOURCE_META_MAP[item.source] ?? {
      label: item.source.toUpperCase(),
      icon: 'receipt-outline' as const,
    };

    return (
      <Pressable
        style={({ pressed }) => [styles.orderRow, pressed && styles.pressed]}
        onPress={() =>
          router.push({
            pathname: '/order-detail',
            params: {
              posInvoiceId: String(item.posInvoiceId),
              status: item.status,
              code: item.code,
            },
          })
        }>
        <View style={styles.orderTopLine}>
          <Text style={styles.orderCustomerName} numberOfLines={1}>
            {item.customerName || 'Khách lẻ'}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
            <Text style={[styles.statusBadgeText, { color: statusMeta.text }]}>
              {statusMeta.label}
            </Text>
          </View>
        </View>

        <Text style={styles.orderCode}>{item.code}</Text>

        <View style={styles.orderMetaLine}>
          <View style={styles.orderTimeWrap}>
            <Ionicons name="time-outline" size={15} color={BRAND_BLUE} />
            <Text style={styles.orderTimeText}>
              {formatOrderDateTime(item.completedAt ?? item.createdAt)}
            </Text>
          </View>

          <View style={styles.orderSourceWrap}>
            <Ionicons name={sourceMeta.icon} size={15} color={BRAND_BLUE} />
            <Text style={styles.orderSourceText}>{sourceMeta.label}</Text>
          </View>
        </View>

        <View style={styles.orderBottomLine}>
          <Text style={styles.orderTotalLabel}>
            Tổng thanh toán ({item.itemCount})
          </Text>
          <Text style={styles.orderTotalValue}>{formatVnd(item.total)}</Text>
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

        <Text style={styles.headerTitle}>Đơn hàng</Text>

        {/* Segmented Control */}
        <View style={styles.segmentTrack}>
          <Pressable
            style={[
              styles.segmentItem,
              activeTab === 'draft' && styles.segmentItemActive,
            ]}
            onPress={() => setActiveTab('draft')}>
            <Text
              style={[
                styles.segmentLabel,
                activeTab === 'draft' && styles.segmentLabelActive,
              ]}>
              Soạn đơn
            </Text>
            <View
              style={[
                styles.countPill,
                activeTab === 'draft' && styles.countPillActive,
              ]}>
              <Text
                style={[
                  styles.countPillText,
                  activeTab === 'draft' && styles.countPillTextActive,
                ]}>
                {draftCount}
              </Text>
            </View>
          </Pressable>

          <Pressable
            style={[
              styles.segmentItem,
              activeTab === 'system' && styles.segmentItemActive,
            ]}
            onPress={() => setActiveTab('system')}>
            <Text
              style={[
                styles.segmentLabel,
                activeTab === 'system' && styles.segmentLabelActive,
              ]}>
              Đơn hệ thống
            </Text>
            <View
              style={[
                styles.countPill,
                activeTab === 'system' && styles.countPillActive,
              ]}>
              <Text
                style={[
                  styles.countPillText,
                  activeTab === 'system' && styles.countPillTextActive,
                ]}>
                {systemCount}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Search + Filter Row */}
        <View style={styles.searchRow}>
          <View style={styles.searchPill}>
            <Ionicons name="search-outline" size={19} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder={
                activeTab === 'system'
                  ? 'Tìm mã đơn, tên khách'
                  : 'Tìm khách, SĐT, hàng, ghi chú'
              }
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

          {activeTab === 'system' && (
            <Pressable
              style={({ pressed }) => [styles.filterBtn, pressed && styles.pressed]}
              onPress={openFilterModal}
              accessibilityRole="button"
              accessibilityLabel="Lọc đơn hàng">
              <Ionicons name="funnel-outline" size={19} color={BRAND_BLUE} />
              {hasActiveFilters && <View style={styles.filterDot} />}
            </Pressable>
          )}
        </View>
      </SafeAreaView>

      {/* Main Content */}
      <View style={styles.content}>
        {activeTab === 'draft' ? (
          filteredDrafts.length === 0 ? (
            <View style={styles.emptyCard}>
              <SleepingCartIllustration />
              <Text style={styles.emptyTitle}>
                {searchInput.trim() ? 'Không tìm thấy đơn nháp' : 'Chưa có đơn nháp'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchInput.trim()
                  ? 'Thử tìm với tên khách hoặc sản phẩm khác.'
                  : 'Đơn nháp chỉ nằm trên máy này,\nđến khi bạn bấm Đặt hàng'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredDrafts}
              keyExtractor={(item) => item.customerId}
              renderItem={renderDraftCard}
              contentContainerStyle={[
                styles.listContent,
                { paddingBottom: listBottomPadding },
              ]}
              showsVerticalScrollIndicator={false}
            />
          )
        ) : isSystemLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
            <Text style={styles.stateText}>Đang tải đơn hàng...</Text>
          </View>
        ) : systemErrorMessage && systemOrders.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
            <Text style={styles.errorText}>{systemErrorMessage}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => void saleOrdersQuery.refetch()}>
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={systemOrders}
            keyExtractor={(item) => String(item.posInvoiceId)}
            renderItem={renderSystemOrderRow}
            ItemSeparatorComponent={() => <View style={styles.orderDivider} />}
            contentContainerStyle={[
              systemOrders.length === 0
                ? styles.emptyListContainer
                : styles.systemListCard,
              { paddingBottom: listBottomPadding },
            ]}
            showsVerticalScrollIndicator={false}
            onEndReached={() => {
              if (
                !isSystemLoading &&
                !isSystemRefreshing &&
                !isSystemLoadingMore &&
                saleOrdersQuery.hasNextPage
              ) {
                void saleOrdersQuery.fetchNextPage();
              }
            }}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={isSystemRefreshing}
                onRefresh={() => void saleOrdersQuery.refetch()}
                tintColor={BRAND_BLUE}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyCard}>
                <View style={styles.systemEmptyIcon}>
                  <Ionicons name="receipt-outline" size={34} color={BRAND_BLUE} />
                </View>
                <Text style={styles.emptyTitle}>Chưa có đơn hệ thống</Text>
                <Text style={styles.emptySubtitle}>
                  {debouncedSearch || hasActiveFilters
                    ? 'Không tìm thấy đơn hàng phù hợp bộ lọc.'
                    : 'Các đơn hàng bạn bán sẽ hiển thị tại đây.'}
                </Text>
              </View>
            }
            ListFooterComponent={
              isSystemLoadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator color={BRAND_BLUE} />
                </View>
              ) : undefined
            }
          />
        )}
      </View>

      {/* Floating Bottom CTA */}
      <View
        style={[styles.floatingCtaWrap, { bottom: floatingCtaBottom }]}
        pointerEvents="box-none">
        <Pressable
          style={({ pressed }) => [styles.ctaButton, pressed && styles.pressed]}
          onPress={() => router.push('/order-create')}>
          <Ionicons name="cart-outline" size={20} color="#FFFFFF" />
          <Text style={styles.ctaText}>Lên đơn</Text>
        </Pressable>
      </View>

      {/* Filter Modal for Đơn hệ thống */}
      {filterModalVisible && (
        <OrderFilterModal
          visible={filterModalVisible}
          initialFilters={orderFilters}
          onClose={() => setFilterModalVisible(false)}
          onApply={(next) => {
            setOrderFilters(next);
            setFilterModalVisible(false);
          }}
        />
      )}

      {/* Confirm Delete Draft Modal */}
      <Modal
        visible={draftToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDraftToDelete(null)}>
        <View style={styles.confirmBackdrop}>
          <Pressable
            style={styles.confirmOverlay}
            onPress={() => setDraftToDelete(null)}
          />
          <View style={styles.confirmCard}>
            <SadBoxIllustration />
            <Text style={styles.confirmTitle}>Xoá đơn tạm?</Text>
            <Text style={styles.confirmSubtitle}>
              Đơn chưa gửi lên hệ thống,{'\n'}xoá rồi thì không lấy lại được.
            </Text>

            <View style={styles.confirmActionsRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.confirmCancelBtn,
                  pressed && styles.pressed,
                ]}
                onPress={() => setDraftToDelete(null)}>
                <Text style={styles.confirmCancelText}>Huỷ</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.confirmDeleteBtn,
                  pressed && styles.pressed,
                ]}
                onPress={handleConfirmDeleteDraft}>
                <Text style={styles.confirmDeleteText}>Xoá</Text>
              </Pressable>
            </View>
          </View>
        </View>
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

const ctaShadow = Platform.select({
  ios: {
    shadowColor: BRAND_BLUE,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  android: {
    elevation: 5,
  },
  web: {
    boxShadow: '0px 6px 16px rgba(0, 104, 183, 0.25)',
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
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 14,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: '#E5E9F0',
    borderRadius: 999,
    padding: 4,
    marginBottom: 12,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 9,
    borderRadius: 999,
  },
  segmentItemActive: {
    backgroundColor: '#FFFFFF',
    ...cardShadow,
  },
  segmentLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
  segmentLabelActive: {
    color: TEXT_DARK,
    fontWeight: '700',
  },
  countPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countPillActive: {
    backgroundColor: BRAND_BLUE,
  },
  countPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: TEXT_MUTED,
  },
  countPillTextActive: {
    color: '#FFFFFF',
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
  emptyListContainer: {
    flexGrow: 1,
  },
  systemListCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    ...cardShadow,
  },
  orderRow: {
    paddingVertical: 14,
    gap: 6,
  },
  orderDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
  },
  orderTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  orderCustomerName: {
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
  orderCode: {
    fontSize: 13,
    color: TEXT_MUTED,
    fontWeight: '500',
  },
  orderMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  orderTimeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  orderTimeText: {
    fontSize: 13,
    color: '#4B5563',
  },
  orderSourceWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  orderSourceText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  orderBottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  orderTotalLabel: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  orderTotalValue: {
    fontSize: 16,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  footerLoader: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 40,
    paddingHorizontal: 24,
    alignItems: 'center',
    ...cardShadow,
  },
  cartIllustrationWrap: {
    width: 96,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  cartCircleBg: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#EDF4FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartHandle: {
    position: 'absolute',
    top: 17,
    left: 14,
    width: 11,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#1E293B',
    transform: [{ rotate: '25deg' }],
  },
  cartBasket: {
    width: 38,
    height: 25,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#1E293B',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
    marginTop: 2,
  },
  cartEyesRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 3,
  },
  cartEye: {
    width: 5,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#334155',
  },
  cartMouth: {
    width: 6,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#F472B6',
  },
  cartWheelsRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 4,
    marginLeft: 4,
  },
  cartWheel: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: BRAND_BLUE,
  },
  sleepZ1: {
    position: 'absolute',
    top: 10,
    right: 12,
    fontSize: 13,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  sleepZ2: {
    position: 'absolute',
    top: 0,
    right: 2,
    fontSize: 17,
    fontWeight: '800',
    color: BRAND_BLUE,
  },
  systemEmptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#EDF4FB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: TEXT_MUTED,
    textAlign: 'center',
  },
  listContent: {
    gap: 10,
  },
  swipeContainer: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    ...cardShadow,
  },
  draftCard: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    gap: 8,
  },
  draftHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  draftCustomerWrap: {
    flex: 1,
    gap: 2,
  },
  draftCustomerName: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  draftCustomerCode: {
    fontSize: 12,
    color: TEXT_MUTED,
  },
  draftMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  draftMetaText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  draftTimeText: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  draftFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E7EB',
    paddingTop: 8,
  },
  draftTotalLabel: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  draftTotalValue: {
    fontSize: 15,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  draftBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  draftBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  swipeDeleteAction: {
    backgroundColor: '#C83220',
    justifyContent: 'center',
    alignItems: 'center',
    width: 76,
  },
  confirmBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  confirmOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  confirmCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    ...cardShadow,
  },
  sadBoxWrap: {
    width: 96,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    position: 'relative',
  },
  sadBoxCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sadBoxFlapLeft: {
    position: 'absolute',
    top: 14,
    left: 14,
    width: 22,
    height: 10,
    backgroundColor: '#F3C68F',
    borderRadius: 2,
    transform: [{ rotate: '-18deg' }],
  },
  sadBoxFlapRight: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 22,
    height: 10,
    backgroundColor: '#F3C68F',
    borderRadius: 2,
    transform: [{ rotate: '18deg' }],
  },
  sadBoxBody: {
    width: 48,
    height: 38,
    backgroundColor: '#E6B17A',
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#B47B44',
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sadBoxTape: {
    position: 'absolute',
    top: 0,
    width: 10,
    height: 8,
    backgroundColor: '#F7D9B4',
  },
  sadBoxEyesRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 4,
  },
  sadBoxEye: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#3F2A18',
  },
  sadBoxMouth: {
    width: 14,
    height: 6,
    borderTopWidth: 2,
    borderColor: '#3F2A18',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  sadBoxAlertBadge: {
    position: 'absolute',
    top: 4,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sadBoxAlertText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  confirmTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 8,
    textAlign: 'center',
  },
  confirmSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: TEXT_MUTED,
    textAlign: 'center',
    marginBottom: 22,
  },
  confirmActionsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  confirmCancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  confirmDeleteBtn: {
    flex: 1,
    height: 46,
    borderRadius: 999,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDeleteText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#DC2626',
  },
  floatingCtaWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
  ctaButton: {
    height: 52,
    borderRadius: 999,
    backgroundColor: BRAND_BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...ctaShadow,
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.85,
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
    maxHeight: '80%',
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
    marginBottom: 12,
  },
  modalHeaderSpacer: {
    width: 32,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  resetText: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterScrollContent: {
    paddingBottom: 18,
  },
  filterSectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 10,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  filterChipActive: {
    borderColor: BRAND_BLUE,
    backgroundColor: '#E5F1FB',
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
  filterChipTextActive: {
    color: BRAND_BLUE,
  },
  applyFilterBtn: {
    height: 48,
    borderRadius: 999,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  applyFilterText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalSearchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    height: 42,
    paddingHorizontal: 12,
    gap: 8,
    marginBottom: 12,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 14,
    color: TEXT_DARK,
  },
  modalListContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  modalDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
  },
  customerPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  customerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  customerAvatarImg: {
    width: '100%',
    height: '100%',
  },
  customerAvatarText: {
    fontSize: 15,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  customerPickBody: {
    flex: 1,
    gap: 2,
  },
  customerPickName: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  customerPickMeta: {
    fontSize: 12,
    color: TEXT_MUTED,
  },
  modalStateBox: {
    paddingVertical: 36,
    alignItems: 'center',
    gap: 8,
  },
  modalStateText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  modalFooterLoader: {
    paddingVertical: 12,
    alignItems: 'center',
  },
});
