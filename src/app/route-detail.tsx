import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import { startRouteDay } from '@/services/route-days';
import { deleteRoute, fetchRouteDetail } from '@/services/routes';
import { RouteDetail } from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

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

function formatDateVi(iso: string | null): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatRouteScheduleShort(route: RouteDetail): string {
  if (route.scheduleType === 'custom') {
    return 'Khi cần';
  }
  const recurrenceLabel =
    route.recurrence === 'biweekly'
      ? '2 tuần/lần'
      : route.recurrence === 'monthly'
        ? 'Hàng tháng'
        : 'Hàng tuần';

  if (route.recurrence === 'monthly' && route.monthDays && route.monthDays.length > 0) {
    return `${recurrenceLabel} · Ngày ${route.monthDays.join(', ')}`;
  }
  if (route.weekdays && route.weekdays.length > 0) {
    const days = route.weekdays
      .map((d) => WEEKDAY_LABELS[d] ?? `T${d + 1}`)
      .join(', ');
    return `${recurrenceLabel} · ${days}`;
  }
  return recurrenceLabel;
}

export default function RouteDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;
  const numericId = id ? Number(id) : NaN;

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [startConfirmVisible, setStartConfirmVisible] = useState(false);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);

  const routeQuery = useQuery({
    queryKey: queryKeys.routes.detail(numericId),
    queryFn: () => fetchRouteDetail(accessToken!, id!),
    enabled: Boolean(accessToken && id),
  });

  useRefreshOnFocus(routeQuery.refetch);

  const route = routeQuery.data ?? null;
  const isLoading = routeQuery.isPending && Boolean(accessToken && id);
  const errorMessage = !id
    ? 'Thiếu mã tuyến.'
    : routeQuery.error instanceof Error
      ? routeQuery.error.message
      : routeQuery.isError
        ? 'Không thể tải chi tiết tuyến.'
        : null;

  const loadDetail = useCallback(async () => {
    if (!accessToken || !id) {
      setIsRefreshing(false);
      return;
    }
    try {
      await routeQuery.refetch();
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken, id, routeQuery]);

  const startRouteMutation = useMutation({
    mutationFn: (routeId: number) =>
      startRouteDay(accessToken!, {
        routeId,
        mode: 'start',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      setStartConfirmVisible(false);
      router.navigate({
        pathname: '/routes',
        params: { startedToast: '1' },
      });
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      setStartConfirmVisible(false);
      Alert.alert(
        'Không thể bắt đầu tuyến',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const deleteRouteMutation = useMutation({
    mutationFn: (routeId: number) => deleteRoute(accessToken!, routeId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routes.all });
      setDeleteConfirmVisible(false);
      router.back();
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      setDeleteConfirmVisible(false);
      Alert.alert(
        'Không thể xoá tuyến',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isStarting = startRouteMutation.isPending;
  const isDeleting = deleteRouteMutation.isPending;

  const handleStartRoute = () => {
    if (!accessToken || !route || isStarting) {
      return;
    }
    startRouteMutation.mutate(route.id);
  };

  const handleDeleteRoute = () => {
    if (!accessToken || !route || isDeleting) {
      return;
    }
    deleteRouteMutation.mutate(route.id);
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
            <Text style={styles.headerTitle} numberOfLines={1}>
              {route?.name ?? 'Chi tiết tuyến'}
            </Text>
            {route && (
              <Text style={styles.headerSubtitle}>
                {route.scheduleType === 'recurring' ? 'Định kỳ' : 'Tuỳ chọn'} ·{' '}
                {route.stops.length} điểm ghé
              </Text>
            )}
          </View>
          {route && !route.readOnly ? (
            <Pressable
              style={styles.editHeaderBtn}
              onPress={() =>
                router.push({
                  pathname: '/route-create',
                  params: { editData: JSON.stringify(route) },
                })
              }
              hitSlop={8}>
              <Text style={styles.editHeaderText}>Sửa</Text>
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>
      </SafeAreaView>

      {isLoading && !route ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
          <Text style={styles.stateText}>Đang tải chi tiết tuyến...</Text>
        </View>
      ) : errorMessage && !route ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable style={styles.retryButton} onPress={loadDetail}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : route ? (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => {
                  setIsRefreshing(true);
                  loadDetail();
                }}
                tintColor={BRAND_BLUE}
              />
            }
            showsVerticalScrollIndicator={false}>
            {/* Schedule Summary Card */}
            <View style={styles.scheduleCard}>
              <View style={styles.scheduleIconBox}>
                <Ionicons name="calendar" size={20} color="#FFFFFF" />
              </View>
              <View style={styles.scheduleTextCol}>
                <Text style={styles.scheduleTitle}>
                  {formatRouteScheduleShort(route)}
                </Text>
                <Text style={styles.scheduleSub}>
                  Lịch đi
                  {route.scheduleType === 'recurring' && route.startsOn
                    ? ` · Từ ${formatDateVi(route.startsOn)}${
                        route.endsOn ? ` đến ${formatDateVi(route.endsOn)}` : ''
                      }`
                    : ''}
                </Text>
              </View>
            </View>

            {route.readOnly && route.ownerSale && (
              <View style={styles.scheduleCard}>
                <View style={[styles.scheduleIconBox, { backgroundColor: '#6366F1' }]}>
                  <Ionicons name="person" size={19} color="#FFFFFF" />
                </View>
                <View style={styles.scheduleTextCol}>
                  <Text style={styles.scheduleTitle}>{route.ownerSale.fullName}</Text>
                  <Text style={styles.scheduleSub}>Sale được đi thay</Text>
                </View>
              </View>
            )}

            {route.removedCustomers && route.removedCustomers.length > 0 && (
              <View style={styles.removedBanner}>
                <Ionicons name="information-circle" size={18} color="#B45309" />
                <Text style={styles.removedText}>
                  Đã tự động bỏ {route.removedCustomers.length} khách hàng do được chuyển cho Sale khác trên POS:{' '}
                  {route.removedCustomers.map((c) => c.fullName).join(', ')}.
                </Text>
              </View>
            )}

            <Text style={styles.sectionTitle}>
              Điểm trong tuyến ({route.stops.length})
            </Text>
            {route.stops.length > 0 && (
              <View style={styles.stopsCard}>
                {route.stops.map((stop, index) => {
                  const isLast = index === route.stops.length - 1;
                  const customer = stop.customer;
                  return (
                    <React.Fragment key={`${stop.position}-${stop.posCustomerId}`}>
                      {index > 0 && <View style={styles.divider} />}
                      <Pressable
                        style={({ pressed }) => [
                          styles.stopRow,
                          pressed && styles.rowPressed,
                        ]}
                        onPress={() =>
                          router.push({
                            pathname: '/customer-detail',
                            params: { posCustomerId: String(stop.posCustomerId) },
                          })
                        }>
                        <View style={styles.stopNumberCol}>
                          <View style={styles.stopBadge}>
                            <Text style={styles.stopBadgeText}>{stop.position}</Text>
                          </View>
                          {!isLast && <View style={styles.stopConnector} />}
                        </View>

                        <View style={styles.stopInfo}>
                          <View style={styles.stopTopLine}>
                            <Text style={styles.stopName} numberOfLines={1}>
                              {customer?.fullName ?? `Khách hàng #${stop.posCustomerId}`}
                            </Text>
                            {customer && customer.debt > 0 && (
                              <Text style={styles.stopDebt}>
                                {formatVnd(customer.debt)}
                              </Text>
                            )}
                          </View>

                          {customer && (
                            <Text style={styles.stopMeta} numberOfLines={1}>
                              {customer.code}
                              {customer.phoneNumber ? ` · ${customer.phoneNumber}` : ''}
                            </Text>
                          )}

                          {customer?.fullAddress && (
                            <Text style={styles.stopAddress} numberOfLines={2}>
                              {customer.fullAddress}
                            </Text>
                          )}
                        </View>

                        <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                      </Pressable>
                    </React.Fragment>
                  );
                })}
              </View>
            )}

            {!route.readOnly && (
              <Pressable
                style={({ pressed }) => [styles.deleteCardBtn, pressed && styles.pressed]}
                onPress={() => setDeleteConfirmVisible(true)}>
                <Text style={styles.deleteCardText}>Xoá tuyến</Text>
              </Pressable>
            )}
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <Pressable
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              onPress={() => setStartConfirmVisible(true)}>
              <Ionicons name="git-branch-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Đi tuyến này</Text>
            </Pressable>
          </SafeAreaView>

          <Modal
            visible={deleteConfirmVisible}
            transparent
            animationType="fade"
            onRequestClose={() => {
              if (!isDeleting) setDeleteConfirmVisible(false);
            }}>
            <Pressable
              style={styles.modalBackdrop}
              onPress={() => {
                if (!isDeleting) setDeleteConfirmVisible(false);
              }}>
              <Pressable style={styles.confirmDialog} onPress={() => {}}>
                <View style={[styles.dialogIconCircle, { backgroundColor: '#FEE2E2' }]}>
                  <Ionicons name="trash" size={38} color="#DC2626" />
                </View>

                <Text style={styles.dialogTitle}>
                  Xoá tuyến {route.name}?
                </Text>
                <Text style={styles.dialogSubtitle}>
                  Tuyến mẫu sẽ bị xoá, lịch sử đã đi trên hệ thống vẫn được giữ lại.
                </Text>

                <View style={styles.dialogActions}>
                  <Pressable
                    style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                    disabled={isDeleting}
                    onPress={() => setDeleteConfirmVisible(false)}>
                    <Text style={styles.cancelBtnText}>Huỷ</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.confirmDeleteBtn,
                      pressed && !isDeleting && styles.pressed,
                    ]}
                    disabled={isDeleting}
                    onPress={handleDeleteRoute}>
                    {isDeleting ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.startBtnText}>Xoá</Text>
                    )}
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </Modal>

          <Modal
            visible={startConfirmVisible}
            transparent
            animationType="fade"
            onRequestClose={() => {
              if (!isStarting) setStartConfirmVisible(false);
            }}>
            <Pressable
              style={styles.modalBackdrop}
              onPress={() => {
                if (!isStarting) setStartConfirmVisible(false);
              }}>
              <Pressable style={styles.confirmDialog} onPress={() => {}}>
                <View style={styles.dialogIconCircle}>
                  <Ionicons name="cube" size={40} color="#D97706" />
                  <View style={styles.infoBadge}>
                    <Text style={styles.infoBadgeText}>i</Text>
                  </View>
                </View>

                <Text style={styles.dialogTitle}>
                  Bắt đầu đi tuyến {route.name}?
                </Text>
                <Text style={styles.dialogSubtitle}>
                  Tuyến sẽ được bắt đầu cho hôm nay.
                </Text>

                <View style={styles.dialogActions}>
                  <Pressable
                    style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                    disabled={isStarting}
                    onPress={() => setStartConfirmVisible(false)}>
                    <Text style={styles.cancelBtnText}>Huỷ</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.startBtn,
                      pressed && !isStarting && styles.pressed,
                    ]}
                    disabled={isStarting}
                    onPress={handleStartRoute}>
                    {isStarting ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.startBtnText}>Bắt đầu</Text>
                    )}
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </Modal>
        </>
      ) : null}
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
    gap: 10,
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
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 1,
  },
  editHeaderBtn: {
    minWidth: 40,
    alignItems: 'flex-end',
  },
  editHeaderText: {
    fontSize: 16,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  headerSpacer: {
    width: 40,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 24,
  },
  scheduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    gap: 14,
    ...cardShadow,
  },
  scheduleIconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scheduleTextCol: {
    flex: 1,
    gap: 2,
  },
  scheduleTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  scheduleSub: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  deleteCardBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    ...cardShadow,
  },
  deleteCardText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#DC2626',
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  removedBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF3C7',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    marginBottom: 16,
  },
  removedText: {
    flex: 1,
    fontSize: 13,
    color: '#92400E',
    lineHeight: 19,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  stopsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    ...cardShadow,
  },
  emptyStops: {
    paddingVertical: 28,
    alignItems: 'center',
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
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBadgeText: {
    color: BRAND_BLUE,
    fontSize: 13,
    fontWeight: '700',
  },
  stopConnector: {
    width: 2,
    height: 20,
    backgroundColor: '#E2E8F0',
    marginTop: 4,
  },
  stopInfo: {
    flex: 1,
    gap: 3,
  },
  stopTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stopName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  stopDebt: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  stopMeta: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  stopAddress: {
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: SCREEN_BG,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
  },
  primaryBtnText: {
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
  confirmDeleteBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
