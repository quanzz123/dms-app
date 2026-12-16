import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import { startRouteDay } from '@/services/route-days';
import { fetchRoutes } from '@/services/routes';
import { RouteItem, RouteScheduleType } from '@/types';

const BRAND_BLUE = '#0068B7';
const LIGHT_BLUE_BG = '#E5F1FB';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const PAGE_SIZE = 20;

type ScheduleFilter = 'all' | RouteScheduleType;

const WEEKDAY_LABELS: Record<number, string> = {
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
  7: 'CN',
  0: 'CN',
};

function formatScheduleText(item: RouteItem): string {
  if (item.scheduleType === 'custom') {
    return 'Khi cần';
  }

  const recurrenceLabel =
    item.recurrence === 'biweekly'
      ? '2 tuần/lần'
      : item.recurrence === 'monthly'
        ? 'Hàng tháng'
        : 'Hàng tuần';

  if (item.recurrence === 'monthly' && item.monthDays && item.monthDays.length > 0) {
    return `${recurrenceLabel} · Ngày ${item.monthDays.join(', ')}`;
  }

  if (item.weekdays && item.weekdays.length > 0) {
    const days = item.weekdays
      .map((d) => WEEKDAY_LABELS[d] ?? `T${d + 1}`)
      .join(', ');
    return `${recurrenceLabel} · ${days}`;
  }

  return recurrenceLabel;
}

export default function RoutesListScreen() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filter, setFilter] = useState<ScheduleFilter>('all');
  const [routeToStart, setRouteToStart] = useState<RouteItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const routesQuery = useInfiniteQuery({
    queryKey: [
      ...queryKeys.routes.list,
      { search: debouncedSearch || undefined, filter },
    ],
    queryFn: ({ pageParam }) =>
      fetchRoutes(accessToken!, {
        search: debouncedSearch || undefined,
        scheduleType: filter === 'all' ? undefined : filter,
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
    queryKey: [...queryKeys.routes.list, 'counts', { search: debouncedSearch || undefined }],
    queryFn: async () => {
      const [allRes, recurringRes, customRes] = await Promise.all([
        fetchRoutes(accessToken!, {
          search: debouncedSearch || undefined,
          limit: 1,
          offset: 0,
        }),
        fetchRoutes(accessToken!, {
          search: debouncedSearch || undefined,
          scheduleType: 'recurring',
          limit: 1,
          offset: 0,
        }),
        fetchRoutes(accessToken!, {
          search: debouncedSearch || undefined,
          scheduleType: 'custom',
          limit: 1,
          offset: 0,
        }),
      ]);
      return {
        all: allRes.meta.total,
        recurring: recurringRes.meta.total,
        custom: customRes.meta.total,
      };
    },
    enabled: Boolean(accessToken),
  });

  useRefreshOnFocus(routesQuery.refetch);
  useRefreshOnFocus(countsQuery.refetch);

  const items = useMemo(
    () => routesQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [routesQuery.data],
  );
  const counts = countsQuery.data ?? {
    all: 0,
    recurring: 0,
    custom: 0,
  };
  const isLoading = routesQuery.isPending && Boolean(accessToken);
  const isRefreshing = routesQuery.isRefetching && !routesQuery.isFetchingNextPage;
  const isLoadingMore = routesQuery.isFetchingNextPage;
  const errorMessage =
    routesQuery.error instanceof Error
      ? routesQuery.error.message
      : routesQuery.isError
        ? 'Không thể tải danh sách tuyến đi.'
        : null;

  const handleLoadMore = () => {
    if (isLoading || isRefreshing || isLoadingMore || !routesQuery.hasNextPage) {
      return;
    }
    void routesQuery.fetchNextPage();
  };

  const startRouteMutation = useMutation({
    mutationFn: (routeId: number) =>
      startRouteDay(accessToken!, {
        routeId,
        mode: 'start',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      setRouteToStart(null);
      router.navigate({
        pathname: '/routes',
        params: { startedToast: '1' },
      });
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      setRouteToStart(null);
      Alert.alert(
        'Không thể bắt đầu tuyến',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isStartingRoute = startRouteMutation.isPending;

  const handleConfirmStartRoute = () => {
    if (!accessToken || !routeToStart || isStartingRoute) {
      return;
    }
    startRouteMutation.mutate(routeToStart.id);
  };

  const handleSelectFilter = (nextFilter: ScheduleFilter) => {
    if (nextFilter === filter) return;
    setFilter(nextFilter);
  };

  const renderRoute = ({ item }: { item: RouteItem }) => {
    return (
      <View style={styles.routeRow}>
        <Pressable
          style={styles.routeInfo}
          onPress={() =>
            router.push({
              pathname: '/route-detail',
              params: { id: String(item.id) },
            })
          }>
          <Text style={styles.routeName} numberOfLines={1}>
            {item.name}
          </Text>

          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={15} color={TEXT_MUTED} />
            <Text style={styles.metaText}>{item.customerCount} điểm</Text>
          </View>

          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={14} color={TEXT_MUTED} />
            <Text style={styles.metaText} numberOfLines={1}>
              {formatScheduleText(item)}
            </Text>
          </View>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.goRouteBtn, pressed && styles.pressed]}
          onPress={() => setRouteToStart(item)}>
          <Ionicons name="git-branch-outline" size={15} color={BRAND_BLUE} />
          <Text style={styles.goRouteText}>Đi tuyến</Text>
        </Pressable>
      </View>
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

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Các tuyến đi</Text>
            <Text style={styles.headerSubtitle}>Tuyến đã lưu của bạn</Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchPill}>
          <Ionicons name="search-outline" size={19} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm tên tuyến"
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

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}>
          {(
            [
              { key: 'all', label: `Tất cả (${counts.all})` },
              { key: 'recurring', label: `Định kỳ (${counts.recurring})` },
              { key: 'custom', label: `Tuỳ chọn (${counts.custom})` },
            ] as const
          ).map((chip) => {
            const active = filter === chip.key;
            return (
              <Pressable
                key={chip.key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => handleSelectFilter(chip.key)}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </SafeAreaView>

      <View style={styles.listContainer}>
        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
            <Text style={styles.stateText}>Đang tải danh sách tuyến...</Text>
          </View>
        ) : errorMessage && items.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => void routesQuery.refetch()}>
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.listCard}>
            <FlatList
              data={items}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderRoute}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              contentContainerStyle={styles.flatListContent}
              showsVerticalScrollIndicator={false}
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.4}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={() => {
                    void routesQuery.refetch();
                    void countsQuery.refetch();
                  }}
                  tintColor={BRAND_BLUE}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Ionicons name="map-outline" size={40} color="#9CA3AF" />
                  <Text style={styles.stateText}>Chưa có tuyến đi nào.</Text>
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
          </View>
        )}
      </View>

      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <Pressable
          style={({ pressed }) => [styles.createButton, pressed && styles.pressed]}
          onPress={() => router.push('/route-create')}>
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.createButtonText}>Tạo tuyến mới</Text>
        </Pressable>
      </SafeAreaView>

      <Modal
        visible={routeToStart !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isStartingRoute) setRouteToStart(null);
        }}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            if (!isStartingRoute) setRouteToStart(null);
          }}>
          <Pressable style={styles.confirmDialog} onPress={() => {}}>
            <View style={styles.dialogIconCircle}>
              <Ionicons name="cube" size={40} color="#D97706" />
              <View style={styles.infoBadge}>
                <Text style={styles.infoBadgeText}>i</Text>
              </View>
            </View>

            <Text style={styles.dialogTitle}>
              Bắt đầu đi tuyến {routeToStart?.name}?
            </Text>
            <Text style={styles.dialogSubtitle}>
              Tuyến sẽ được bắt đầu cho hôm nay.
            </Text>

            <View style={styles.dialogActions}>
              <Pressable
                style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                disabled={isStartingRoute}
                onPress={() => setRouteToStart(null)}>
                <Text style={styles.cancelBtnText}>Huỷ</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.startBtn,
                  pressed && !isStartingRoute && styles.pressed,
                ]}
                disabled={isStartingRoute}
                onPress={handleConfirmStartRoute}>
                {isStartingRoute ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.startBtnText}>Bắt đầu</Text>
                )}
              </Pressable>
            </View>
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
    paddingBottom: 10,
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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  headerCenter: {
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  headerSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 1,
  },
  headerSpacer: {
    width: 40,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    height: 46,
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 12,
    ...cardShadow,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: TEXT_DARK,
    paddingVertical: 8,
  },
  chipsRow: {
    gap: 8,
    paddingBottom: 2,
  },
  chip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    ...cardShadow,
  },
  chipActive: {
    backgroundColor: BRAND_BLUE,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  listContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  listCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    ...cardShadow,
  },
  flatListContent: {
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  routeInfo: {
    flex: 1,
    gap: 4,
  },
  routeName: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  goRouteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIGHT_BLUE_BG,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
  },
  goRouteText: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  separator: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: SCREEN_BG,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
  },
  createButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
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
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  confirmDialog: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    ...cardShadow,
  },
  dialogIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#EBF5FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  infoBadge: {
    position: 'absolute',
    top: 2,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  infoBadgeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  dialogTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
    marginBottom: 8,
  },
  dialogSubtitle: {
    fontSize: 15,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 22,
  },
  dialogActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  startBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
