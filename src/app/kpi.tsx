import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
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
import { queryKeys } from '@/lib/query-keys';
import { fetchOverview } from '@/services/overview';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

type KpiPeriod = 'month' | 'quarter' | 'year';

const PERIOD_TABS: { key: KpiPeriod; label: string }[] = [
  { key: 'month', label: 'Tháng' },
  { key: 'quarter', label: 'Quý' },
  { key: 'year', label: 'Năm' },
];

function formatDateVi(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) {
    return isoDate;
  }
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function KpiScreen() {
  const { session, user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentQuarter = Math.floor(now.getMonth() / 3) + 1;

  const [period, setPeriod] = useState<KpiPeriod>('month');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedQuarter, setSelectedQuarter] = useState(currentQuarter);

  const [isRefreshing, setIsRefreshing] = useState(false);

  const kpiQuery = useQuery({
    queryKey: [
      ...queryKeys.overview.all,
      period,
      selectedYear,
      period === 'month' ? selectedMonth : null,
      period === 'quarter' ? selectedQuarter : null,
    ],
    queryFn: () =>
      fetchOverview(accessToken!, {
        period,
        year: selectedYear,
        month: period === 'month' ? selectedMonth : undefined,
        quarter: period === 'quarter' ? selectedQuarter : undefined,
      }),
    enabled: Boolean(accessToken),
  });

  const overview = kpiQuery.data ?? null;
  const isLoading = kpiQuery.isPending && Boolean(accessToken);
  const errorMessage =
    kpiQuery.error instanceof Error
      ? kpiQuery.error.message
      : kpiQuery.isError
        ? 'Không thể tải dữ liệu KPI.'
        : null;

  const loadKpi = useCallback(async () => {
    if (!accessToken) {
      setIsRefreshing(false);
      return;
    }
    try {
      await kpiQuery.refetch();
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken, kpiQuery]);

  const isAtLatestPeriod =
    period === 'month'
      ? selectedYear > currentYear ||
        (selectedYear === currentYear && selectedMonth >= currentMonth)
      : period === 'quarter'
        ? selectedYear > currentYear ||
          (selectedYear === currentYear && selectedQuarter >= currentQuarter)
        : selectedYear >= currentYear;

  const shiftPeriod = (delta: -1 | 1) => {
    if (delta === 1 && isAtLatestPeriod) {
      return;
    }

    if (period === 'month') {
      let nextMonth = selectedMonth + delta;
      let nextYear = selectedYear;
      if (nextMonth < 1) {
        nextMonth = 12;
        nextYear -= 1;
      } else if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
      setSelectedMonth(nextMonth);
      setSelectedYear(nextYear);
      return;
    }

    if (period === 'quarter') {
      let nextQuarter = selectedQuarter + delta;
      let nextYear = selectedYear;
      if (nextQuarter < 1) {
        nextQuarter = 4;
        nextYear -= 1;
      } else if (nextQuarter > 4) {
        nextQuarter = 1;
        nextYear += 1;
      }
      setSelectedQuarter(nextQuarter);
      setSelectedYear(nextYear);
      return;
    }

    setSelectedYear((prev) => prev + delta);
  };

  const handleSelectPeriodTab = (nextPeriod: KpiPeriod) => {
    if (nextPeriod === period) return;
    setPeriod(nextPeriod);
  };

  const periodTitle =
    period === 'month'
      ? `Tháng ${selectedMonth}/${selectedYear}`
      : period === 'quarter'
        ? `Quý ${selectedQuarter}/${selectedYear}`
        : `Năm ${selectedYear}`;

  const periodRangeText = overview?.performance.period
    ? `${formatDateVi(overview.performance.period.from)} - ${formatDateVi(overview.performance.period.to)}`
    : '';

  const revenue = overview?.performance.revenue ?? 0;
  const kpiTarget = period === 'month' ? (overview?.monthly.kpi.target ?? null) : null;
  const kpiPercent =
    period === 'month' ? (overview?.monthly.kpi.achievedPercent ?? null) : null;
  const clampedPercent = Math.min(100, Math.max(0, kpiPercent ?? 0));

  const pointsDone = overview?.performance.pointsDone ?? 0;
  const pointsTotal = overview?.performance.pointsTotal ?? 0;
  const validPercent =
    pointsTotal > 0 ? Math.round((pointsDone / pointsTotal) * 100) : 0;

  const displayName = user?.fullName?.trim() || 'Nhân viên';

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
            <Text style={styles.headerTitle}>KPI của tôi</Text>
            <Text style={styles.headerSubtitle}>{displayName}</Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.segmentedTrack}>
          {PERIOD_TABS.map((tab) => {
            const active = period === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[styles.segmentedItem, active && styles.segmentedItemActive]}
                onPress={() => handleSelectPeriodTab(tab.key)}>
                <Text
                  style={[
                    styles.segmentedLabel,
                    active && styles.segmentedLabelActive,
                  ]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.periodStepperRow}>
          <Pressable
            style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
            onPress={() => shiftPeriod(-1)}
            accessibilityRole="button"
            accessibilityLabel="Kỳ trước">
            <Ionicons name="chevron-back" size={18} color={BRAND_BLUE} />
          </Pressable>

          <View style={styles.periodCenter}>
            <Text style={styles.periodTitle}>{periodTitle}</Text>
            {periodRangeText.length > 0 && (
              <Text style={styles.periodRange}>{periodRangeText}</Text>
            )}
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.stepButton,
              isAtLatestPeriod && styles.stepButtonDisabled,
              pressed && !isAtLatestPeriod && styles.pressed,
            ]}
            disabled={isAtLatestPeriod}
            onPress={() => shiftPeriod(1)}
            accessibilityRole="button"
            accessibilityLabel="Kỳ sau">
            <Ionicons
              name="chevron-forward"
              size={18}
              color={isAtLatestPeriod ? '#CBD5E1' : BRAND_BLUE}
            />
          </Pressable>
        </View>
      </SafeAreaView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              loadKpi();
            }}
            tintColor={BRAND_BLUE}
          />
        }
        showsVerticalScrollIndicator={false}>
        {isLoading && !overview ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
          </View>
        ) : errorMessage && !overview ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={38} color="#DC2626" />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable style={styles.retryButton} onPress={loadKpi}>
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {errorMessage && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            )}

            {/* Doanh thu thuần */}
            <View style={styles.card}>
              <Text style={styles.cardLabel}>Doanh thu thuần</Text>
              <Text style={styles.revenueValue}>{formatVnd(revenue)}</Text>

              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${clampedPercent}%` }]} />
              </View>

              <View style={styles.targetRow}>
                <Text style={styles.targetText}>
                  {kpiTarget !== null
                    ? `Mục tiêu ${formatVnd(kpiTarget)}`
                    : 'Chưa đặt mục tiêu'}
                </Text>
                <Text style={styles.percentText}>
                  {kpiPercent !== null ? `${kpiPercent}%` : '—'}
                </Text>
              </View>
            </View>

            {/* Doanh thu */}
            <Text style={styles.sectionTitle}>Doanh thu</Text>
            <View style={styles.groupedCard}>
              <View style={styles.metricRow}>
                <View style={styles.metricLeft}>
                  <View style={[styles.metricIconBox, { backgroundColor: '#10B981' }]}>
                    <Ionicons name="cart" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.metricLabel}>Doanh thu bán hàng</Text>
                </View>
                <Text style={styles.metricValue}>{formatVnd(revenue)}</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.metricRow}>
                <View style={styles.metricLeft}>
                  <View style={[styles.metricIconBox, { backgroundColor: '#EF4444' }]}>
                    <Ionicons name="return-down-back" size={16} color="#FFFFFF" />
                  </View>
                  <View>
                    <Text style={styles.metricLabel}>Giá trị trả</Text>
                    <Text style={styles.metricSub}>0 phiếu</Text>
                  </View>
                </View>
                <Text style={[styles.metricValue, { color: '#EF4444' }]}>- 0đ</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.metricRow}>
                <View style={styles.metricLeft}>
                  <View style={[styles.metricIconBox, { backgroundColor: '#94A3B8' }]}>
                    <Ionicons name="receipt" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.metricLabel}>Không tính doanh thu</Text>
                </View>
                <Text style={styles.metricValue}>- 0đ</Text>
              </View>
            </View>

            {/* Hoạt động */}
            <Text style={styles.sectionTitle}>Hoạt động</Text>
            <View style={styles.groupedCard}>
              <View style={styles.metricRow}>
                <View style={styles.metricLeft}>
                  <View style={[styles.metricIconBox, { backgroundColor: BRAND_BLUE }]}>
                    <Ionicons name="location" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.metricLabel}>Lượt ghé</Text>
                </View>
                <Text style={styles.metricValue}>
                  {pointsDone}/{pointsTotal}
                </Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.metricRow}>
                <View style={styles.metricLeft}>
                  <View style={[styles.metricIconBox, { backgroundColor: '#10B981' }]}>
                    <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                  </View>
                  <View>
                    <Text style={styles.metricLabel}>Check-in hợp lệ</Text>
                    <Text style={styles.metricSub}>{validPercent}% lượt ghé</Text>
                  </View>
                </View>
                <Text style={[styles.metricValue, { color: '#10B981' }]}>
                  {pointsDone}
                </Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.metricRow}>
                <View style={styles.metricLeft}>
                  <View style={[styles.metricIconBox, { backgroundColor: '#6366F1' }]}>
                    <Ionicons name="people" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.metricLabel}>Khách mới</Text>
                </View>
                <Text style={styles.metricValue}>
                  {overview?.monthly.newCustomers ?? 0}
                </Text>
              </View>
            </View>
          </>
        )}
      </ScrollView>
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
    paddingBottom: 8,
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
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#EAECEF',
    borderRadius: 22,
    padding: 3,
    marginBottom: 14,
  },
  segmentedItem: {
    flex: 1,
    paddingVertical: 8,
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
  periodStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  stepButtonDisabled: {
    backgroundColor: '#F1F5F9',
    elevation: 0,
    shadowOpacity: 0,
  },
  periodCenter: {
    alignItems: 'center',
  },
  periodTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  periodRange: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
    ...cardShadow,
  },
  cardLabel: {
    fontSize: 15,
    color: '#4B5563',
    fontWeight: '500',
    marginBottom: 8,
  },
  revenueValue: {
    fontSize: 30,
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
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  targetText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  percentText: {
    fontSize: 13,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  groupedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 18,
    ...cardShadow,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  metricLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  metricIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  metricSub: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  centerState: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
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
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  errorBannerText: {
    color: '#DC2626',
    fontSize: 13,
  },
  pressed: {
    opacity: 0.8,
  },
});
