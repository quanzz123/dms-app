import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { useOrderDetailQuery } from '@/queries';
import { SaleOrderStatus } from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

const STATUS_META: Record<
  SaleOrderStatus,
  { label: string; bg: string; text: string }
> = {
  draft: { label: 'Đơn tạm', bg: '#F1F5F9', text: '#64748B' },
  in_progress: { label: 'Đang xử lý', bg: '#E5F1FB', text: BRAND_BLUE },
  completed: { label: 'Hoàn thành', bg: '#D1FAE5', text: '#059669' },
  cancelled: { label: 'Đã hủy', bg: '#FEE2E2', text: '#DC2626' },
  undeliverable: { label: 'Không giao được', bg: '#FEF3C7', text: '#B45309' },
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

function formatSaleChannel(channel: string | null | undefined): string {
  if (!channel) return 'Kênh khác';
  const lower = channel.toLowerCase();
  if (lower === 'dms') return 'DMS';
  if (lower === 'direct') return 'Bán trực tiếp';
  if (lower === 'pos') return 'POS';
  if (lower === 'app') return 'App';
  if (lower === 'other') return 'Kênh khác';
  return channel;
}

function resolvePersonName(
  person: { id?: number; fullName?: string; name?: string } | string | null | undefined,
): string | null {
  if (!person) return null;
  if (typeof person === 'string') return person.trim() || null;
  return person.fullName?.trim() || person.name?.trim() || null;
}

export default function OrderDetailScreen() {
  const { posInvoiceId, status: paramStatus, code: paramCode } =
    useLocalSearchParams<{
      posInvoiceId?: string;
      status?: SaleOrderStatus;
      code?: string;
    }>();
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [isRefreshing, setIsRefreshing] = useState(false);

  const detailQuery = useOrderDetailQuery(posInvoiceId);

  const detail = detailQuery.data ?? null;
  const isLoading = detailQuery.isPending && Boolean(accessToken && posInvoiceId);
  const errorMessage = !posInvoiceId
    ? 'Thiếu mã đơn hàng.'
    : detailQuery.error instanceof Error
      ? detailQuery.error.message
      : detailQuery.isError
        ? 'Không thể tải chi tiết đơn hàng.'
        : null;

  const handleRefresh = useCallback(async () => {
    if (!accessToken || !posInvoiceId) {
      setIsRefreshing(false);
      return;
    }
    setIsRefreshing(true);
    try {
      await detailQuery.refetch();
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken, posInvoiceId, detailQuery]);

  const effectiveStatus = detail?.status ?? paramStatus;
  const statusMeta = effectiveStatus ? STATUS_META[effectiveStatus] : null;
  const headerCode = detail?.code ?? paramCode ?? '';

  const customerId = detail?.customer?.posCustomerId ?? null;
  const customerName = detail?.customer?.name?.trim() || 'Khách lẻ';
  const customerMeta = [detail?.customer?.code, detail?.customer?.phone]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(' · ');

  const itemsSubTotal =
    detail?.subTotal ??
    (detail?.items ?? []).reduce((sum, item) => sum + (item.lineTotal ?? 0), 0);

  const discountAmount = detail?.discountAmount ?? 0;
  const totalReduction = detail?.totalReduction ?? 0;

  const priceBookLabel =
    detail?.priceBookName ??
    (typeof detail?.priceBook === 'string'
      ? detail.priceBook
      : detail?.priceBook?.name) ??
    null;

  const sellerLabel =
    resolvePersonName(detail?.seller) ??
    resolvePersonName(detail?.createdBy) ??
    'Chính';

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
            <Text style={styles.headerTitle}>Chi tiết đơn</Text>
            {headerCode ? (
              <Text style={styles.headerSubtitle}>{headerCode}</Text>
            ) : null}
          </View>

          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      {isLoading && !detail ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
          <Text style={styles.stateText}>Đang tải chi tiết đơn...</Text>
        </View>
      ) : errorMessage && !detail ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            style={styles.retryButton}
            onPress={() => void detailQuery.refetch()}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : detail ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 20) + 16 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void handleRefresh()}
              tintColor={BRAND_BLUE}
            />
          }
          showsVerticalScrollIndicator={false}>
          {/* Status & Created At Card */}
          <View style={styles.groupedCard}>
            <View style={styles.infoRow}>
              <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                <Ionicons name="time" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.infoLabel}>Trạng thái</Text>
              {statusMeta ? (
                <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: statusMeta.text }]}>
                    {statusMeta.label}
                  </Text>
                </View>
              ) : (
                <Text style={styles.infoValue}>—</Text>
              )}
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                <Ionicons name="calendar" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.infoLabel}>Tạo lúc</Text>
              <Text style={styles.infoValue}>{formatDateTime(detail.createdAt)}</Text>
            </View>
          </View>

          {/* Khách hàng */}
          <Text style={styles.sectionTitle}>Khách hàng</Text>
          <View style={styles.groupedCard}>
            <Pressable
              style={({ pressed }) => [
                styles.customerRow,
                Boolean(customerId) && pressed && styles.pressed,
              ]}
              disabled={!customerId}
              onPress={() => {
                if (!customerId) return;
                router.push({
                  pathname: '/customer-detail',
                  params: { posCustomerId: String(customerId) },
                });
              }}>
              <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                <Ionicons name="person" size={16} color="#FFFFFF" />
              </View>
              <View style={styles.customerInfo}>
                <Text style={styles.customerName}>{customerName}</Text>
                {customerMeta ? (
                  <Text style={styles.customerMeta}>{customerMeta}</Text>
                ) : null}
              </View>
              {customerId ? (
                <Ionicons name="chevron-forward" size={17} color="#9CA3AF" />
              ) : null}
            </Pressable>

            {detail.deliveryAddress ? (
              <>
                <View style={styles.divider} />
                <View style={styles.addressRow}>
                  <View style={[styles.iconBox, { backgroundColor: '#EF4444' }]}>
                    <Ionicons name="location" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.addressText}>{detail.deliveryAddress}</Text>
                </View>
              </>
            ) : null}
          </View>

          {/* Hàng trong đơn */}
          <Text style={styles.sectionTitle}>
            Hàng trong đơn · {detail.items.length} mặt hàng
          </Text>
          <View style={styles.groupedCard}>
            {detail.items.map((item, idx) => (
              <View key={`${item.productName ?? 'item'}-${idx}`}>
                {idx > 0 && <View style={styles.divider} />}
                <View style={styles.itemRow}>
                  <View style={styles.itemHeaderRow}>
                    <Text style={styles.itemName}>
                      {item.productName || 'Sản phẩm'}
                      {item.variantName ? ` · ${item.variantName}` : ''}
                    </Text>
                    {item.isPromotion ? (
                      <View style={styles.promoBadge}>
                        <Text style={styles.promoBadgeText}>KM</Text>
                      </View>
                    ) : null}
                  </View>

                  {item.note ? (
                    <Text style={styles.itemNote}>{item.note}</Text>
                  ) : null}

                  <View style={styles.itemPriceRow}>
                    <Text style={styles.itemQtyPrice}>
                      {item.quantity} {item.unit ? `${item.unit} ` : ''}×{' '}
                      {formatVnd(item.price)}
                    </Text>
                    <Text style={styles.itemLineTotal}>
                      {formatVnd(item.lineTotal)}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>

          {/* Thanh toán */}
          <Text style={styles.sectionTitle}>Thanh toán</Text>
          <View style={styles.groupedCard}>
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Tiền hàng</Text>
              <Text style={styles.paymentValue}>{formatVnd(itemsSubTotal)}</Text>
            </View>

            {discountAmount > 0 && (
              <>
                <View style={styles.divider} />
                <View style={styles.paymentRow}>
                  <Text style={styles.paymentLabel}>Giảm giá</Text>
                  <Text style={styles.paymentDiscount}>
                    -{formatVnd(discountAmount)}
                  </Text>
                </View>
              </>
            )}

            {totalReduction > 0 && totalReduction !== discountAmount && (
              <>
                <View style={styles.divider} />
                <View style={styles.paymentRow}>
                  <Text style={styles.paymentLabel}>Tổng giảm & KM</Text>
                  <Text style={styles.paymentDiscount}>
                    -{formatVnd(totalReduction)}
                  </Text>
                </View>
              </>
            )}

            <View style={styles.divider} />
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Khách phải trả</Text>
              <Text style={styles.paymentTotalValue}>{formatVnd(detail.total)}</Text>
            </View>
          </View>

          {/* Thông tin đơn */}
          <Text style={styles.sectionTitle}>Thông tin đơn</Text>
          <View style={styles.groupedCard}>
            <View style={styles.infoRow}>
              <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                <Ionicons name="phone-portrait" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.infoLabel}>Kênh bán</Text>
              <Text style={styles.infoValue}>
                {formatSaleChannel(detail.saleChannel)}
              </Text>
            </View>

            {priceBookLabel ? (
              <>
                <View style={styles.divider} />
                <View style={styles.infoRow}>
                  <View style={[styles.iconBox, { backgroundColor: '#F59E0B' }]}>
                    <Ionicons name="pricetag" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Bảng giá</Text>
                  <Text style={styles.infoValue}>{priceBookLabel}</Text>
                </View>
              </>
            ) : null}

            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <View style={[styles.iconBox, { backgroundColor: '#10B981' }]}>
                <Ionicons name="people" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.infoLabel}>Người bán</Text>
              <Text style={styles.infoValue}>{sellerLabel}</Text>
            </View>

            {detail.note ? (
              <>
                <View style={styles.divider} />
                <View style={styles.noteRow}>
                  <View style={[styles.iconBox, { backgroundColor: '#64748B' }]}>
                    <Ionicons name="document-text" size={16} color="#FFFFFF" />
                  </View>
                  <View style={styles.noteBody}>
                    <Text style={styles.infoLabel}>Ghi chú</Text>
                    <Text style={styles.noteText}>{detail.note}</Text>
                  </View>
                </View>
              </>
            ) : null}
          </View>

          {/* Phiếu trả hàng / bảo hành */}
          {detail.returnRequests && detail.returnRequests.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>
                Phiếu trả hàng / Bảo hành ({detail.returnRequests.length})
              </Text>
              <View style={styles.groupedCard}>
                {detail.returnRequests.map((req, idx) => (
                  <View key={req.id}>
                    {idx > 0 && <View style={styles.divider} />}
                    <View style={styles.returnRow}>
                      <View style={styles.returnTopLine}>
                        <Text style={styles.returnCode}>{req.code}</Text>
                        <Text style={styles.returnStatus}>{req.status}</Text>
                      </View>
                      <Text style={styles.returnContent}>{req.content}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}
        </ScrollView>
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
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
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
    width: 38,
  },
  pressed: {
    opacity: 0.75,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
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
    marginTop: 4,
    backgroundColor: BRAND_BLUE,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_MUTED,
    marginTop: 18,
    marginBottom: 8,
    marginLeft: 4,
  },
  groupedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    ...cardShadow,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  infoLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  infoValue: {
    fontSize: 15,
    color: TEXT_MUTED,
    fontWeight: '500',
  },
  statusBadge: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  customerInfo: {
    flex: 1,
    gap: 2,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  customerMeta: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    gap: 12,
  },
  addressText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: TEXT_DARK,
  },
  itemRow: {
    paddingVertical: 14,
    gap: 6,
  },
  itemHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  promoBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  promoBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  itemNote: {
    fontSize: 13,
    lineHeight: 19,
    color: TEXT_MUTED,
  },
  itemPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  itemQtyPrice: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  itemLineTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  paymentLabel: {
    fontSize: 15,
    color: TEXT_MUTED,
  },
  paymentValue: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  paymentDiscount: {
    fontSize: 15,
    fontWeight: '600',
    color: '#DC2626',
  },
  paymentTotalValue: {
    fontSize: 17,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 13,
    gap: 12,
  },
  noteBody: {
    flex: 1,
    gap: 4,
  },
  noteText: {
    fontSize: 14,
    lineHeight: 20,
    color: TEXT_MUTED,
  },
  returnRow: {
    paddingVertical: 12,
    gap: 4,
  },
  returnTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  returnCode: {
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  returnStatus: {
    fontSize: 12,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  returnContent: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
});
