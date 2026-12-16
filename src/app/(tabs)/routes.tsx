import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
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

import { EndRouteModal } from '@/components/end-route-modal';
import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import { fetchTodayRouteDay } from '@/services/route-days';
import { fetchCurrentVisit } from '@/services/visits';
import { RouteDayStop, RouteDayStopStatus } from '@/types';

const BRAND_BLUE = '#0068B7';
const LIGHT_BLUE_BG = '#E5F1FB';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

const DAY_NAMES_VI = [
  'Chủ nhật',
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
];

function formatRouteDateVi(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const dayName = Number.isNaN(date.getTime()) ? '' : DAY_NAMES_VI[date.getDay()];
  return `${dayName ? `${dayName}, ` : ''}${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatHHMM(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatVisitDuration(
  checkInAt: string | null | undefined,
  checkOutAt: string | null | undefined,
): string | null {
  if (!checkInAt || !checkOutAt) return null;
  const start = formatHHMM(checkInAt);
  const end = formatHHMM(checkOutAt);
  const diffMin = Math.max(
    0,
    Math.round((new Date(checkOutAt).getTime() - new Date(checkInAt).getTime()) / 60000),
  );
  if (!start || !end) return null;
  return `${start} → ${end} · ${diffMin} phút`;
}

function getStopBadgeColors(status: RouteDayStopStatus): {
  bg: string;
  text: string;
  showCheck: boolean;
} {
  if (status === 'visited') {
    return { bg: '#10B981', text: '#FFFFFF', showCheck: true };
  }
  if (status === 'visiting') {
    return { bg: BRAND_BLUE, text: '#FFFFFF', showCheck: false };
  }
  if (status === 'gps_exception' || status === 'skipped') {
    return { bg: '#F59E0B', text: '#FFFFFF', showCheck: false };
  }
  return { bg: '#94A3B8', text: '#FFFFFF', showCheck: false };
}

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

export default function RoutesScreen() {
  const { startedToast } = useLocalSearchParams<{ startedToast?: string }>();
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [endRouteModalVisible, setEndRouteModalVisible] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (startedToast === '1') {
      const showTimer = setTimeout(() => {
        setToastMessage('Đã bắt đầu tuyến');
        router.setParams({ startedToast: undefined });
      }, 0);
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = setTimeout(() => {
        setToastMessage(null);
      }, 2800);
      return () => clearTimeout(showTimer);
    }
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [startedToast, router]);

  const todayRouteQuery = useQuery({
    queryKey: queryKeys.routeDays.today,
    queryFn: () => fetchTodayRouteDay(accessToken!),
    enabled: Boolean(accessToken),
  });

  const currentVisitQuery = useQuery({
    queryKey: queryKeys.visits.current,
    queryFn: () => fetchCurrentVisit(accessToken!).catch(() => null),
    enabled: Boolean(accessToken),
  });

  useRefreshOnFocus(todayRouteQuery.refetch);
  useRefreshOnFocus(currentVisitQuery.refetch);

  const routeDay = todayRouteQuery.data ?? null;
  const currentVisit = currentVisitQuery.data ?? null;
  const isLoading = todayRouteQuery.isPending && Boolean(accessToken);
  const errorMessage =
    todayRouteQuery.error instanceof Error
      ? todayRouteQuery.error.message
      : todayRouteQuery.isError
        ? 'Không thể tải tuyến hôm nay.'
        : null;

  const loadTodayRoute = useCallback(async () => {
    if (!accessToken) {
      setIsRefreshing(false);
      return;
    }
    try {
      await Promise.all([todayRouteQuery.refetch(), currentVisitQuery.refetch()]);
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken, todayRouteQuery, currentVisitQuery]);

  const handleOpenDirections = async (stop: RouteDayStop) => {
    const loc = stop.customer?.location;
    const address = stop.customer?.fullAddress;
    const query = loc
      ? `${loc.latitude},${loc.longitude}`
      : address
        ? encodeURIComponent(address)
        : '';
    if (!query) {
      Alert.alert('Chưa có vị trí', 'Khách hàng này chưa có tọa độ hoặc địa chỉ.');
      return;
    }
    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Không thể mở bản đồ', url);
    }
  };

  const handleCallStop = async (stop: RouteDayStop) => {
    const phone = stop.customer?.phoneNumber?.trim();
    if (!phone) {
      Alert.alert('Chưa có số điện thoại', 'Khách hàng này chưa có số điện thoại.');
      return;
    }
    try {
      await Linking.openURL(`tel:${phone}`);
    } catch {
      Alert.alert('Không thể gọi', `Số điện thoại: ${phone}`);
    }
  };

  const isRouteEnded = Boolean(
    routeDay && (routeDay.status !== 'in_progress' || routeDay.endedAt),
  );

  const nextStop = isRouteEnded
    ? null
    : (routeDay?.stops.find((s) => s.status === 'visiting') ??
      routeDay?.stops.find((s) => s.status === 'not_visited') ??
      null);

  const floatingBarBottom = Math.max(insets.bottom, 12) + 74;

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
          <View style={styles.headerTextCol}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {routeDay ? routeDay.name : 'Tuyến đi'}
            </Text>
            {routeDay && (
              <Text style={styles.headerDate}>
                {formatRouteDateVi(routeDay.routeDate)}
              </Text>
            )}
          </View>

          <Pressable
            style={({ pressed }) => [styles.mapIconBtn, pressed && styles.pressed]}
            onPress={() => router.push('/routes-list')}
            accessibilityRole="button"
            accessibilityLabel="Các tuyến đi">
            <Ionicons name="map-outline" size={20} color={BRAND_BLUE} />
          </Pressable>
        </View>
      </SafeAreaView>

      {isLoading && !routeDay ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
        </View>
      ) : errorMessage && !routeDay ? (
        <View style={styles.centerBox}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable style={styles.retryBtn} onPress={loadTodayRoute}>
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : routeDay ? (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.activeScrollContent,
              {
                paddingBottom: isRouteEnded
                  ? Math.max(insets.bottom, 12) + 88
                  : floatingBarBottom + 76,
              },
            ]}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => {
                  setIsRefreshing(true);
                  loadTodayRoute();
                }}
                tintColor={BRAND_BLUE}
              />
            }
            showsVerticalScrollIndicator={false}>
            {/* Open Visit Banner (if checked in and not yet checked out) */}
            {currentVisit && (
              <Pressable
                style={({ pressed }) => [styles.openVisitBanner, pressed && styles.pressed]}
                onPress={() => router.push('/check-out')}>
                <View style={styles.openVisitLeft}>
                  <View style={styles.openVisitIcon}>
                    <Ionicons name="time" size={18} color="#FFFFFF" />
                  </View>
                  <View style={styles.openVisitTextCol}>
                    <Text style={styles.openVisitTitle}>Bạn đang có lượt ghé chưa check-out</Text>
                    <Text style={styles.openVisitSub}>Bấm để mở lại màn Check-out</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={BRAND_BLUE} />
              </Pressable>
            )}

            {/* Ended Route Summary Card */}
            {isRouteEnded && (
              <View style={styles.endedSummaryCard}>
                <Text style={styles.endedSummaryCount}>
                  {routeDay.progress.done}/{routeDay.progress.total} khách
                </Text>
                <Text style={styles.endedSummarySub}>
                  Tuyến đã kết thúc
                  {routeDay.endedAt
                    ? ` lúc ${formatHHMM(routeDay.endedAt)}`
                    : ''}
                </Text>
              </View>
            )}

            {/* Next Stop Card */}
            {nextStop && (
              <View style={styles.nextStopCard}>
                <View style={styles.nextStopTopRow}>
                  <Text style={styles.nextStopTag}>Điểm tiếp theo</Text>
                  <Text style={styles.progressCount}>
                    {routeDay.progress.done}/{routeDay.progress.total} khách
                  </Text>
                </View>

                <View style={styles.nextStopInfoRow}>
                  <View style={styles.nextStopBadge}>
                    <Text style={styles.nextStopBadgeText}>{nextStop.position}</Text>
                  </View>
                  <View style={styles.nextStopTextCol}>
                    <Text style={styles.nextStopName} numberOfLines={1}>
                      {nextStop.customer?.fullName ?? `Khách hàng #${nextStop.posCustomerId}`}
                    </Text>
                    {nextStop.customer?.fullAddress && (
                      <Text style={styles.nextStopAddress} numberOfLines={2}>
                        {nextStop.customer.fullAddress}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.nextStopActions}>
                  <Pressable
                    style={({ pressed }) => [styles.checkinBtn, pressed && styles.pressed]}
                    onPress={() => {
                      if (nextStop.status === 'visiting' || currentVisit) {
                        router.push('/check-out');
                        return;
                      }
                      router.push({
                        pathname: '/check-in',
                        params: {
                          stopData: JSON.stringify(nextStop),
                          totalStops: String(routeDay.progress.total),
                        },
                      });
                    }}>
                    <Ionicons name="location-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.checkinText}>
                      {nextStop.status === 'visiting' ? 'Check-out' : 'Check-in'}
                    </Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.circleActionBtn,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => handleOpenDirections(nextStop)}
                    accessibilityLabel="Chỉ đường">
                    <Ionicons name="navigate-outline" size={18} color={BRAND_BLUE} />
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.circleActionBtn,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => handleCallStop(nextStop)}
                    accessibilityLabel="Gọi điện">
                    <Ionicons name="call-outline" size={18} color={BRAND_BLUE} />
                  </Pressable>
                </View>

                {/* Segmented Progress Bar */}
                {routeDay.stops.length > 0 && (
                  <View style={styles.segmentedProgressRow}>
                    {routeDay.stops.map((s) => {
                      const done =
                        s.status === 'visited' ||
                        s.status === 'gps_exception' ||
                        s.status === 'skipped';
                      return (
                        <View
                          key={s.id}
                          style={[
                            styles.progressSegment,
                            done && styles.progressSegmentDone,
                            s.status === 'visiting' && styles.progressSegmentActive,
                          ]}
                        />
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {/* All Stops Card */}
            <View style={styles.stopsCard}>
              {routeDay.stops.map((stop, index) => {
                const isLast = index === routeDay.stops.length - 1;
                const badgeStyle = getStopBadgeColors(stop.status);

                return (
                  <React.Fragment key={stop.id}>
                    {index > 0 && <View style={styles.divider} />}
                    <Pressable
                      style={({ pressed }) => [styles.stopRow, pressed && styles.rowPressed]}
                      onPress={() =>
                        router.push({
                          pathname: '/customer-detail',
                          params: { posCustomerId: String(stop.posCustomerId) },
                        })
                      }>
                      <View style={styles.stopNumberCol}>
                        <View
                          style={[
                            styles.stopBadge,
                            { backgroundColor: badgeStyle.bg },
                          ]}>
                          {stop.status === 'gps_exception' ? (
                            <Ionicons name="warning" size={16} color="#FFFFFF" />
                          ) : stop.status === 'skipped' ? (
                            <Ionicons name="ban" size={16} color="#FFFFFF" />
                          ) : badgeStyle.showCheck ? (
                            <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                          ) : (
                            <Text style={styles.stopBadgeText}>{stop.position}</Text>
                          )}
                        </View>
                        {!isLast && <View style={styles.stopConnector} />}
                      </View>

                      <View style={styles.stopBody}>
                        <View style={styles.stopNameRow}>
                          <Text style={styles.stopName} numberOfLines={1}>
                            {stop.customer?.fullName ?? `Khách hàng #${stop.posCustomerId}`}
                          </Text>
                          {stop.status === 'gps_exception' && (
                            <View style={[styles.statusTag, styles.statusTagWarn]}>
                              <Text style={[styles.statusTagText, styles.statusTagWarnText]}>
                                Ngoại lệ GPS
                              </Text>
                            </View>
                          )}
                          {stop.status === 'skipped' && (
                            <View style={[styles.statusTag, styles.statusTagSkip]}>
                              <Text style={[styles.statusTagText, styles.statusTagSkipText]}>
                                Không ghé
                              </Text>
                            </View>
                          )}
                          {stop.status === 'visited' && (
                            <View style={[styles.statusTag, styles.statusTagDone]}>
                              <Text style={[styles.statusTagText, styles.statusTagDoneText]}>
                                Đã ghé
                              </Text>
                            </View>
                          )}
                        </View>

                        {stop.status === 'skipped' && stop.reason ? (
                          <Text style={styles.stopAddress} numberOfLines={2}>
                            {stop.reason.name}
                            {stop.reason.note ? ` · ${stop.reason.note}` : ''}
                          </Text>
                        ) : stop.visit &&
                          (stop.status === 'visited' ||
                            stop.status === 'gps_exception') ? (
                          <Text style={styles.stopAddress} numberOfLines={1}>
                            {formatVisitDuration(
                              stop.visit.checkInAt,
                              stop.visit.checkOutAt,
                            ) ?? stop.customer?.fullAddress ?? ''}
                          </Text>
                        ) : stop.customer?.fullAddress ? (
                          <Text style={styles.stopAddress} numberOfLines={2}>
                            {stop.customer.fullAddress}
                          </Text>
                        ) : null}

                        {stop.pinnedNote && (
                          <View style={styles.pinnedNoteRow}>
                            <Ionicons name="flag-outline" size={13} color="#B45309" />
                            <Text style={styles.pinnedNoteText} numberOfLines={1}>
                              {stop.pinnedNote.content}
                            </Text>
                          </View>
                        )}

                        {stop.onBehalfOf && (
                          <Text style={styles.behalfText}>
                            Đi thay: {stop.onBehalfOf.fullName}
                          </Text>
                        )}
                      </View>

                      <Ionicons name="chevron-down" size={18} color="#9CA3AF" />
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </View>
          </ScrollView>

          {/* Bottom Floating Action Buttons (only while route is in progress) */}
          {!isRouteEnded && (
            <View
              style={[styles.floatingActionsRow, { bottom: floatingBarBottom }]}
              pointerEvents="box-none">
              <Pressable
                style={({ pressed }) => [styles.addStopBtn, pressed && styles.pressed]}
                onPress={() =>
                  Alert.alert('Thêm điểm', 'Tính năng thêm điểm vào tuyến hôm nay đang được phát triển.')
                }>
                <Text style={styles.addStopText}>Thêm điểm</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [styles.endRouteBtn, pressed && styles.pressed]}
                onPress={() => {
                  if (currentVisit) {
                    Alert.alert(
                      'Đang có lượt ghé',
                      'Vui lòng check-out lượt ghé hiện tại trước khi kết thúc tuyến.',
                    );
                    return;
                  }
                  setEndRouteModalVisible(true);
                }}>
                <Text style={styles.endRouteText}>Kết thúc tuyến</Text>
              </Pressable>
            </View>
          )}

          {endRouteModalVisible && (
            <EndRouteModal
              visible={endRouteModalVisible}
              routeDay={routeDay}
              onClose={() => setEndRouteModalVisible(false)}
              onSuccess={() => loadTodayRoute()}
            />
          )}
        </>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.emptyScrollContent,
            { paddingBottom: Math.max(insets.bottom, 12) + 92 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                loadTodayRoute();
              }}
              tintColor={BRAND_BLUE}
            />
          }
          showsVerticalScrollIndicator={false}>
          <View style={styles.emptyWrapper}>
            <SleepingCalendarIllustration />
            <Text style={styles.emptyTitle}>Hôm nay không có lịch</Text>
            <Text style={styles.emptySubtitle}>
              Bạn có thể chọn một tuyến để đi hôm nay.
            </Text>

            <Pressable
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              onPress={() => router.push('/routes-list')}>
              <Ionicons name="map-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Chọn tuyến để đi</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
              onPress={() => router.push('/route-create')}>
              <Ionicons name="add" size={20} color={BRAND_BLUE} />
              <Text style={styles.secondaryButtonText}>Tạo tuyến</Text>
            </Pressable>
          </View>
        </ScrollView>
      )}

      {toastMessage && (
        <View
          style={[styles.toastWrapper, { top: Math.max(insets.top, 12) }]}
          pointerEvents="none">
          <View style={styles.toastPill}>
            <Ionicons name="checkmark-circle" size={24} color="#10B981" />
            <Text style={styles.toastText}>{toastMessage}</Text>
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
    gap: 12,
  },
  headerTextCol: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  headerDate: {
    fontSize: 15,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  mapIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  scroll: {
    flex: 1,
  },
  activeScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  emptyScrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  errorText: {
    fontSize: 14,
    color: '#DC2626',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: BRAND_BLUE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  openVisitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#E5F1FB',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  openVisitLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  openVisitIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openVisitTextCol: {
    flex: 1,
  },
  openVisitTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  openVisitSub: {
    fontSize: 12,
    color: BRAND_BLUE,
    marginTop: 1,
  },
  nextStopCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    ...cardShadow,
  },
  nextStopTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  nextStopTag: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  progressCount: {
    fontSize: 14,
    color: TEXT_MUTED,
    fontWeight: '500',
  },
  nextStopInfoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  nextStopBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  nextStopBadgeText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  nextStopTextCol: {
    flex: 1,
    gap: 3,
  },
  nextStopName: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  nextStopAddress: {
    fontSize: 14,
    color: TEXT_MUTED,
    lineHeight: 20,
  },
  nextStopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  checkinBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 22,
    backgroundColor: BRAND_BLUE,
  },
  checkinText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  circleActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: LIGHT_BLUE_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedProgressRow: {
    flexDirection: 'row',
    gap: 4,
  },
  progressSegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
  },
  progressSegmentDone: {
    backgroundColor: '#10B981',
  },
  progressSegmentActive: {
    backgroundColor: BRAND_BLUE,
  },
  stopsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    ...cardShadow,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  rowPressed: {
    opacity: 0.75,
  },
  stopNumberCol: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingTop: 2,
  },
  stopBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBadgeText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  stopConnector: {
    width: 2,
    height: 24,
    backgroundColor: '#E2E8F0',
    marginTop: 4,
  },
  stopBody: {
    flex: 1,
    gap: 3,
  },
  stopNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stopName: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
    flexShrink: 1,
  },
  statusTag: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusTagText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusTagWarn: {
    backgroundColor: '#FEF3C7',
  },
  statusTagWarnText: {
    color: '#B45309',
  },
  statusTagSkip: {
    backgroundColor: '#FEE2E2',
  },
  statusTagSkipText: {
    color: '#B91C1C',
  },
  statusTagDone: {
    backgroundColor: '#DCFCE7',
  },
  statusTagDoneText: {
    color: '#15803D',
  },
  stopAddress: {
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
  },
  pinnedNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  pinnedNoteText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#B45309',
  },
  behalfText: {
    fontSize: 12,
    color: BRAND_BLUE,
    fontWeight: '500',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  floatingActionsRow: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    gap: 12,
  },
  addStopBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  addStopText: {
    fontSize: 15,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  endRouteBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  endRouteText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#DC2626',
  },
  emptyWrapper: {
    alignItems: 'center',
    paddingBottom: 32,
  },
  calendarIllustration: {
    width: 78,
    height: 70,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
    backgroundColor: '#EFF6FF',
    borderRadius: 39,
  },
  calendarBody: {
    width: 48,
    height: 46,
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
  emptyTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 15,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
    paddingHorizontal: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: BRAND_BLUE,
    width: '100%',
    height: 50,
    borderRadius: 25,
    marginBottom: 12,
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
    gap: 6,
    backgroundColor: LIGHT_BLUE_BG,
    width: '100%',
    height: 50,
    borderRadius: 25,
  },
  secondaryButtonText: {
    color: BRAND_BLUE,
    fontSize: 15,
    fontWeight: '600',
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
  endedSummaryCard: {
    backgroundColor: '#D8F3E5',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 18,
    marginBottom: 14,
    gap: 6,
  },
  endedSummaryCount: {
    fontSize: 30,
    fontWeight: '800',
    color: '#0B7A4B',
  },
  endedSummarySub: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1F2937',
  },
});
