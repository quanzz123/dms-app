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
import { useReturnOrderDetailQuery } from '@/queries';
import { ReturnOrderStatus, ReturnOrderType } from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

const STATUS_META: Record<
  ReturnOrderStatus,
  { label: string; bg: string; text: string }
> = {
  returned: { label: 'Đã trả', bg: '#D1FAE5', text: '#059669' },
  cancelled: { label: 'Đã huỷ', bg: '#FEE2E2', text: '#DC2626' },
};

const TYPE_LABEL_MAP: Record<ReturnOrderType, string> = {
  invoice: 'Trả theo hoá đơn',
  express: 'Trả nhanh',
  exchange: 'Đổi hàng',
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

function normalizeNote(note: unknown): string | null {
  if (typeof note !== 'string') return null;
  const trimmed = note.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export default function ReturnOrderDetailScreen() {
  const { posReturnOrderId, status: paramStatus, code: paramCode } =
    useLocalSearchParams<{
      posReturnOrderId?: string;
      status?: ReturnOrderStatus;
      code?: string;
    }>();
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [isRefreshing, setIsRefreshing] = useState(false);

  const detailQuery = useReturnOrderDetailQuery(posReturnOrderId);

  const detail = detailQuery.data ?? null;
  const isLoading =
    detailQuery.isPending && Boolean(accessToken && posReturnOrderId);
  const errorMessage = !posReturnOrderId
    ? 'Thiếu mã phiếu trả hàng.'
    : detailQuery.error instanceof Error
      ? detailQuery.error.message
      : detailQuery.isError
        ? 'Không thể tải chi tiết phiếu trả hàng.'
        : null;

  const handleRefresh = useCallback(async () => {
    if (!accessToken || !posReturnOrderId) {
      setIsRefreshing(false);
      return;
    }
    setIsRefreshing(true);
    try {
      await detailQuery.refetch();
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken, posReturnOrderId, detailQuery]);

  const effectiveStatus = detail?.status ?? paramStatus;
  const statusMeta = effectiveStatus ? STATUS_META[effectiveStatus] : null;
  const headerCode = detail?.code ?? paramCode ?? '';
  const typeLabel = detail?.type
    ? (TYPE_LABEL_MAP[detail.type] ?? detail.type)
    : '—';

  const customerId = detail?.customer?.posCustomerId ?? null;
  const customerName = detail?.customer?.name?.trim() || 'Khách lẻ';
  const customerMeta = [detail?.customer?.code, detail?.customer?.phone]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(' · ');

  const detailNote = normalizeNote(detail?.note);
  const itemCount = detail?.itemCount ?? detail?.items.length ?? 0;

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
            <Text style={styles.headerTitle}>Chi tiết phiếu trả</Text>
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
          <Text style={styles.stateText}>Đang tải chi tiết phiếu trả...</Text>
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
          {/* Trạng thái, loại phiếu, thời gian & hoá đơn gốc */}
          <View style={styles.groupedCard}>
            <View style={styles.infoRow}>
              <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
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
              <View style={[styles.iconBox, { backgroundColor: '#F59E0B' }]}>
                <Ionicons name="receipt" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.infoLabel}>Loại phiếu</Text>
              <Text style={styles.infoValue}>{typeLabel}</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                <Ionicons name="calendar" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.infoLabel}>Tạo lúc</Text>
              <Text style={styles.infoValue}>{formatDateTime(detail.createdAt)}</Text>
            </View>

            {detail.order ? (
              <>
                <View style={styles.divider} />
                <Pressable
                  style={({ pressed }) => [
                    styles.infoRow,
                    pressed && styles.pressed,
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: '/order-detail',
                      params: {
                        posInvoiceId: String(detail.order!.posInvoiceId),
                        code: detail.order!.code,
                      },
                    })
                  }>
                  <View style={[styles.iconBox, { backgroundColor: '#10B981' }]}>
                    <Ionicons name="document-text" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Hoá đơn gốc</Text>
                  <View style={styles.linkValueWrap}>
                    <Text style={styles.linkValueText}>{detail.order.code}</Text>
                    <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
                  </View>
                </Pressable>
              </>
            ) : null}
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
          </View>

          {/* Sản phẩm trả */}
          <Text style={styles.sectionTitle}>
            Sản phẩm trả · {itemCount} mặt hàng
          </Text>
          <View style={styles.groupedCard}>
            {detail.items.length === 0 ? (
              <View style={styles.itemRow}>
                <Text style={styles.emptyItemsText}>Không có sản phẩm nào.</Text>
              </View>
            ) : (
              detail.items.map((item, idx) => {
                const itemNote = normalizeNote(item.note);
                const lineTotal = item.quantity * item.price;

                return (
                  <View key={`${item.posProductId}-${item.posVariantId ?? 'v'}-${idx}`}>
                    {idx > 0 && <View style={styles.divider} />}
                    <View style={styles.itemRow}>
                      <Text style={styles.itemName}>
                        {item.name || 'Sản phẩm'}
                      </Text>

                      {item.sku ? (
                        <Text style={styles.itemSku}>{item.sku}</Text>
                      ) : null}

                      {itemNote ? (
                        <Text style={styles.itemNote}>{itemNote}</Text>
                      ) : null}

                      <View style={styles.itemPriceRow}>
                        <Text style={styles.itemQtyPrice}>
                          {item.quantity} {item.unit ? `${item.unit} ` : ''}×{' '}
                          {formatVnd(item.price)}
                        </Text>
                        <Text style={styles.itemLineTotal}>
                          {formatVnd(lineTotal)}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {/* Thanh toán */}
          <Text style={styles.sectionTitle}>Thanh toán</Text>
          <View style={styles.groupedCard}>
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Tổng tiền hàng trả</Text>
              <Text style={styles.paymentValue}>{formatVnd(detail.total)}</Text>
            </View>

            {detail.discountAmount > 0 && (
              <>
                <View style={styles.divider} />
                <View style={styles.paymentRow}>
                  <Text style={styles.paymentLabel}>Giảm giá phiếu</Text>
                  <Text style={styles.paymentDiscount}>
                    -{formatVnd(detail.discountAmount)}
                  </Text>
                </View>
              </>
            )}

            {detail.refundFee > 0 && (
              <>
                <View style={styles.divider} />
                <View style={styles.paymentRow}>
                  <Text style={styles.paymentLabel}>Phí trả hàng</Text>
                  <Text style={styles.paymentDiscount}>
                    -{formatVnd(detail.refundFee)}
                  </Text>
                </View>
              </>
            )}

            <View style={styles.divider} />
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Cần trả khách</Text>
              <Text style={styles.paymentValue}>
                {formatVnd(detail.payableToCustomer)}
              </Text>
            </View>

            <View style={styles.divider} />
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel}>Đã trả khách</Text>
              <Text style={styles.paymentTotal}>
                {formatVnd(detail.paidToCustomer)}
              </Text>
            </View>
          </View>

          {/* Thông tin xử lý */}
          <Text style={styles.sectionTitle}>Thông tin xử lý</Text>
          <View style={styles.groupedCard}>
            <View style={styles.infoRow}>
              <View style={[styles.iconBox, { backgroundColor: '#6366F1' }]}>
                <Ionicons name="create" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.infoLabel}>Người tạo</Text>
              <Text style={styles.infoValue}>
                {detail.createdBy?.name || '—'}
              </Text>
            </View>

            {detail.seller ? (
              <>
                <View style={styles.divider} />
                <View style={styles.infoRow}>
                  <View style={[styles.iconBox, { backgroundColor: '#10B981' }]}>
                    <Ionicons name="people" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Người bán</Text>
                  <Text style={styles.infoValue}>{detail.seller.name}</Text>
                </View>
              </>
            ) : null}

            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
                <Ionicons name="person-add" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.infoLabel}>Người nhận trả</Text>
              <Text style={styles.infoValue}>
                {detail.receiver?.name || '—'}
              </Text>
            </View>

            {detailNote ? (
              <>
                <View style={styles.divider} />
                <View style={styles.noteRow}>
                  <View style={[styles.iconBox, { backgroundColor: '#64748B' }]}>
                    <Ionicons name="chatbox-ellipses" size={16} color="#FFFFFF" />
                  </View>
                  <View style={styles.noteBody}>
                    <Text style={styles.infoLabel}>Ghi chú</Text>
                    <Text style={styles.noteText}>{detailNote}</Text>
                  </View>
                </View>
              </>
            ) : null}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  safeTop: {
    backgroundColor: SCREEN_BG,
  },
  stagingBadge: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 44 : 8,
    left: 4,
    zIndex: 20,
    backgroundColor: '#C53929',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  stagingText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  headerCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    marginTop: 1,
    fontSize: 13,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  headerSpacer: {
    width: 38,
  },
  pressed: {
    opacity: 0.72,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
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
    lineHeight: 20,
  },
  retryButton: {
    marginTop: 4,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: BRAND_BLUE,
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
    gap: 10,
  },
  sectionTitle: {
    marginTop: 6,
    marginBottom: -2,
    paddingHorizontal: 6,
    fontSize: 13.5,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  groupedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
    marginLeft: 14,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  linkValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  linkValueText: {
    fontSize: 15,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  customerInfo: {
    flex: 1,
    gap: 2,
  },
  customerName: {
    fontSize: 15.5,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  customerMeta: {
    fontSize: 13.5,
    color: TEXT_MUTED,
  },
  itemRow: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 4,
  },
  emptyItemsText: {
    fontSize: 14,
    color: TEXT_MUTED,
    textAlign: 'center',
    paddingVertical: 6,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  itemSku: {
    fontSize: 12.5,
    color: TEXT_MUTED,
  },
  itemNote: {
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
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
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  paymentLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  paymentValue: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  paymentDiscount: {
    fontSize: 15,
    fontWeight: '600',
    color: '#DC2626',
  },
  paymentTotal: {
    fontSize: 16,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  noteBody: {
    flex: 1,
    gap: 4,
  },
  noteText: {
    fontSize: 14,
    color: TEXT_MUTED,
    lineHeight: 20,
  },
});
