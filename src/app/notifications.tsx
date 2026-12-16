import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import {
  fetchNotifications,
  fetchNotificationUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/services/notifications';
import { NotificationCategory, NotificationItem } from '@/types';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const PAGE_SIZE = 20;

function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay && diffMins >= 0 && diffMins < 60) {
    return `${Math.max(1, diffMins)} phút`;
  }

  if (isSameDay) {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return 'Hôm qua';
  }

  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function getNotificationIcon(item: NotificationItem): {
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
} {
  if (item.category === 'internal') {
    return { icon: 'megaphone', bg: BRAND_BLUE };
  }
  if (item.refType === 'return_request' || item.type.includes('return')) {
    return { icon: 'refresh', bg: BRAND_BLUE };
  }
  if (item.refType === 'task' || item.type.includes('task')) {
    return { icon: 'clipboard', bg: '#F59E0B' };
  }
  return { icon: 'notifications', bg: BRAND_BLUE };
}

export default function NotificationsScreen() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [activeCategory, setActiveCategory] = useState<NotificationCategory>('system');

  const notificationsQuery = useInfiniteQuery({
    queryKey: queryKeys.notifications.list({ filter: activeCategory }),
    queryFn: ({ pageParam }) =>
      fetchNotifications(accessToken!, {
        category: activeCategory,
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

  const unreadCountsQuery = useQuery({
    queryKey: queryKeys.notifications.unreadCount,
    queryFn: () => fetchNotificationUnreadCount(accessToken!),
    enabled: Boolean(accessToken),
  });

  useRefreshOnFocus(notificationsQuery.refetch);
  useRefreshOnFocus(unreadCountsQuery.refetch);

  const items = useMemo(
    () => notificationsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [notificationsQuery.data],
  );
  const unreadCounts: Record<NotificationCategory, number> = {
    system: unreadCountsQuery.data?.system ?? 0,
    internal: unreadCountsQuery.data?.internal ?? 0,
  };
  const isLoading = notificationsQuery.isPending && Boolean(accessToken);
  const isRefreshing = notificationsQuery.isRefetching && !notificationsQuery.isFetchingNextPage;
  const isLoadingMore = notificationsQuery.isFetchingNextPage;
  const errorMessage =
    notificationsQuery.error instanceof Error
      ? notificationsQuery.error.message
      : notificationsQuery.isError
        ? 'Không thể tải danh sách thông báo.'
        : null;

  const handleSelectCategory = (nextCategory: NotificationCategory) => {
    if (nextCategory === activeCategory) return;
    setActiveCategory(nextCategory);
  };

  const handleLoadMore = () => {
    if (isLoading || isRefreshing || isLoadingMore || !notificationsQuery.hasNextPage) {
      return;
    }
    void notificationsQuery.fetchNextPage();
  };

  const readAllMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(accessToken!, activeCategory),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Lỗi',
        error instanceof Error
          ? error.message
          : 'Không thể đánh dấu đã đọc tất cả.',
      );
    },
  });

  const isMarkingAll = readAllMutation.isPending;

  const handleReadAll = () => {
    if (!accessToken || isMarkingAll) {
      return;
    }
    readAllMutation.mutate();
  };

  const handleNotificationPress = (item: NotificationItem) => {
    if (!item.isRead && accessToken) {
      markNotificationRead(accessToken, item.id)
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
        })
        .catch(() => {});
    }

    router.push({
      pathname: '/notification-detail',
      params: { id: String(item.id) },
    });
  };

  const renderItem = ({ item }: { item: NotificationItem }) => {
    const iconMeta = getNotificationIcon(item);

    return (
      <Pressable
        style={({ pressed }) => [styles.itemRow, pressed && styles.rowPressed]}
        onPress={() => handleNotificationPress(item)}>
        <View style={[styles.iconBox, { backgroundColor: iconMeta.bg }]}>
          <Ionicons name={iconMeta.icon} size={18} color="#FFFFFF" />
        </View>

        <View style={styles.itemBody}>
          <View style={styles.topLine}>
            <Text style={styles.itemTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.itemTime}>
              {formatNotificationTime(item.createdAt)}
            </Text>
          </View>

          <View style={styles.bottomLine}>
            <Text style={styles.itemContent} numberOfLines={1}>
              {item.body}
            </Text>
            {!item.isRead && <View style={styles.unreadDot} />}
          </View>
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

          <Text style={styles.headerTitle}>Thông báo</Text>

          <Pressable
            style={styles.readAllBtn}
            onPress={handleReadAll}
            disabled={isMarkingAll}
            hitSlop={8}>
            <Text style={styles.readAllText}>
              {isMarkingAll ? 'Đang xử lý...' : 'Đọc tất cả'}
            </Text>
          </Pressable>
        </View>

        {/* Segmented Control */}
        <View style={styles.segmentedTrack}>
          {(
            [
              { key: 'system', label: 'Vận hành', count: unreadCounts.system },
              { key: 'internal', label: 'Tin tức', count: unreadCounts.internal },
            ] as const
          ).map((tab) => {
            const active = activeCategory === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[styles.segmentedItem, active && styles.segmentedItemActive]}
                onPress={() => handleSelectCategory(tab.key)}>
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
      </SafeAreaView>

      <View style={styles.listContainer}>
        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
            <Text style={styles.stateText}>Đang tải thông báo...</Text>
          </View>
        ) : errorMessage && items.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => void notificationsQuery.refetch()}>
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.listCard}>
            <FlatList
              data={items}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderItem}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              contentContainerStyle={[
                styles.flatListContent,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
              showsVerticalScrollIndicator={false}
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.4}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={() => {
                    void notificationsQuery.refetch();
                    void unreadCountsQuery.refetch();
                  }}
                  tintColor={BRAND_BLUE}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Ionicons name="notifications-off-outline" size={40} color="#9CA3AF" />
                  <Text style={styles.stateText}>Chưa có thông báo nào.</Text>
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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  readAllBtn: {
    minWidth: 72,
    alignItems: 'flex-end',
  },
  readAllText: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#EAECEF',
    borderRadius: 22,
    padding: 3,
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
  listContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  listCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    ...cardShadow,
  },
  flatListContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    gap: 12,
  },
  rowPressed: {
    opacity: 0.75,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  itemBody: {
    flex: 1,
    gap: 4,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
    lineHeight: 21,
  },
  itemTime: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemContent: {
    flex: 1,
    fontSize: 14,
    color: TEXT_MUTED,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_BLUE,
  },
  separator: {
    height: 1,
    backgroundColor: '#F3F4F6',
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
});
