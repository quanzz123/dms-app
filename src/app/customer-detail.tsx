import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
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

import { AddCustomerNoteModal } from '@/components/add-customer-note-modal';
import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchCustomerDetail,
  fetchCustomerNotes,
  fetchCustomerOverdueDebt,
} from '@/services/customers';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

export default function CustomerDetailScreen() {
  const { posCustomerId } = useLocalSearchParams<{ posCustomerId?: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;
  const numericCustomerId = posCustomerId ? Number(posCustomerId) : NaN;

  const [isAddNoteVisible, setIsAddNoteVisible] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const currentMonth = new Date().getMonth() + 1;

  const detailQuery = useQuery({
    queryKey: queryKeys.customers.detail(numericCustomerId),
    queryFn: () => fetchCustomerDetail(accessToken!, posCustomerId!),
    enabled: Boolean(accessToken && posCustomerId),
  });

  const overdueDebtQuery = useQuery({
    queryKey: [...queryKeys.customers.detail(numericCustomerId), 'overdueDebt'],
    queryFn: () => fetchCustomerOverdueDebt(accessToken!, posCustomerId!),
    enabled: Boolean(accessToken && posCustomerId),
  });

  const notesQuery = useQuery({
    queryKey: [...queryKeys.customers.notes(numericCustomerId), 'preview'],
    queryFn: () => fetchCustomerNotes(accessToken!, posCustomerId!, { limit: 3, offset: 0 }),
    enabled: Boolean(accessToken && posCustomerId),
  });

  useRefreshOnFocus(detailQuery.refetch);
  useRefreshOnFocus(overdueDebtQuery.refetch);
  useRefreshOnFocus(notesQuery.refetch);

  const customer = detailQuery.data ?? null;
  const overdueDebt = overdueDebtQuery.data ?? null;
  const notes = notesQuery.data?.items ?? [];
  const notesTotal = notesQuery.data?.meta.total ?? 0;
  const isLoading = detailQuery.isPending && Boolean(accessToken && posCustomerId);
  const errorMessage = !posCustomerId
    ? 'Thiếu mã khách hàng.'
    : detailQuery.error instanceof Error
      ? detailQuery.error.message
      : detailQuery.isError
        ? 'Không thể tải chi tiết khách hàng.'
        : null;

  const loadCustomer = useCallback(async () => {
    if (!accessToken || !posCustomerId) {
      setIsRefreshing(false);
      return;
    }
    try {
      await Promise.all([
        detailQuery.refetch(),
        overdueDebtQuery.refetch(),
        notesQuery.refetch(),
      ]);
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken, posCustomerId, detailQuery, overdueDebtQuery, notesQuery]);

  const handleCall = async () => {
    const phone = customer?.phoneNumber?.trim();
    if (!phone) {
      Alert.alert('Chưa có số điện thoại', 'Khách hàng này chưa cập nhật số điện thoại.');
      return;
    }
    const url = `tel:${phone}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Không thể gọi', `Số điện thoại: ${phone}`);
    }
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
            style={({ pressed }) => [styles.circleButton, pressed && styles.pressed]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Quay lại">
            <Ionicons name="chevron-back" size={22} color={BRAND_BLUE} />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {customer?.fullName ?? 'Chi tiết khách hàng'}
            </Text>
            {customer?.code && (
              <Text style={styles.headerCode}>{customer.code}</Text>
            )}
          </View>

          <Pressable
            style={({ pressed }) => [styles.circleButton, pressed && styles.pressed]}
            onPress={handleCall}
            accessibilityRole="button"
            accessibilityLabel="Gọi điện">
            <Ionicons name="call-outline" size={20} color={BRAND_BLUE} />
          </Pressable>
        </View>
      </SafeAreaView>

      {isLoading && !customer ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
          <Text style={styles.stateText}>Đang tải thông tin khách hàng...</Text>
        </View>
      ) : errorMessage && !customer ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable style={styles.retryButton} onPress={loadCustomer}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : customer ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                loadCustomer();
              }}
              tintColor={BRAND_BLUE}
            />
          }
          showsVerticalScrollIndicator={false}>
          {/* Contact & Address Card */}
          <View style={styles.groupedCard}>
            <Pressable style={styles.contactRow} onPress={handleCall}>
              <View style={[styles.iconBox, { backgroundColor: '#10B981' }]}>
                <Ionicons name="call" size={17} color="#FFFFFF" />
              </View>
              <Text
                style={[
                  styles.phoneText,
                  !customer.phoneNumber && styles.mutedText,
                ]}>
                {customer.phoneNumber ?? 'Chưa có số điện thoại'}
              </Text>
            </Pressable>

            <View style={styles.divider} />

            <View style={styles.addressRow}>
              <View style={[styles.iconBox, { backgroundColor: '#EF4444' }]}>
                <Ionicons name="location" size={17} color="#FFFFFF" />
              </View>
              <Text style={styles.addressText}>
                {customer.fullAddress?.trim() || 'Chưa có địa chỉ'}
              </Text>
            </View>
          </View>

          {/* Công nợ hiện tại */}
          <View style={styles.debtCard}>
            <Text style={styles.debtLabel}>Công nợ hiện tại</Text>
            <Text style={styles.debtValue}>{formatVnd(customer.debt)}</Text>

            {overdueDebt &&
              (overdueDebt.totalOverdueDebt > 0 ||
                overdueDebt.overdueInvoiceCount > 0) && (
                <View style={styles.overdueBanner}>
                  <Ionicons name="alert-circle" size={16} color="#B45309" />
                  <Text style={styles.overdueText}>
                    Nợ quá hạn: {formatVnd(overdueDebt.totalOverdueDebt)} (
                    {overdueDebt.overdueInvoiceCount} hóa đơn)
                  </Text>
                </View>
              )}
          </View>

          {/* Doanh thu & ghé thăm */}
          <Text style={styles.sectionTitle}>Doanh thu &amp; ghé thăm</Text>
          <View style={styles.groupedCard}>
            <View style={styles.metricRow}>
              <View style={styles.metricLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#10B981' }]}>
                  <Ionicons name="cart" size={17} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={styles.metricLabel}>Doanh thu thuần</Text>
                  <Text style={styles.metricSub}>Tháng {currentMonth}</Text>
                </View>
              </View>
              <Text style={styles.metricValue}>0đ</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.metricRow}>
              <View style={styles.metricLeft}>
                <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                  <Ionicons name="stats-chart" size={16} color="#FFFFFF" />
                </View>
                <Text style={styles.metricLabel}>Tổng DT thuần</Text>
              </View>
              <Text style={styles.metricValue}>0đ</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.metricRow}>
              <View style={styles.metricLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                  <Ionicons name="location" size={17} color="#FFFFFF" />
                </View>
                <Text style={styles.metricLabel}>Lượt ghé</Text>
              </View>
              <Text style={styles.metricValue}>0</Text>
            </View>
          </View>

          {/* Ghi chú kinh nghiệm */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Ghi chú kinh nghiệm</Text>
            <View style={styles.sectionHeaderActions}>
              {notesTotal > 0 ? (
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/customer-notes',
                      params: {
                        posCustomerId: String(posCustomerId),
                        customerName: customer.fullName,
                      },
                    })
                  }
                  hitSlop={8}>
                  <Text style={styles.seeAllText}>Xem tất cả ({notesTotal})</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => setIsAddNoteVisible(true)} hitSlop={8}>
                <Text style={styles.addLinkText}>+ Thêm</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.simpleCard}>
            {notes.length === 0 ? (
              <Text style={styles.mutedText}>Chưa có ghi chú kinh nghiệm</Text>
            ) : (
              notes.map((item, idx) => (
                <React.Fragment key={item.id}>
                  {idx > 0 && <View style={styles.noteDivider} />}
                  <View style={styles.noteItem}>
                    {item.isPinned && (
                      <View style={styles.pinnedBadge}>
                        <Ionicons name="pin" size={11} color="#B45309" />
                        <Text style={styles.pinnedText}>Đã ghim</Text>
                      </View>
                    )}
                    <Text style={styles.noteContent}>{item.content}</Text>
                    <Text style={styles.noteAuthor}>
                      {item.author?.fullName ?? 'Nhân viên'}
                    </Text>
                  </View>
                </React.Fragment>
              ))
            )}
          </View>

          {/* Thông tin đăng nhập */}
          <Text style={styles.sectionTitle}>Thông tin đăng nhập</Text>
          <View style={styles.groupedCard}>
            <View style={styles.metricRow}>
              <View style={styles.metricLeft}>
                <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                  <Ionicons name="phone-portrait" size={17} color="#FFFFFF" />
                </View>
                <Text style={styles.metricLabel}>Lần đăng nhập</Text>
              </View>
              <Text style={styles.mutedValue}>Chưa dùng app</Text>
            </View>
          </View>
        </ScrollView>
      ) : null}

      {posCustomerId && customer ? (
        <AddCustomerNoteModal
          visible={isAddNoteVisible}
          posCustomerId={posCustomerId}
          customerName={customer.fullName}
          onClose={() => setIsAddNoteVisible(false)}
          onSuccess={() => {
            void queryClient.invalidateQueries({
              queryKey: queryKeys.customers.notes(numericCustomerId),
            });
          }}
        />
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
  circleButton: {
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
  headerCode: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  groupedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 16,
    ...cardShadow,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneText: {
    fontSize: 15,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  addressText: {
    flex: 1,
    fontSize: 15,
    color: TEXT_DARK,
    lineHeight: 22,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  debtCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
    ...cardShadow,
  },
  debtLabel: {
    fontSize: 14,
    color: TEXT_MUTED,
    marginBottom: 6,
  },
  debtValue: {
    fontSize: 30,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  overdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 12,
  },
  overdueText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#B45309',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  addLinkText: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
    marginBottom: 8,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    gap: 10,
  },
  metricLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  metricLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  metricSub: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 1,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  simpleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
    ...cardShadow,
  },
  noteItem: {
    gap: 5,
  },
  noteDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginVertical: 12,
  },
  pinnedBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pinnedText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
  },
  noteContent: {
    fontSize: 14,
    lineHeight: 20,
    color: TEXT_DARK,
  },
  noteAuthor: {
    fontSize: 12,
    color: TEXT_MUTED,
  },
  mutedText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  mutedValue: {
    fontSize: 14,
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
});
