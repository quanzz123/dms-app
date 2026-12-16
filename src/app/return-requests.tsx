import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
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
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchReturnRequests,
} from '@/services/return-requests';
import {
  ReturnRequestItem,
  ReturnRequestStatus,
  ReturnRequestType,
} from '@/types';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const PAGE_SIZE = 20;

interface StatusMeta {
  key: ReturnRequestStatus;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  badgeBg: string;
  badgeText: string;
}

const STATUS_OPTIONS: StatusMeta[] = [
  {
    key: 'pending',
    label: 'Chờ xử lý',
    icon: 'time',
    iconBg: '#F59E0B',
    badgeBg: '#FEF3C7',
    badgeText: '#B45309',
  },
  {
    key: 'processed',
    label: 'Đã xử lý',
    icon: 'checkmark-circle',
    iconBg: '#10B981',
    badgeBg: '#D1FAE5',
    badgeText: '#059669',
  },
  {
    key: 'rejected',
    label: 'Từ chối',
    icon: 'close-circle',
    iconBg: '#EF4444',
    badgeBg: '#FEE2E2',
    badgeText: '#DC2626',
  },
];

const STATUS_MAP: Record<ReturnRequestStatus, StatusMeta> = {
  pending: STATUS_OPTIONS[0],
  processed: STATUS_OPTIONS[1],
  rejected: STATUS_OPTIONS[2],
};

function formatDateTime(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${hours}:${minutes} · ${day}/${month}/${year}`;
}

export default function ReturnRequestsScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [activeType, setActiveType] = useState<ReturnRequestType>('return');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<ReturnRequestStatus | null>(null);
  const [draftStatus, setDraftStatus] = useState<ReturnRequestStatus | null>(null);
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const requestsQuery = useInfiniteQuery({
    queryKey: [
      ...queryKeys.returnRequests.list({
        status: selectedStatus ?? undefined,
        search: debouncedSearch || undefined,
      }),
      { type: activeType },
    ],
    queryFn: ({ pageParam }) =>
      fetchReturnRequests(accessToken!, {
        type: activeType,
        status: selectedStatus ?? undefined,
        search: debouncedSearch || undefined,
        limit: PAGE_SIZE,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(accessToken),
  });

  const countsQuery = useQuery({
    queryKey: [...queryKeys.returnRequests.all, 'counts', { activeType }],
    queryFn: async () => {
      const [returnRes, warrantyRes, ...statusResults] = await Promise.all([
        fetchReturnRequests(accessToken!, { type: 'return', limit: 1, offset: 0 }),
        fetchReturnRequests(accessToken!, { type: 'warranty', limit: 1, offset: 0 }),
        ...STATUS_OPTIONS.map((opt) =>
          fetchReturnRequests(accessToken!, {
            type: activeType,
            status: opt.key,
            limit: 1,
            offset: 0,
          }),
        ),
      ]);

      return {
        typeCounts: {
          return: returnRes.meta.total,
          warranty: warrantyRes.meta.total,
        },
        statusCounts: {
          pending: statusResults[0].meta.total,
          processed: statusResults[1].meta.total,
          rejected: statusResults[2].meta.total,
        },
      };
    },
    enabled: Boolean(accessToken),
  });

  useRefreshOnFocus(requestsQuery.refetch);
  useRefreshOnFocus(countsQuery.refetch);

  const items = useMemo(
    () => requestsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [requestsQuery.data],
  );
  const typeCounts = countsQuery.data?.typeCounts ?? {
    return: 0,
    warranty: 0,
  };
  const statusCounts = countsQuery.data?.statusCounts ?? {
    pending: 0,
    processed: 0,
    rejected: 0,
  };
  const isLoading = requestsQuery.isPending && Boolean(accessToken);
  const isRefreshing = requestsQuery.isRefetching && !requestsQuery.isFetchingNextPage;
  const isLoadingMore = requestsQuery.isFetchingNextPage;
  const errorMessage =
    requestsQuery.error instanceof Error
      ? requestsQuery.error.message
      : requestsQuery.isError
        ? 'Không thể tải danh sách yêu cầu.'
        : null;

  const handleSelectType = (nextType: ReturnRequestType) => {
    if (nextType === activeType) return;
    setActiveType(nextType);
  };

  const handleLoadMore = () => {
    if (isLoading || isRefreshing || isLoadingMore || !requestsQuery.hasNextPage) {
      return;
    }
    void requestsQuery.fetchNextPage();
  };

  const openFilterModal = () => {
    setDraftStatus(selectedStatus);
    setFilterModalVisible(true);
    void countsQuery.refetch();
  };

  const applyFilter = () => {
    setSelectedStatus(draftStatus);
    setFilterModalVisible(false);
  };

  const resetFilter = () => {
    setDraftStatus(null);
    setSelectedStatus(null);
    setFilterModalVisible(false);
  };

  const draftPreviewCount = draftStatus
    ? statusCounts[draftStatus]
    : typeCounts[activeType];

  const renderItem = ({ item }: { item: ReturnRequestItem }) => {
    const meta = STATUS_MAP[item.status] ?? STATUS_OPTIONS[0];
    const primaryOrderCode = item.order?.code ?? item.orders?.[0]?.code ?? null;

    return (
      <Pressable
        style={({ pressed }) => [styles.requestCard, pressed && styles.rowPressed]}
        onPress={() =>
          router.push({
            pathname: '/return-request-edit',
            params: { data: JSON.stringify(item) },
          })
        }>
        <View style={[styles.statusIconBox, { backgroundColor: meta.iconBg }]}>
          <Ionicons name={meta.icon} size={19} color="#FFFFFF" />
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <Text style={styles.customerName} numberOfLines={1}>
              {item.customer?.name ?? 'Khách hàng'}
            </Text>
            <View style={[styles.statusBadge, { backgroundColor: meta.badgeBg }]}>
              <Text style={[styles.statusBadgeText, { color: meta.badgeText }]}>
                {meta.label}
              </Text>
            </View>
          </View>

          <Text style={styles.codeLine} numberOfLines={1}>
            {item.code}
            {primaryOrderCode ? ` · Đơn ${primaryOrderCode}` : ''}
          </Text>

          <Text style={styles.dateLine}>{formatDateTime(item.createdAt)}</Text>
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
          <Text style={styles.headerTitle} numberOfLines={1}>
            Yêu cầu trả hàng / bảo hành
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        {/* Segmented Control */}
        <View style={styles.segmentedTrack}>
          {(
            [
              { key: 'return', label: 'Trả hàng', count: typeCounts.return },
              { key: 'warranty', label: 'Bảo hành', count: typeCounts.warranty },
            ] as const
          ).map((tab) => {
            const active = activeType === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[styles.segmentedItem, active && styles.segmentedItemActive]}
                onPress={() => handleSelectType(tab.key)}>
                <Text
                  style={[
                    styles.segmentedLabel,
                    active && styles.segmentedLabelActive,
                  ]}>
                  {tab.label}
                </Text>
                {active ? (
                  <View style={styles.activeCountBadge}>
                    <Text style={styles.activeCountText}>{tab.count}</Text>
                  </View>
                ) : (
                  <Text style={styles.inactiveCountText}>{tab.count}</Text>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Search & Filter */}
        <View style={styles.searchFilterRow}>
          <View style={styles.searchPill}>
            <Ionicons name="search-outline" size={19} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm theo khách hàng hoặc mã..."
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
            style={({ pressed }) => [styles.filterButton, pressed && styles.pressed]}
            onPress={openFilterModal}
            accessibilityRole="button"
            accessibilityLabel="Lọc theo trạng thái">
            <Ionicons name="funnel-outline" size={19} color={TEXT_DARK} />
            {selectedStatus !== null && <View style={styles.filterDot} />}
          </Pressable>
        </View>
      </SafeAreaView>

      {isLoading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
          <Text style={styles.stateText}>Đang tải yêu cầu...</Text>
        </View>
      ) : errorMessage && items.length === 0 ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            style={styles.retryButton}
            onPress={() => void requestsQuery.refetch()}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 20) },
          ]}
          showsVerticalScrollIndicator={false}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                void requestsQuery.refetch();
                void countsQuery.refetch();
              }}
              tintColor={BRAND_BLUE}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerState}>
              <Ionicons name="document-text-outline" size={40} color="#9CA3AF" />
              <Text style={styles.stateText}>Không có yêu cầu nào.</Text>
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

      {/* Filter Bottom Sheet */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setFilterModalVisible(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.dragHandle} />

            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderSpacer} />
              <Text style={styles.modalTitle}>Lọc theo trạng thái</Text>
              <Pressable
                style={({ pressed }) => [styles.modalCloseButton, pressed && styles.pressed]}
                onPress={() => setFilterModalVisible(false)}
                hitSlop={8}>
                <Ionicons name="close" size={20} color={BRAND_BLUE} />
              </Pressable>
            </View>

            <Text style={styles.filterSectionLabel}>Trạng thái</Text>
            <View style={styles.filterCard}>
              {STATUS_OPTIONS.map((opt, idx) => {
                const checked = draftStatus === opt.key;
                return (
                  <React.Fragment key={opt.key}>
                    {idx > 0 && <View style={styles.divider} />}
                    <Pressable
                      style={styles.filterOptionRow}
                      onPress={() =>
                        setDraftStatus((prev) => (prev === opt.key ? null : opt.key))
                      }>
                      <View style={styles.filterOptionLeft}>
                        <View
                          style={[styles.filterIconBox, { backgroundColor: opt.iconBg }]}>
                          <Ionicons name={opt.icon} size={17} color="#FFFFFF" />
                        </View>
                        <View>
                          <Text style={styles.filterOptionLabel}>{opt.label}</Text>
                          <Text style={styles.filterOptionCount}>
                            {statusCounts[opt.key]} yêu cầu
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                        {checked && (
                          <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                        )}
                      </View>
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </View>

            <SafeAreaView edges={['bottom']} style={styles.modalActions}>
              <Pressable
                style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
                onPress={resetFilter}>
                <Text style={styles.resetButtonText}>Đặt lại</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.applyButton, pressed && styles.pressed]}
                onPress={applyFilter}>
                <Text style={styles.applyButtonText}>
                  Áp dụng ({draftPreviewCount})
                </Text>
              </Pressable>
            </SafeAreaView>
          </Pressable>
        </Pressable>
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
    gap: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 40,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#EAECEF',
    borderRadius: 22,
    padding: 3,
    marginBottom: 12,
  },
  segmentedItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 19,
    gap: 6,
  },
  segmentedItemActive: {
    backgroundColor: '#FFFFFF',
    ...cardShadow,
  },
  segmentedLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  segmentedLabelActive: {
    color: TEXT_DARK,
    fontWeight: '700',
  },
  activeCountBadge: {
    backgroundColor: BRAND_BLUE,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeCountText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  inactiveCountText: {
    fontSize: 13,
    color: TEXT_MUTED,
    fontWeight: '500',
  },
  searchFilterRow: {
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
  filterButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  filterDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_BLUE,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  requestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    gap: 12,
    ...cardShadow,
  },
  rowPressed: {
    opacity: 0.8,
  },
  statusIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  customerName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  codeLine: {
    fontSize: 14,
    color: '#4B5563',
  },
  dateLine: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  stateText: {
    fontSize: 14,
    color: TEXT_MUTED,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#DC2626',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: BRAND_BLUE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: SCREEN_BG,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    maxHeight: '85%',
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#9CA3AF',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalHeaderSpacer: {
    width: 36,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  filterSectionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  filterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 18,
    ...cardShadow,
  },
  filterOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  filterOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  filterIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterOptionLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  filterOptionCount: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    backgroundColor: BRAND_BLUE,
    borderColor: BRAND_BLUE,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  resetButton: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  applyButton: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  detailScroll: {
    flexGrow: 0,
    marginBottom: 12,
  },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    ...cardShadow,
  },
  detailLabel: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 15,
    color: TEXT_DARK,
    lineHeight: 22,
  },
  detailSpacing: {
    marginTop: 12,
  },
  photosRow: {
    gap: 10,
    paddingTop: 6,
  },
  photoThumb: {
    width: 88,
    height: 88,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  detailFooter: {
    flexDirection: 'row',
    gap: 12,
  },
});
