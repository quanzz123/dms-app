import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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

import { AddCustomerNoteModal } from '@/components/add-customer-note-modal';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import {
  fetchCustomerDetail,
  fetchCustomerNotes,
} from '@/services/customers';
import {
  fetchCustomerPurchasedProducts,
} from '@/services/products';
import { fetchTodayRouteDay } from '@/services/route-days';
import {
  checkOutVisitById,
  fetchCurrentVisit,
  fetchVisitResults,
} from '@/services/visits';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

type ProductTab = 'recent' | 'top';

function formatHHMM(input: string | number | null | undefined): string {
  if (!input) return '--:--';
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return '--:--';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatShortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mo}/${yyyy}`;
}

function formatElapsed(checkInAt: string | null | undefined, nowMs: number): string {
  if (!checkInAt) return '00:00';
  const startMs = new Date(checkInAt).getTime();
  if (Number.isNaN(startMs)) return '00:00';
  const totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export default function CheckOutScreen() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;

  const [isRefreshing, setIsRefreshing] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [productTab, setProductTab] = useState<ProductTab>('recent');

  const [isResultModalVisible, setIsResultModalVisible] = useState(false);
  const [isAddNoteModalVisible, setIsAddNoteModalVisible] = useState(false);
  const [resultCode, setResultCode] = useState<string | null>(null);
  const [resultNote, setResultNote] = useState('');
  const checkOutClientIdRef = useRef<string>(Crypto.randomUUID());

  const currentVisitQuery = useQuery({
    queryKey: queryKeys.visits.current,
    queryFn: () => fetchCurrentVisit(accessToken!),
    enabled: Boolean(accessToken),
  });

  const visit = currentVisitQuery.data ?? null;
  const currentCustomerId = visit?.posCustomerId;

  const customerQuery = useQuery({
    queryKey: queryKeys.customers.detail(currentCustomerId ?? 0),
    queryFn: () => fetchCustomerDetail(accessToken!, currentCustomerId!),
    enabled: Boolean(accessToken && currentCustomerId),
  });

  const routeDayQuery = useQuery({
    queryKey: queryKeys.routeDays.today,
    queryFn: () => fetchTodayRouteDay(accessToken!),
    enabled: Boolean(accessToken && visit),
  });

  const notesCountQuery = useQuery({
    queryKey: [...queryKeys.customers.notes(currentCustomerId ?? 0), 'count'],
    queryFn: () => fetchCustomerNotes(accessToken!, currentCustomerId!, { limit: 1 }),
    enabled: Boolean(accessToken && currentCustomerId),
  });

  const recentProductsQuery = useQuery({
    queryKey: ['customers', currentCustomerId ?? 0, 'purchasedProducts', 'recent'],
    queryFn: () =>
      fetchCustomerPurchasedProducts(accessToken!, currentCustomerId!, {
        sort: 'recent',
        limit: 5,
      }),
    enabled: Boolean(accessToken && currentCustomerId),
  });

  const topProductsQuery = useQuery({
    queryKey: ['customers', currentCustomerId ?? 0, 'purchasedProducts', 'most'],
    queryFn: () =>
      fetchCustomerPurchasedProducts(accessToken!, currentCustomerId!, {
        sort: 'most',
        limit: 5,
      }),
    enabled: Boolean(accessToken && currentCustomerId),
  });

  const visitResultsQuery = useQuery({
    queryKey: ['visits', 'results'],
    queryFn: () => fetchVisitResults(accessToken!),
    enabled: Boolean(accessToken && visit),
  });

  const customer = customerQuery.data ?? null;
  const stop = useMemo(() => {
    if (!visit || !routeDayQuery.data) return null;
    return (
      routeDayQuery.data.stops.find(
        (item) =>
          item.id === visit.routeDayStopId ||
          item.posCustomerId === visit.posCustomerId,
      ) ?? null
    );
  }, [visit, routeDayQuery.data]);
  const notesTotal = notesCountQuery.data?.meta.total ?? null;
  const recentProducts = recentProductsQuery.data?.items ?? [];
  const topProducts = topProductsQuery.data?.items ?? [];
  const visitResults = useMemo(
    () => visitResultsQuery.data ?? [],
    [visitResultsQuery.data],
  );
  const isLoading = currentVisitQuery.isPending && Boolean(accessToken);
  const errorMessage =
    currentVisitQuery.error instanceof Error
      ? currentVisitQuery.error.message
      : currentVisitQuery.isError
        ? 'Không thể tải lượt ghé đang mở.'
        : null;

  const loadVisitData = useCallback(
    async (isRefresh = false) => {
      if (!accessToken) {
        setIsRefreshing(false);
        return;
      }
      if (isRefresh) {
        setIsRefreshing(true);
      }
      try {
        await Promise.all([
          currentVisitQuery.refetch(),
          customerQuery.refetch(),
          routeDayQuery.refetch(),
          notesCountQuery.refetch(),
          recentProductsQuery.refetch(),
          topProductsQuery.refetch(),
          visitResultsQuery.refetch(),
        ]);
      } finally {
        setIsRefreshing(false);
      }
    },
    [
      accessToken,
      currentVisitQuery,
      customerQuery,
      routeDayQuery,
      notesCountQuery,
      recentProductsQuery,
      topProductsQuery,
      visitResultsQuery,
    ],
  );

  useEffect(() => {
    if (!visit?.checkInAt) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [visit?.checkInAt]);

  const elapsedText = useMemo(
    () => formatElapsed(visit?.checkInAt, nowMs),
    [visit?.checkInAt, nowMs],
  );

  const customerName =
    customer?.fullName ?? stop?.customer?.fullName ?? 'Đang ghé thăm';
  const customerDebt = customer?.debt ?? stop?.customer?.debt ?? 0;

  const selectedResult = useMemo(
    () => visitResults.find((item) => item.code === resultCode) ?? null,
    [resultCode, visitResults],
  );

  const checkOutMutation = useMutation({
    mutationFn: async () => {
      let latitude: number | undefined;
      let longitude: number | undefined;
      let accuracyM: number | undefined;
      let isMockLocation: boolean | undefined;

      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
          accuracyM =
            pos.coords.accuracy !== null && pos.coords.accuracy !== undefined
              ? Math.round(pos.coords.accuracy * 10) / 10
              : undefined;
          isMockLocation = Boolean(pos.mocked);
        }
      } catch {
        // Check-out can proceed even if GPS lookup times out.
      }

      const trimmedNote = resultNote.trim();
      return checkOutVisitById(accessToken!, visit!.id, {
        clientId: checkOutClientIdRef.current,
        capturedAt: new Date().toISOString(),
        resultCode: resultCode!,
        resultReason: trimmedNote || undefined,
        resultNote: trimmedNote || undefined,
        latitude,
        longitude,
        accuracyM,
        isMockLocation,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
      setIsResultModalVisible(false);
      Alert.alert('Thành công', 'Đã check-out lượt ghé.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể Check-out',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isCheckingOut = checkOutMutation.isPending;

  const canConfirmCheckOut = Boolean(
    resultCode &&
      (!selectedResult?.requiresNote || resultNote.trim().length > 0) &&
      !isCheckingOut,
  );

  const handleConfirmCheckOut = () => {
    if (!accessToken || !visit || !resultCode || !canConfirmCheckOut) {
      return;
    }
    checkOutMutation.mutate();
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
              {customerName}
            </Text>
            {visit && (
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                Đang ghé · {elapsedText}
              </Text>
            )}
          </View>

          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      {isLoading && !visit ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
          <Text style={styles.stateText}>Đang tải lượt ghé...</Text>
        </View>
      ) : errorMessage && !visit ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable style={styles.retryButton} onPress={() => loadVisitData(false)}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : !visit ? (
        <View style={styles.centerState}>
          <Ionicons name="checkmark-circle-outline" size={44} color="#10B981" />
          <Text style={styles.stateText}>Không có lượt ghé nào đang mở.</Text>
          <Pressable style={styles.retryButton} onPress={() => router.back()}>
            <Text style={styles.retryButtonText}>Quay lại</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={() => loadVisitData(true)}
                tintColor={BRAND_BLUE}
              />
            }
            showsVerticalScrollIndicator={false}>
            {/* Lên đơn banner */}
            <Pressable
              style={({ pressed }) => [styles.orderBanner, pressed && styles.pressed]}
              onPress={() =>
                router.push({
                  pathname: '/order-create',
                  params: {
                    posCustomerId: String(visit.posCustomerId),
                    customerName,
                    customerCode: customer?.code ?? stop?.customer?.code ?? '',
                    debt: String(customerDebt),
                    visitId: String(visit.id),
                  },
                })
              }>
              <View style={styles.orderBannerIcon}>
                <Ionicons name="cart-outline" size={24} color="#FFFFFF" />
              </View>
              <View style={styles.orderBannerBody}>
                <Text style={styles.orderBannerTitle}>Lên đơn</Text>
                <Text style={styles.orderBannerSub}>
                  Khách và bảng giá đã chọn sẵn
                </Text>
              </View>
            </Pressable>

            {/* Khách hàng */}
            <Text style={styles.sectionLabel}>Khách hàng</Text>
            <View style={styles.card}>
              <View style={styles.infoRow}>
                <View style={styles.infoLeft}>
                  <View style={[styles.iconBox, { backgroundColor: '#F59E0B' }]}>
                    <Ionicons name="receipt-outline" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Công nợ</Text>
                </View>
                <Text style={styles.infoValue}>{formatVnd(customerDebt)}</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <View style={styles.infoLeft}>
                  <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                    <Ionicons name="calendar" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Lần ghé gần nhất</Text>
                </View>
                <Text style={styles.infoValue}>Chưa có</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <View style={styles.infoLeft}>
                  <View style={[styles.iconBox, { backgroundColor: '#10B981' }]}>
                    <Ionicons name="location" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Số lần ghé</Text>
                </View>
                <Text style={styles.infoValue}>0 lần</Text>
              </View>
            </View>

            {/* Ghi chú kinh nghiệm & Trả hàng / BH */}
            <View style={styles.card}>
              <Pressable
                style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                onPress={() => setIsAddNoteModalVisible(true)}>
                <View style={styles.actionLeft}>
                  <View style={[styles.iconBox, { backgroundColor: '#F59E0B' }]}>
                    <Ionicons name="document-text" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel} numberOfLines={1}>
                    Ghi chú kinh nghiệm
                  </Text>
                </View>
                <View style={styles.actionRight}>
                  <Text style={styles.actionCount}>
                    {notesTotal ?? (stop?.pinnedNote ? 1 : 0)} ghi chú
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                </View>
              </Pressable>

              <View style={styles.divider} />

              <Pressable
                style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                onPress={() =>
                  router.push({
                    pathname: '/return-request-create',
                    params: {
                      posCustomerId: String(visit.posCustomerId),
                      customerName,
                      visitId: String(visit.id),
                    },
                  })
                }>
                <View style={styles.actionLeft}>
                  <View style={[styles.iconBox, { backgroundColor: '#EF4444' }]}>
                    <Ionicons name="refresh" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel} numberOfLines={1}>
                    Trả hàng / BH
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
              </Pressable>
            </View>

            {/* Sản phẩm của khách */}
            <Text style={styles.sectionLabel}>Sản phẩm của khách</Text>
            <View style={styles.segmentedControl}>
              <Pressable
                style={[
                  styles.segmentBtn,
                  productTab === 'recent' && styles.segmentBtnActive,
                ]}
                onPress={() => setProductTab('recent')}>
                <Text
                  style={[
                    styles.segmentText,
                    productTab === 'recent' && styles.segmentTextActive,
                  ]}>
                  Mua gần đây
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.segmentBtn,
                  productTab === 'top' && styles.segmentBtnActive,
                ]}
                onPress={() => setProductTab('top')}>
                <Text
                  style={[
                    styles.segmentText,
                    productTab === 'top' && styles.segmentTextActive,
                  ]}>
                  Mua nhiều nhất
                </Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              {(productTab === 'recent' ? recentProducts : topProducts).length === 0 ? (
                <View style={styles.emptyProducts}>
                  <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                    <Ionicons name="cube-outline" size={17} color="#FFFFFF" />
                  </View>
                  <Text style={styles.emptyProductsText}>
                    {productTab === 'recent'
                      ? 'Chưa có sản phẩm mua gần đây.'
                      : 'Chưa có sản phẩm mua nhiều nhất.'}
                  </Text>
                </View>
              ) : (
                (productTab === 'recent' ? recentProducts : topProducts).map(
                  (item, idx) => {
                    const title = item.variantName
                      ? `${item.name} · ${item.variantName}`
                      : item.name;
                    const dateStr = formatShortDate(item.lastPurchasedAt);
                    const subParts =
                      productTab === 'recent'
                        ? [
                            item.unit ? `ĐVT: ${item.unit}` : null,
                            dateStr ? `Mua ${dateStr}` : null,
                            `tồn kho ${item.quantity}`,
                          ]
                        : [
                            item.unit ? `ĐVT: ${item.unit}` : null,
                            `Đã mua ${item.totalQuantity}`,
                            `tồn kho ${item.quantity}`,
                          ];
                    return (
                      <React.Fragment
                        key={`${item.posProductId}-${item.posVariantId ?? 0}`}>
                        {idx > 0 && <View style={styles.divider} />}
                        <View style={styles.purchasedRow}>
                          <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                            <Ionicons name="cube-outline" size={17} color="#FFFFFF" />
                          </View>
                          <View style={styles.purchasedInfo}>
                            <Text style={styles.purchasedName} numberOfLines={1}>
                              {title}
                            </Text>
                            <Text style={styles.purchasedMeta} numberOfLines={1}>
                              {subParts.filter(Boolean).join(' · ')}
                            </Text>
                          </View>
                        </View>
                      </React.Fragment>
                    );
                  },
                )
              )}
            </View>
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <Pressable
              style={({ pressed }) => [styles.checkoutBtn, pressed && styles.pressed]}
              onPress={() => setIsResultModalVisible(true)}>
              <Text style={styles.checkoutText}>Check-out</Text>
            </Pressable>
          </SafeAreaView>

          {/* Modal thêm ghi chú kinh nghiệm */}
          <AddCustomerNoteModal
            visible={isAddNoteModalVisible}
            posCustomerId={visit.posCustomerId}
            customerName={customerName}
            onClose={() => setIsAddNoteModalVisible(false)}
            onSuccess={() => {
              void queryClient.invalidateQueries({
                queryKey: queryKeys.customers.notes(currentCustomerId ?? 0),
              });
            }}
          />

          {/* Modal chọn kết quả Check-out */}
          <Modal
            visible={isResultModalVisible}
            transparent
            animationType="slide"
            onRequestClose={() => {
              if (!isCheckingOut) setIsResultModalVisible(false);
            }}>
            <KeyboardAvoidingView
              style={styles.modalBackdrop}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <Pressable
                style={styles.modalOverlay}
                onPress={() => {
                  if (!isCheckingOut) setIsResultModalVisible(false);
                }}
              />
              <View style={styles.modalSheet}>
                <View style={styles.modalGrabber} />

                <View style={styles.modalHeader}>
                  <View style={styles.modalHeaderSpacer} />
                  <View style={styles.modalHeaderCenter}>
                    <Text style={styles.modalTitle}>Check-out</Text>
                    <Text style={styles.modalSubtitle} numberOfLines={1}>
                      {customerName} · {formatHHMM(visit.checkInAt)} → {formatHHMM(nowMs)}
                    </Text>
                  </View>
                  <Pressable
                    style={styles.modalCloseBtn}
                    onPress={() => {
                      if (!isCheckingOut) setIsResultModalVisible(false);
                    }}
                    hitSlop={8}>
                    <Ionicons name="close" size={18} color={BRAND_BLUE} />
                  </Pressable>
                </View>

                <View style={styles.durationCard}>
                  <View style={styles.durationLeft}>
                    <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                      <Ionicons name="time" size={17} color="#FFFFFF" />
                    </View>
                    <Text style={styles.durationLabel}>Thời gian ghé</Text>
                  </View>
                  <Text style={styles.durationValue}>{elapsedText}</Text>
                </View>

                <Text style={styles.modalSectionLabel}>
                  Kết quả lượt ghé <Text style={styles.requiredMark}>*</Text>
                </Text>
                <View style={styles.resultCard}>
                  {visitResults.map((opt, idx) => {
                    const selected = resultCode === opt.code;
                    return (
                      <React.Fragment key={opt.code}>
                        {idx > 0 && <View style={styles.divider} />}
                        <Pressable
                          style={styles.resultRow}
                          onPress={() => setResultCode(opt.code)}>
                          <Text
                            style={[
                              styles.resultText,
                              selected && styles.resultTextSelected,
                            ]}>
                            {opt.name}
                          </Text>
                          {selected && (
                            <Ionicons name="checkmark" size={18} color={BRAND_BLUE} />
                          )}
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </View>

                <Text style={styles.modalSectionLabel}>
                  Ghi chú lượt ghé
                  {selectedResult?.requiresNote ? (
                    <Text style={styles.requiredMark}> *</Text>
                  ) : null}
                </Text>
                <TextInput
                  style={styles.noteInput}
                  placeholder="Nhập ghi chú cho lượt ghé"
                  placeholderTextColor="#9CA3AF"
                  value={resultNote}
                  onChangeText={setResultNote}
                  maxLength={500}
                  multiline
                  textAlignVertical="top"
                  editable={!isCheckingOut}
                />
                <Text style={styles.charCounter}>{resultNote.length}/500</Text>

                <Pressable
                  style={({ pressed }) => [
                    styles.modalConfirmBtn,
                    !canConfirmCheckOut && styles.modalConfirmBtnDisabled,
                    pressed && canConfirmCheckOut && styles.pressed,
                  ]}
                  disabled={!canConfirmCheckOut}
                  onPress={handleConfirmCheckOut}>
                  {isCheckingOut ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalConfirmText}>Check-out</Text>
                  )}
                </Pressable>
              </View>
            </KeyboardAvoidingView>
          </Modal>
        </>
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
  },
  headerSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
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
  orderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BRAND_BLUE,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginBottom: 18,
    gap: 14,
    ...cardShadow,
  },
  orderBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderBannerBody: {
    flex: 1,
  },
  orderBannerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  orderBannerSub: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 2,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_MUTED,
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 14,
    ...cardShadow,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    gap: 12,
  },
  infoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
    flexShrink: 1,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
    textAlign: 'right',
    flexShrink: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    gap: 10,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  actionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionCount: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 999,
    padding: 3,
    marginBottom: 12,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    ...cardShadow,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  segmentTextActive: {
    color: TEXT_DARK,
    fontWeight: '700',
  },
  emptyProducts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
  },
  emptyProductsText: {
    fontSize: 14,
    color: TEXT_MUTED,
    flex: 1,
  },
  purchasedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  purchasedInfo: {
    flex: 1,
    gap: 3,
  },
  purchasedName: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  purchasedMeta: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: SCREEN_BG,
  },
  checkoutBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
  },
  checkoutText: {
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
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 32 : 20,
  },
  modalGrabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalHeaderSpacer: {
    width: 34,
  },
  modalHeaderCenter: {
    flex: 1,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  durationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
    ...cardShadow,
  },
  durationLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  durationLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  durationValue: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_DARK,
    fontVariant: ['tabular-nums'],
  },
  modalSectionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_MUTED,
    marginBottom: 8,
  },
  requiredMark: {
    color: '#DC2626',
  },
  resultCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    marginBottom: 14,
    ...cardShadow,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  resultText: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  resultTextSelected: {
    color: BRAND_BLUE,
    fontWeight: '600',
  },
  noteInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    minHeight: 92,
    fontSize: 15,
    color: TEXT_DARK,
    ...cardShadow,
  },
  charCounter: {
    alignSelf: 'flex-end',
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 6,
    marginBottom: 14,
  },
  modalConfirmBtn: {
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmBtnDisabled: {
    backgroundColor: '#93C5FD',
  },
  modalConfirmText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
