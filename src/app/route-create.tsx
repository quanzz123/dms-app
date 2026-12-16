import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import { fetchCustomers } from '@/services/customers';
import {
  createRoute,
  updateRoute,
} from '@/services/routes';
import {
  CustomerItem,
  RouteDetail,
  RouteItem,
  RouteRecurrence,
  RouteScheduleType,
} from '@/types';

const BRAND_BLUE = '#0068B7';
const LIGHT_BLUE_BG = '#E5F1FB';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const PAGE_SIZE = 20;

const WEEKDAYS = [
  { value: 1, label: 'T2' },
  { value: 2, label: 'T3' },
  { value: 3, label: 'T4' },
  { value: 4, label: 'T5' },
  { value: 5, label: 'T6' },
  { value: 6, label: 'T7' },
  { value: 7, label: 'CN' },
] as const;

const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function getTodayFormatted(): { display: string; iso: string } {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return {
    display: `${dd}/${mm}/${yyyy}`,
    iso: `${yyyy}-${mm}-${dd}`,
  };
}

function toIsoDate(ddmmyyyy: string): string | undefined {
  const parts = ddmmyyyy.trim().split('/');
  if (parts.length !== 3) return undefined;
  const [dd, mm, yyyy] = parts;
  if (!dd || !mm || !yyyy || yyyy.length !== 4) return undefined;
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

function toDisplayDate(iso: string | null): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return '';
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function RouteCreateScreen() {
  const { editData } = useLocalSearchParams<{ editData?: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;

  const editRoute = useMemo<RouteDetail | null>(() => {
    if (!editData) return null;
    try {
      return JSON.parse(editData) as RouteDetail;
    } catch {
      return null;
    }
  }, [editData]);

  const isEditMode = editRoute !== null;
  const [step, setStep] = useState<1 | 2 | 3>(isEditMode ? 3 : 1);

  // Step 1: Customer picker
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCustomers, setSelectedCustomers] = useState<CustomerItem[]>(() =>
    (editRoute?.stops ?? []).map((s) => ({
      posCustomerId: s.posCustomerId,
      code: s.customer?.code ?? '',
      fullName: s.customer?.fullName ?? `Khách hàng #${s.posCustomerId}`,
      phoneNumber: s.customer?.phoneNumber ?? null,
      address: s.customer?.fullAddress ?? null,
      ward: null,
      district: null,
      province: null,
      fullAddress: s.customer?.fullAddress ?? null,
      avatarUrl: null,
      status: s.customer?.status ?? 'active',
      debt: s.customer?.debt ?? 0,
      location: s.customer?.location ?? null,
      onBehalfOf: null,
    })),
  );

  // Step 3: Route details
  const today = getTodayFormatted();
  const [routeName, setRouteName] = useState(editRoute?.name ?? '');
  const [scheduleType, setScheduleType] = useState<RouteScheduleType>(
    editRoute?.scheduleType ?? 'recurring',
  );
  const [recurrence, setRecurrence] = useState<RouteRecurrence>(
    editRoute?.recurrence ?? 'weekly',
  );
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>(
    editRoute?.weekdays && editRoute.weekdays.length > 0 ? editRoute.weekdays : [1],
  );
  const [selectedMonthDays, setSelectedMonthDays] = useState<number[]>(
    editRoute?.monthDays && editRoute.monthDays.length > 0 ? editRoute.monthDays : [1],
  );
  const [startsOnDisplay, setStartsOnDisplay] = useState(
    editRoute?.startsOn ? toDisplayDate(editRoute.startsOn) : today.display,
  );
  const [endsOnDisplay, setEndsOnDisplay] = useState(
    editRoute?.endsOn ? toDisplayDate(editRoute.endsOn) : '',
  );
  const [createdRoute, setCreatedRoute] = useState<RouteItem | null>(null);

  // Date input modal
  const [dateModalTarget, setDateModalTarget] = useState<'start' | 'end' | null>(null);
  const [dateDraft, setDateDraft] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const customersQuery = useInfiniteQuery({
    queryKey: [
      ...queryKeys.customers.list({ search: debouncedSearch || undefined }),
      { mine: true },
    ],
    queryFn: ({ pageParam }) =>
      fetchCustomers(accessToken!, {
        mine: true,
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

  const customers = useMemo(
    () => customersQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [customersQuery.data],
  );
  const customersLoading = customersQuery.isPending && Boolean(accessToken);
  const loadingMore = customersQuery.isFetchingNextPage;
  const customersError =
    customersQuery.error instanceof Error
      ? customersQuery.error.message
      : customersQuery.isError
        ? 'Không thể tải danh sách khách hàng.'
        : null;

  const toggleCustomer = (customer: CustomerItem) => {
    setSelectedCustomers((prev) => {
      const exists = prev.some((c) => c.posCustomerId === customer.posCustomerId);
      if (exists) {
        return prev.filter((c) => c.posCustomerId !== customer.posCustomerId);
      }
      return [...prev, customer];
    });
  };

  const moveStop = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= selectedCustomers.length) {
      return;
    }
    setSelectedCustomers((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  const toggleWeekday = (day: number) => {
    setSelectedWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const toggleMonthDay = (day: number) => {
    setSelectedMonthDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleBack = () => {
    if (step === 3) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(1);
      return;
    }
    router.back();
  };

  const hasValidSchedule =
    scheduleType === 'custom' ||
    (recurrence === 'monthly'
      ? selectedMonthDays.length > 0
      : selectedWeekdays.length > 0);

  const saveRouteMutation = useMutation({
    mutationFn: () => {
      const startsOnIso = toIsoDate(startsOnDisplay) ?? today.iso;
      const endsOnIso = endsOnDisplay ? toIsoDate(endsOnDisplay) : undefined;
      const payload = {
        name: routeName.trim(),
        customerIds: selectedCustomers.map((c) => c.posCustomerId),
        scheduleType,
        recurrence: scheduleType === 'recurring' ? recurrence : undefined,
        weekdays:
          scheduleType === 'recurring' && recurrence !== 'monthly'
            ? selectedWeekdays
            : undefined,
        monthDays:
          scheduleType === 'recurring' && recurrence === 'monthly'
            ? selectedMonthDays
            : undefined,
        startsOn: scheduleType === 'recurring' ? startsOnIso : undefined,
        endsOn: scheduleType === 'recurring' ? endsOnIso : undefined,
      };

      return isEditMode
        ? updateRoute(accessToken!, editRoute.id, payload)
        : createRoute(accessToken!, payload);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routes.all });
      setCreatedRoute(saved);
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể tạo tuyến',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isSaving = saveRouteMutation.isPending;

  const canSave =
    routeName.trim().length > 0 &&
    selectedCustomers.length > 0 &&
    hasValidSchedule &&
    !isSaving;

  const handleSaveRoute = () => {
    if (!canSave || !accessToken) return;
    saveRouteMutation.mutate();
  };

  const stepSubtitle =
    step === 1
      ? 'Bước 1/3 · Chọn khách'
      : step === 2
        ? 'Bước 2/3 · Sắp xếp'
        : 'Bước 3/3 · Hoàn tất';

  const summaryPreview =
    selectedCustomers.length > 0
      ? selectedCustomers.map((c) => c.fullName).join(' → ')
      : '';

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
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Quay lại">
            <Ionicons name="chevron-back" size={22} color={BRAND_BLUE} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>
              {isEditMode ? 'Sửa tuyến' : 'Tạo tuyến'}
            </Text>
            <Text style={styles.headerSubtitle}>{stepSubtitle}</Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>

        {step === 1 && (
          <View style={styles.searchPill}>
            <Ionicons name="search-outline" size={19} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Tên khách, địa chỉ"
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
        )}
      </SafeAreaView>

      {/* STEP 1: SELECT CUSTOMERS */}
      {step === 1 && (
        <>
          <View style={styles.listContainer}>
            {customersLoading ? (
              <View style={styles.centerState}>
                <ActivityIndicator size="large" color={BRAND_BLUE} />
                <Text style={styles.stateText}>Đang tải khách hàng...</Text>
              </View>
            ) : customersError && customers.length === 0 ? (
              <View style={styles.centerState}>
                <Text style={styles.errorText}>{customersError}</Text>
                <Pressable
                  style={styles.retryBtn}
                  onPress={() => void customersQuery.refetch()}>
                  <Text style={styles.retryText}>Thử lại</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.listCard}>
                <FlatList
                  data={customers}
                  keyExtractor={(item) => String(item.posCustomerId)}
                  ItemSeparatorComponent={() => <View style={styles.divider} />}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.flatListContent}
                  onEndReached={() => {
                    if (!customersLoading && !loadingMore && customersQuery.hasNextPage) {
                      void customersQuery.fetchNextPage();
                    }
                  }}
                  onEndReachedThreshold={0.4}
                  renderItem={({ item }) => {
                    const checked = selectedCustomers.some(
                      (c) => c.posCustomerId === item.posCustomerId,
                    );
                    return (
                      <Pressable
                        style={styles.customerRow}
                        onPress={() => toggleCustomer(item)}>
                        <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                          {checked && (
                            <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                          )}
                        </View>
                        <View style={styles.customerInfo}>
                          <Text style={styles.customerName}>{item.fullName}</Text>
                          <Text style={styles.customerAddress} numberOfLines={2}>
                            {item.fullAddress ?? item.address ?? 'Chưa có địa chỉ'}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  }}
                  ListEmptyComponent={
                    <View style={styles.centerState}>
                      <Text style={styles.stateText}>Không tìm thấy khách hàng.</Text>
                    </View>
                  }
                  ListFooterComponent={
                    loadingMore ? (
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
              style={({ pressed }) => [
                styles.primaryBtn,
                selectedCustomers.length === 0 && styles.primaryBtnDisabled,
                pressed && selectedCustomers.length > 0 && styles.pressed,
              ]}
              disabled={selectedCustomers.length === 0}
              onPress={() => setStep(2)}>
              <Text style={styles.primaryBtnText}>
                Tiếp tục · {selectedCustomers.length} khách
              </Text>
            </Pressable>
          </SafeAreaView>
        </>
      )}

      {/* STEP 2: REORDER STOPS */}
      {step === 2 && (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            <View style={styles.stopsCard}>
              {selectedCustomers.map((customer, index) => {
                const isFirst = index === 0;
                const isLast = index === selectedCustomers.length - 1;
                return (
                  <React.Fragment key={customer.posCustomerId}>
                    {index > 0 && <View style={styles.divider} />}
                    <View style={styles.stopRow}>
                      <View style={styles.stopNumberCol}>
                        <View style={styles.stopBadge}>
                          <Text style={styles.stopBadgeText}>{index + 1}</Text>
                        </View>
                        {!isLast && <View style={styles.stopConnector} />}
                      </View>

                      <View style={styles.stopInfo}>
                        <Text style={styles.customerName}>{customer.fullName}</Text>
                        <Text style={styles.customerAddress} numberOfLines={2}>
                          {customer.fullAddress ?? customer.address ?? 'Chưa có địa chỉ'}
                        </Text>
                      </View>

                      <View style={styles.reorderActions}>
                        <Pressable
                          style={[styles.reorderBtn, isFirst && styles.reorderBtnDisabled]}
                          disabled={isFirst}
                          onPress={() => moveStop(index, -1)}
                          hitSlop={6}>
                          <Ionicons
                            name="chevron-up"
                            size={18}
                            color={isFirst ? '#CBD5E1' : BRAND_BLUE}
                          />
                        </Pressable>
                        <Pressable
                          style={[styles.reorderBtn, isLast && styles.reorderBtnDisabled]}
                          disabled={isLast}
                          onPress={() => moveStop(index, 1)}
                          hitSlop={6}>
                          <Ionicons
                            name="chevron-down"
                            size={18}
                            color={isLast ? '#CBD5E1' : BRAND_BLUE}
                          />
                        </Pressable>
                      </View>
                    </View>
                  </React.Fragment>
                );
              })}
            </View>
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <Pressable
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              onPress={() => setStep(3)}>
              <Text style={styles.primaryBtnText}>
                Tiếp tục · {selectedCustomers.length} điểm ghé
              </Text>
            </Pressable>
          </SafeAreaView>
        </>
      )}

      {/* STEP 3: ROUTE NAME & SCHEDULE */}
      {step === 3 && (
        <KeyboardAvoidingView
          style={styles.keyboardFlex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* Summary Card */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryLeft}>
                <View style={styles.summaryIconBox}>
                  <Ionicons name="git-branch" size={19} color="#FFFFFF" />
                </View>
                <View style={styles.summaryTextCol}>
                  <Text style={styles.summaryTitle}>
                    {selectedCustomers.length} điểm ghé
                  </Text>
                  <Text style={styles.summarySub} numberOfLines={1}>
                    {summaryPreview}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setStep(1)} hitSlop={8}>
                <Text style={styles.editLink}>Sửa</Text>
              </Pressable>
            </View>

            {/* Tên tuyến * */}
            <Text style={styles.fieldLabel}>
              Tên tuyến <Text style={styles.requiredMark}>*</Text>
            </Text>
            <TextInput
              style={styles.textInput}
              placeholder="Nhập tên tuyến"
              placeholderTextColor="#9CA3AF"
              value={routeName}
              onChangeText={setRouteName}
            />

            {/* Lịch đi tuyến */}
            <Text style={styles.fieldLabel}>Lịch đi tuyến</Text>
            <View style={styles.segmentedTrack}>
              {(
                [
                  { key: 'recurring', label: 'Định kỳ' },
                  { key: 'custom', label: 'Tuỳ chọn' },
                ] as const
              ).map((opt) => {
                const active = scheduleType === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    style={[styles.segmentedItem, active && styles.segmentedItemActive]}
                    onPress={() => setScheduleType(opt.key)}>
                    <Text
                      style={[
                        styles.segmentedLabel,
                        active && styles.segmentedLabelActive,
                      ]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {scheduleType === 'custom' ? (
              <View style={styles.infoBox}>
                <Ionicons name="information-circle-outline" size={20} color={BRAND_BLUE} />
                <View style={styles.infoBoxTextCol}>
                  <Text style={styles.infoBoxTitle}>Tuyến không có lịch cố định</Text>
                  <Text style={styles.infoBoxSub}>
                    Tuyến sẽ không tự hiện ở Hôm nay. Khi cần, mở danh sách tuyến và bấm{' '}
                    <Text style={{ fontWeight: '700' }}>Đi tuyến</Text>.
                  </Text>
                </View>
              </View>
            ) : (
              <>
                <Text style={styles.fieldLabel}>Tần suất</Text>
                <View style={styles.segmentedTrack}>
                  {(
                    [
                      { key: 'weekly', label: 'Hàng tuần' },
                      { key: 'biweekly', label: '2 tuần/lần' },
                      { key: 'monthly', label: 'Hàng tháng' },
                    ] as const
                  ).map((opt) => {
                    const active = recurrence === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        style={[styles.segmentedItem, active && styles.segmentedItemActive]}
                        onPress={() => setRecurrence(opt.key)}>
                        <Text
                          style={[
                            styles.segmentedLabel,
                            active && styles.segmentedLabelActive,
                          ]}
                          numberOfLines={1}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {recurrence === 'monthly' ? (
                  <>
                    <Text style={styles.fieldLabel}>Ngày trong tháng</Text>
                    <View style={styles.monthDaysGrid}>
                      {MONTH_DAYS.map((day) => {
                        const selected = selectedMonthDays.includes(day);
                        return (
                          <Pressable
                            key={day}
                            style={[
                              styles.monthDayCircle,
                              selected && styles.dayCircleSelected,
                            ]}
                            onPress={() => toggleMonthDay(day)}>
                            <Text
                              style={[
                                styles.dayCircleText,
                                selected && styles.dayCircleTextSelected,
                              ]}>
                              {day}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={styles.fieldLabel}>Ngày đi</Text>
                    <View style={styles.weekdaysRow}>
                      {WEEKDAYS.map((wd) => {
                        const selected = selectedWeekdays.includes(wd.value);
                        return (
                          <Pressable
                            key={wd.value}
                            style={[
                              styles.weekdayCircle,
                              selected && styles.dayCircleSelected,
                            ]}
                            onPress={() => toggleWeekday(wd.value)}>
                            <Text
                              style={[
                                styles.dayCircleText,
                                selected && styles.dayCircleTextSelected,
                              ]}>
                              {wd.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}

                <View style={styles.datesCard}>
                  <Pressable
                    style={styles.dateRow}
                    onPress={() => {
                      setDateDraft(startsOnDisplay);
                      setDateModalTarget('start');
                    }}>
                    <Text style={styles.dateLabel}>Bắt đầu từ</Text>
                    <View style={styles.dateRight}>
                      <Text style={styles.dateValue}>{startsOnDisplay}</Text>
                      <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                    </View>
                  </Pressable>

                  <View style={styles.divider} />

                  <Pressable
                    style={styles.dateRow}
                    onPress={() => {
                      setDateDraft(endsOnDisplay);
                      setDateModalTarget('end');
                    }}>
                    <Text style={styles.dateLabel}>Kết thúc</Text>
                    <View style={styles.dateRight}>
                      <Text
                        style={[
                          styles.dateValue,
                          !endsOnDisplay && styles.dateMutedValue,
                        ]}>
                        {endsOnDisplay || 'Không giới hạn'}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                    </View>
                  </Pressable>
                </View>
              </>
            )}
          </ScrollView>

          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <Pressable
              style={({ pressed }) => [
                styles.primaryBtn,
                !canSave && styles.primaryBtnDisabled,
                pressed && canSave && styles.pressed,
              ]}
              disabled={!canSave}
              onPress={handleSaveRoute}>
              {isSaving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Lưu tuyến</Text>
              )}
            </Pressable>
          </SafeAreaView>
        </KeyboardAvoidingView>
      )}

      {/* Success Popup Modal */}
      <Modal
        visible={createdRoute !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setCreatedRoute(null);
          router.back();
        }}>
        <View style={styles.modalBackdrop}>
          <View style={styles.successDialog}>
            <View style={styles.successIconCircle}>
              <Ionicons name="map" size={38} color={BRAND_BLUE} />
              <View style={styles.successCheckBadge}>
                <Ionicons name="checkmark" size={14} color="#FFFFFF" />
              </View>
            </View>

            <Text style={styles.successTitle}>
              {isEditMode ? 'Cập nhật tuyến thành công!' : 'Tạo tuyến thành công!'}
            </Text>
            <Text style={styles.successSubtitle}>
              Tuyến &ldquo;{createdRoute?.name}&rdquo; ({createdRoute?.customerCount ?? 0} điểm ghé) đã được lưu vào danh sách tuyến của bạn.
            </Text>

            <Pressable
              style={({ pressed }) => [styles.successCtaBtn, pressed && styles.pressed]}
              onPress={() => {
                setCreatedRoute(null);
                router.back();
              }}>
              <Text style={styles.successCtaText}>
                {isEditMode ? 'Quay lại chi tiết' : 'Xem danh sách tuyến'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Date Input Modal */}
      <Modal
        visible={dateModalTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDateModalTarget(null)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setDateModalTarget(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>
              {dateModalTarget === 'start' ? 'Ngày bắt đầu' : 'Ngày kết thúc'}
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="dd/mm/yyyy"
              placeholderTextColor="#9CA3AF"
              value={dateDraft}
              onChangeText={setDateDraft}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
            />
            <View style={styles.modalActions}>
              {dateModalTarget === 'end' && (
                <Pressable
                  style={styles.modalClearBtn}
                  onPress={() => {
                    setEndsOnDisplay('');
                    setDateModalTarget(null);
                  }}>
                  <Text style={styles.modalClearText}>Không giới hạn</Text>
                </Pressable>
              )}
              <Pressable
                style={styles.modalConfirmBtn}
                onPress={() => {
                  const trimmed = dateDraft.trim();
                  if (dateModalTarget === 'start') {
                    if (toIsoDate(trimmed)) {
                      setStartsOnDisplay(trimmed);
                    }
                  } else if (!trimmed) {
                    setEndsOnDisplay('');
                  } else if (toIsoDate(trimmed)) {
                    setEndsOnDisplay(trimmed);
                  } else {
                    Alert.alert('Sai định dạng', 'Vui lòng nhập theo dạng dd/mm/yyyy.');
                    return;
                  }
                  setDateModalTarget(null);
                }}>
                <Text style={styles.modalConfirmText}>Xong</Text>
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
    marginBottom: 12,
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
    ...cardShadow,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: TEXT_DARK,
    paddingVertical: 8,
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
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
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
  customerInfo: {
    flex: 1,
    gap: 3,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  customerAddress: {
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  keyboardFlex: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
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
  stopNumberCol: {
    alignItems: 'center',
  },
  stopBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#94A3B8',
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
    height: 16,
    backgroundColor: '#E2E8F0',
    marginTop: 4,
  },
  stopInfo: {
    flex: 1,
    gap: 3,
  },
  reorderActions: {
    flexDirection: 'row',
    gap: 4,
  },
  reorderBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: LIGHT_BLUE_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reorderBtnDisabled: {
    backgroundColor: '#F1F5F9',
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 18,
    gap: 10,
    ...cardShadow,
  },
  summaryLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTextCol: {
    flex: 1,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  summarySub: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  editLink: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  requiredMark: {
    color: '#DC2626',
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    height: 50,
    paddingHorizontal: 16,
    fontSize: 15,
    color: TEXT_DARK,
    marginBottom: 16,
    ...cardShadow,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#EAECEF',
    borderRadius: 22,
    padding: 3,
    marginBottom: 16,
  },
  segmentedItem: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 19,
    alignItems: 'center',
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
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  infoBoxTextCol: {
    flex: 1,
    gap: 4,
  },
  infoBoxTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  infoBoxSub: {
    fontSize: 13,
    color: '#1E40AF',
    lineHeight: 19,
  },
  weekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  weekdayCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  monthDaysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  monthDayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  dayCircleSelected: {
    backgroundColor: BRAND_BLUE,
  },
  dayCircleText: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  dayCircleTextSelected: {
    color: '#FFFFFF',
  },
  datesCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    ...cardShadow,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
  },
  dateLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  dateRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dateValue: {
    fontSize: 15,
    color: TEXT_DARK,
  },
  dateMutedValue: {
    color: TEXT_MUTED,
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: SCREEN_BG,
  },
  primaryBtn: {
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: {
    backgroundColor: '#93C5FD',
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
  retryBtn: {
    backgroundColor: BRAND_BLUE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryText: {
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
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    gap: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalInput: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    height: 46,
    paddingHorizontal: 14,
    fontSize: 15,
    color: TEXT_DARK,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  modalClearBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalClearText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  modalConfirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  successDialog: {
    width: '100%',
    maxWidth: 340,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    ...cardShadow,
  },
  successIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  successCheckBadge: {
    position: 'absolute',
    top: 2,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  successTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
    marginBottom: 8,
  },
  successSubtitle: {
    fontSize: 15,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 22,
  },
  successCtaBtn: {
    width: '100%',
    height: 48,
    borderRadius: 24,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successCtaText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
