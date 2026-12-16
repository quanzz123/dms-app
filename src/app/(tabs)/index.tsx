import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import { fetchNotificationUnreadCount } from '@/services/notifications';
import { fetchOverview } from '@/services/overview';
import { fetchProducts } from '@/services/products';
import { fetchTasks } from '@/services/tasks';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const LIGHT_BLUE_BG = '#E5F1FB';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

function SleepingCalendarIllustration() {
  return (
    <View style={styles.calendarIllustration}>
      <View style={styles.calendarBody}>
        <View style={styles.calendarTopBar}>
          <View style={styles.calendarRingLeft} />
          <View style={styles.calendarRingRight} />
        </View>
        <View style={styles.calendarFace}>
          <View style={styles.calendarEyesRow}>
            <View style={styles.calendarEye} />
            <View style={styles.calendarEye} />
          </View>
          <View style={styles.calendarMouth} />
        </View>
      </View>
      <Text style={styles.sleepZ1}>z</Text>
      <Text style={styles.sleepZ2}>z</Text>
    </View>
  );
}

export default function OverviewScreen() {
  const { session, user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [refreshing, setRefreshing] = useState(false);

  const [locationEnabled, setLocationEnabled] = useState(false);
  const [locationToast, setLocationToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showLocationToast = useCallback((message: string) => {
    setLocationToast(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setLocationToast(null);
    }, 2500);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      Location.getForegroundPermissionsAsync(),
      Location.hasServicesEnabledAsync(),
    ])
      .then(([perm, servicesEnabled]) => {
        if (!active) return;
        setLocationEnabled(perm.granted && servicesEnabled);
      })
      .catch(() => {});

    return () => {
      active = false;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleToggleLocation = async () => {
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        setLocationEnabled(false);
        Alert.alert(
          'Định vị đang tắt',
          'Vui lòng bật dịch vụ định vị (GPS) trên thiết bị để sử dụng tính năng này.',
          [
            { text: 'Đóng', style: 'cancel' },
            { text: 'Mở cài đặt', onPress: () => Linking.openSettings() },
          ],
        );
        return;
      }

      const currentPerm = await Location.getForegroundPermissionsAsync();
      if (currentPerm.granted) {
        setLocationEnabled(true);
        showLocationToast('Định vị đang bật');
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }).catch(() => {});
        return;
      }

      const requested = await Location.requestForegroundPermissionsAsync();
      if (requested.granted) {
        setLocationEnabled(true);
        showLocationToast('Định vị đang bật');
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }).catch(() => {});
        return;
      }

      setLocationEnabled(false);
      Alert.alert(
        'Chưa cấp quyền định vị',
        'Ứng dụng cần quyền truy cập vị trí để check-in tuyến đi.',
        [
          { text: 'Đóng', style: 'cancel' },
          { text: 'Mở cài đặt', onPress: () => Linking.openSettings() },
        ],
      );
    } catch {
      Alert.alert('Lỗi định vị', 'Không thể kiểm tra trạng thái định vị.');
    }
  };

  const overviewQuery = useQuery({
    queryKey: [...queryKeys.overview.all, 'default'],
    queryFn: () => fetchOverview(accessToken!),
    enabled: Boolean(accessToken),
  });

  const productsQuery = useQuery({
    queryKey: queryKeys.products.list({}),
    queryFn: () => fetchProducts(accessToken!, { limit: 10, offset: 0 }),
    enabled: Boolean(accessToken),
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks.list({ status: 'todo,overdue' }),
    queryFn: () => fetchTasks(accessToken!, { status: ['todo', 'overdue'], limit: 1, offset: 0 }),
    enabled: Boolean(accessToken),
  });

  const unreadNotificationsQuery = useQuery({
    queryKey: queryKeys.notifications.unreadCount,
    queryFn: () => fetchNotificationUnreadCount(accessToken!),
    enabled: Boolean(accessToken),
  });

  useRefreshOnFocus(unreadNotificationsQuery.refetch);

  const overview = overviewQuery.data ?? null;
  const overviewError =
    overviewQuery.error instanceof Error
      ? overviewQuery.error.message
      : overviewQuery.isError
        ? 'Không thể tải dữ liệu tổng quan.'
        : null;
  const products = productsQuery.data?.items ?? [];
  const productsLoading = productsQuery.isPending && Boolean(accessToken);
  const productsError =
    productsQuery.error instanceof Error
      ? productsQuery.error.message
      : productsQuery.isError
        ? 'Không thể tải danh sách sản phẩm.'
        : null;
  const pendingTaskCount = tasksQuery.data?.meta.total ?? 0;
  const unreadNotificationCount = unreadNotificationsQuery.data?.total ?? 0;

  const loadOverviewData = useCallback(async () => {
    if (!accessToken) {
      setRefreshing(false);
      return;
    }
    try {
      await Promise.all([
        overviewQuery.refetch(),
        productsQuery.refetch(),
        tasksQuery.refetch(),
        unreadNotificationsQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [accessToken, overviewQuery, productsQuery, tasksQuery, unreadNotificationsQuery]);

  const handleRefresh = () => {
    setRefreshing(true);
    void loadOverviewData();
  };

  const monthFromOverview = overview?.monthly.month
    ? Number(overview.monthly.month.split('-')[1])
    : null;
  const currentMonth =
    monthFromOverview && Number.isFinite(monthFromOverview)
      ? monthFromOverview
      : new Date().getMonth() + 1;
  const activeRole = user?.role ?? session?.role;
  const displayName = user?.fullName?.trim() || 'Nhân viên';
  const roleLabel =
    activeRole === 'driver' ? 'Nhân viên giao hàng' : 'Nhân viên kinh doanh';

  const hasActiveRoute = Boolean(
    overview?.routeDay && overview.stops && overview.stops.total > 0,
  );
  const kpiTarget = overview?.monthly.kpi.target ?? null;
  const kpiPercent = overview?.monthly.kpi.achievedPercent ?? null;
  const clampedPercent = Math.min(100, Math.max(0, kpiPercent ?? 0));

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
          <View style={styles.userInfoRow}>
            <View style={styles.avatarCircle}>
              <Ionicons name="person" size={24} color={BRAND_BLUE} />
            </View>
            <View>
              <Text style={styles.userName}>{displayName}</Text>
              <Text style={styles.userRole}>{roleLabel}</Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              onPress={handleToggleLocation}
              accessibilityRole="button"
              accessibilityLabel="Định vị">
              <Ionicons
                name="navigate"
                size={18}
                color={locationEnabled ? '#10B981' : '#9CA3AF'}
              />
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              onPress={() => router.push('/notifications')}>
              <Ionicons name="notifications-outline" size={20} color={TEXT_DARK} />
              {unreadNotificationCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 12) + 92 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={BRAND_BLUE}
          />
        }
        showsVerticalScrollIndicator={false}>
        {overviewError && (
          <View style={styles.overviewErrorBanner}>
            <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
            <Text style={styles.overviewErrorText}>{overviewError}</Text>
            <Pressable onPress={loadOverviewData} hitSlop={8}>
              <Text style={styles.overviewRetryText}>Thử lại</Text>
            </Pressable>
          </View>
        )}

        {/* Hero Schedule Card */}
        {hasActiveRoute && overview?.stops ? (
          <View style={styles.card}>
            <View style={styles.routeActiveHeader}>
              <View>
                <Text style={styles.routeActiveTitle}>Tuyến đi hôm nay</Text>
                <Text style={styles.routeActiveSubtitle}>
                  Đã ghé {overview.stops.visited}/{overview.stops.total} điểm
                  {overview.stops.gpsException > 0
                    ? ` · ${overview.stops.gpsException} ngoại lệ GPS`
                    : ''}
                </Text>
              </View>
              <Text style={styles.kpiPercentText}>
                {Math.round(overview.stops.progress.percent)}%
              </Text>
            </View>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(100, Math.max(0, overview.stops.progress.percent))}%`,
                  },
                ]}
              />
            </View>

            <Pressable
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              onPress={() => router.navigate('/routes')}>
              <Ionicons name="map-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Tiếp tục tuyến đi</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.heroCard}>
            <SleepingCalendarIllustration />
            <Text style={styles.heroTitle}>Hôm nay không có lịch</Text>
            <Text style={styles.heroSubtitle}>
              Bạn vẫn có thể lên đơn hoặc chọn một tuyến để đi.
            </Text>

            <Pressable
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              onPress={() => router.navigate('/routes')}>
              <Ionicons name="map-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Chọn tuyến để đi</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              onPress={() => router.navigate('/orders')}>
              <Ionicons name="cart-outline" size={18} color={BRAND_BLUE} />
              <Text style={styles.secondaryButtonText}>Lên đơn</Text>
            </Pressable>
          </View>
        )}

        {/* Hôm nay */}
        <Text style={styles.sectionTitle}>Hôm nay</Text>
        <View style={styles.todayCard}>
          <View style={styles.todayColumn}>
            <View style={styles.todayLabelRow}>
              <View style={[styles.smallSquareIcon, { backgroundColor: '#F59E0B' }]}>
                <Ionicons name="receipt" size={14} color="#FFFFFF" />
              </View>
              <Text style={styles.todayLabel}>Đơn hàng</Text>
            </View>
            <Text style={styles.todayValue}>{overview?.todayOrders.count ?? 0}</Text>
          </View>

          <View style={styles.verticalDivider} />

          <View style={styles.todayColumn}>
            <View style={styles.todayLabelRow}>
              <View style={[styles.smallSquareIcon, { backgroundColor: '#10B981' }]}>
                <Ionicons name="stats-chart" size={14} color="#FFFFFF" />
              </View>
              <Text style={styles.todayLabel}>Doanh số</Text>
            </View>
            <Text style={styles.todayValue}>
              {formatVnd(overview?.todayOrders.totalValue ?? 0)}
            </Text>
          </View>
        </View>

        {/* KPI tháng */}
        <Text style={styles.sectionTitle}>KPI tháng {currentMonth}</Text>
        <Pressable
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          onPress={() => router.push('/kpi')}>
          <View style={styles.kpiHeaderRow}>
            <Text style={styles.kpiTitle}>Doanh thu thuần</Text>
            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </View>
          <Text style={styles.kpiValue}>
            {formatVnd(overview?.monthly.revenue ?? 0)}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${clampedPercent}%` }]} />
          </View>
          <View style={styles.kpiFooterRow}>
            <Text style={styles.kpiTargetText}>
              {kpiTarget !== null
                ? `Mục tiêu ${formatVnd(kpiTarget)}`
                : 'Chưa đặt mục tiêu'}
            </Text>
            <Text style={styles.kpiPercentText}>
              {kpiPercent !== null ? `${kpiPercent}%` : '—'}
            </Text>
          </View>
        </Pressable>

        {/* Cần xử lý */}
        <Text style={styles.sectionTitle}>Cần xử lý</Text>
        <Pressable
          style={({ pressed }) => [styles.taskCard, pressed && styles.pressed]}
          onPress={() => router.push('/tasks')}>
          <View style={styles.taskLeft}>
            <View style={styles.taskIconBox}>
              <Ionicons name="clipboard" size={18} color="#FFFFFF" />
            </View>
            <Text style={styles.taskTitle}>Nhiệm vụ</Text>
          </View>

          <View style={styles.taskRight}>
            {pendingTaskCount > 0 && (
              <View style={styles.taskBadge}>
                <Text style={styles.taskBadgeText}>{pendingTaskCount}</Text>
              </View>
            )}
            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </View>
        </Pressable>

        {/* Sản phẩm */}
        <View style={styles.productsCard}>
          <View style={styles.productsHeader}>
            <Text style={styles.productsTitle}>Sản phẩm</Text>
            <Pressable
              style={styles.seeAllButton}
              onPress={() => router.push('/products')}>
              <Text style={styles.seeAllText}>Xem tất cả</Text>
              <Ionicons name="chevron-forward" size={15} color={BRAND_BLUE} />
            </Pressable>
          </View>

          {productsLoading ? (
            <View style={styles.productsStateBox}>
              <ActivityIndicator color={BRAND_BLUE} />
            </View>
          ) : productsError ? (
            <View style={styles.productsStateBox}>
              <Text style={styles.productsErrorText}>{productsError}</Text>
              <Pressable style={styles.retryPill} onPress={loadOverviewData}>
                <Text style={styles.retryPillText}>Thử lại</Text>
              </Pressable>
            </View>
          ) : products.length === 0 ? (
            <View style={styles.productsStateBox}>
              <Text style={styles.productsEmptyText}>Chưa có sản phẩm nào.</Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.productsList}>
              {products.map((product) => {
                const outOfStock = product.quantity <= 0;
                const orderedQty = product.qtyInOrder ?? 0;
                const displayPrice = product.discountedPrice ?? product.price;

                return (
                  <Pressable
                    key={product.posProductId}
                    style={({ pressed }) => [styles.productItem, pressed && styles.pressed]}
                    onPress={() => router.push('/products')}>
                    <View style={styles.productImagePlaceholder}>
                      {product.imageUrl ? (
                        <Image
                          source={{ uri: product.imageUrl }}
                          style={styles.productImage}
                          contentFit="cover"
                        />
                      ) : (
                        <Ionicons name="cube" size={28} color="#94A3B8" />
                      )}
                    </View>

                    <Text style={styles.productName} numberOfLines={1}>
                      {product.name}
                    </Text>
                    <Text style={styles.productSku} numberOfLines={1}>
                      {product.sku}
                    </Text>

                    <View style={styles.productBadgesRow}>
                      <View
                        style={[
                          styles.stockBadge,
                          outOfStock ? styles.stockBadgeEmpty : styles.stockBadgeAvailable,
                        ]}>
                        <Text
                          style={[
                            styles.stockBadgeText,
                            outOfStock ? styles.stockTextEmpty : styles.stockTextAvailable,
                          ]}>
                          Tồn {product.quantity}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.orderedBadge,
                          orderedQty > 0 && styles.orderedBadgeActive,
                        ]}>
                        <Text
                          style={[
                            styles.orderedBadgeText,
                            orderedQty > 0 && styles.orderedTextActive,
                          ]}>
                          KH đặt {orderedQty}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.productPrice}>{formatVnd(displayPrice)}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>
      </ScrollView>

      {locationToast && (
        <View
          style={[styles.toastWrapper, { top: Math.max(insets.top, 12) }]}
          pointerEvents="none">
          <View style={styles.toastPill}>
            <Ionicons name="information-circle" size={24} color={BRAND_BLUE} />
            <Text style={styles.toastText}>{locationToast}</Text>
          </View>
        </View>
      )}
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
    paddingTop: 2,
  },
  userInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  userName: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  userRole: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  notificationBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 20,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  notificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    marginBottom: 18,
    ...cardShadow,
  },
  overviewErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 8,
  },
  overviewErrorText: {
    flex: 1,
    color: '#DC2626',
    fontSize: 13,
  },
  overviewRetryText: {
    color: BRAND_BLUE,
    fontSize: 13,
    fontWeight: '600',
  },
  routeActiveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  routeActiveTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  routeActiveSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  calendarIllustration: {
    width: 72,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 36,
  },
  calendarBody: {
    width: 46,
    height: 44,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#1E293B',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  calendarTopBar: {
    height: 12,
    backgroundColor: BRAND_BLUE,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
  },
  calendarRingLeft: {
    width: 4,
    height: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
    marginTop: -2,
  },
  calendarRingRight: {
    width: 4,
    height: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
    marginTop: -2,
  },
  calendarFace: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  calendarEyesRow: {
    flexDirection: 'row',
    gap: 10,
  },
  calendarEye: {
    width: 6,
    height: 2,
    backgroundColor: '#1E293B',
    borderRadius: 1,
  },
  calendarMouth: {
    width: 6,
    height: 2,
    backgroundColor: '#94A3B8',
    borderRadius: 1,
  },
  sleepZ1: {
    position: 'absolute',
    top: 6,
    right: 6,
    fontSize: 11,
    fontWeight: '800',
    color: BRAND_BLUE,
  },
  sleepZ2: {
    position: 'absolute',
    top: -1,
    right: 0,
    fontSize: 13,
    fontWeight: '800',
    color: BRAND_BLUE,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 6,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 14,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
    paddingHorizontal: 8,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: BRAND_BLUE,
    width: '100%',
    height: 48,
    borderRadius: 24,
    marginBottom: 10,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: LIGHT_BLUE_BG,
    width: '100%',
    height: 48,
    borderRadius: 24,
  },
  secondaryButtonText: {
    color: BRAND_BLUE,
    fontSize: 15,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  todayCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 18,
    ...cardShadow,
  },
  todayColumn: {
    flex: 1,
    gap: 10,
  },
  verticalDivider: {
    width: 1,
    backgroundColor: '#F3F4F6',
    marginHorizontal: 14,
  },
  todayLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallSquareIcon: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayLabel: {
    fontSize: 14,
    color: TEXT_MUTED,
    fontWeight: '500',
  },
  todayValue: {
    fontSize: 28,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
    ...cardShadow,
  },
  kpiHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  kpiTitle: {
    fontSize: 15,
    color: '#4B5563',
    fontWeight: '500',
  },
  kpiValue: {
    fontSize: 28,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 14,
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: {
    height: '100%',
    backgroundColor: BRAND_BLUE,
    borderRadius: 3,
  },
  kpiFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiTargetText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  kpiPercentText: {
    fontSize: 13,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 18,
    ...cardShadow,
  },
  taskLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  taskIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  taskRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  taskBadge: {
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskBadgeText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '700',
  },
  productsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 16,
    marginBottom: 16,
    ...cardShadow,
  },
  productsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  productsTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  seeAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  productsList: {
    paddingHorizontal: 16,
    gap: 12,
  },
  productItem: {
    width: 158,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    padding: 10,
  },
  productImagePlaceholder: {
    height: 108,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    overflow: 'hidden',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  productsStateBox: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 10,
  },
  productsErrorText: {
    color: '#DC2626',
    fontSize: 13,
    textAlign: 'center',
  },
  productsEmptyText: {
    color: TEXT_MUTED,
    fontSize: 13,
  },
  retryPill: {
    backgroundColor: LIGHT_BLUE_BG,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
  },
  retryPillText: {
    color: BRAND_BLUE,
    fontSize: 13,
    fontWeight: '600',
  },
  orderedBadgeActive: {
    backgroundColor: '#FEF3C7',
  },
  orderedTextActive: {
    color: '#B45309',
  },
  productName: {
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 2,
  },
  productSku: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginBottom: 8,
  },
  productBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  stockBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  stockBadgeEmpty: {
    backgroundColor: '#FEE2E2',
  },
  stockBadgeAvailable: {
    backgroundColor: '#D1FAE5',
  },
  stockBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  stockTextEmpty: {
    color: '#DC2626',
  },
  stockTextAvailable: {
    color: '#059669',
  },
  orderedBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  orderedBadgeText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#4B5563',
  },
  productPrice: {
    fontSize: 16,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  pressed: {
    opacity: 0.85,
  },
  toastWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 50,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 14,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: '0px 6px 18px rgba(15, 23, 42, 0.14)',
      },
    }),
  },
  toastText: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
});
