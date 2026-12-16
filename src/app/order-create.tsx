import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  OrderProductPickerModal,
  SelectedProductEntry,
} from '@/components/order-product-picker-modal';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import { useOrderDraftStore } from '@/stores';
import { fetchCustomerDetail } from '@/services/customers';
import { createOrder } from '@/services/orders';
import { fetchPriceBooks } from '@/services/products';
import { PriceBookItem, ProductItem } from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

interface CartLine {
  product: ProductItem;
  quantity: number;
}

export default function OrderCreateScreen() {
  const { posCustomerId, customerName, customerCode, debt, visitId } =
    useLocalSearchParams<{
      posCustomerId?: string;
      customerName?: string;
      customerCode?: string;
      debt?: string;
      visitId?: string;
    }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;
  const numericCustomerId = posCustomerId ? Number(posCustomerId) : NaN;
  const draftKey = posCustomerId ?? 'default';

  const savedDraft = useOrderDraftStore((state) => state.draftsByCustomer[draftKey]);
  const saveDraft = useOrderDraftStore((state) => state.saveDraft);
  const clearDraft = useOrderDraftStore((state) => state.clearDraft);

  const [selectedPriceBook, setSelectedPriceBook] = useState<PriceBookItem | null>(
    () => savedDraft?.priceBook ?? null,
  );
  const [priceBookModalVisible, setPriceBookModalVisible] = useState(false);
  const [cart, setCart] = useState<CartLine[]>(() => savedDraft?.items ?? []);
  const clientIdRef = useRef<string>(Crypto.randomUUID());

  const [productModalVisible, setProductModalVisible] = useState(false);

  const customerQuery = useQuery({
    queryKey: queryKeys.customers.detail(numericCustomerId),
    queryFn: () => fetchCustomerDetail(accessToken!, posCustomerId!),
    enabled: Boolean(accessToken && posCustomerId),
  });

  const priceBooksQuery = useQuery({
    queryKey: ['priceBooks', posCustomerId ?? null],
    queryFn: () => fetchPriceBooks(accessToken!, { posCustomerId: posCustomerId! }),
    enabled: Boolean(accessToken && posCustomerId),
  });

  const customer = customerQuery.data ?? null;
  const priceBooks = priceBooksQuery.data?.items ?? [];
  const isLoadingPriceBooks = priceBooksQuery.isFetching;

  const priceBookName = selectedPriceBook?.name ?? 'Bảng giá chung';

  const handleOpenPriceBookModal = () => {
    setPriceBookModalVisible(true);
    if (!accessToken || !posCustomerId || priceBooks.length > 0) return;
    void priceBooksQuery.refetch();
  };

  const displayCustomerName =
    customer?.fullName ?? customerName?.trim() ?? 'Khách hàng';
  const displayCustomerCode =
    customer?.code ?? customerCode?.trim() ?? '—';
  const displayDebt =
    customer?.debt ?? (debt !== undefined && !Number.isNaN(Number(debt)) ? Number(debt) : 0);

  const totalQuantity = useMemo(
    () => cart.reduce((sum, line) => sum + line.quantity, 0),
    [cart],
  );

  const totalAmount = useMemo(
    () =>
      cart.reduce((sum, line) => {
        const unitPrice = line.product.discountedPrice ?? line.product.price;
        return sum + unitPrice * line.quantity;
      }, 0),
    [cart],
  );

  const updateProductQty = (product: ProductItem, delta: number) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.product.posProductId === product.posProductId);
      if (!existing) {
        if (delta <= 0) return prev;
        return [...prev, { product, quantity: delta }];
      }
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((l) => l.product.posProductId !== product.posProductId);
      }
      return prev.map((l) =>
        l.product.posProductId === product.posProductId
          ? { ...l, quantity: nextQty }
          : l,
      );
    });
  };

  const handleConfirmProducts = (selected: SelectedProductEntry[]) => {
    setCart(selected);
  };

  const createOrderMutation = useMutation({
    mutationFn: (parsedCustomerId: number) => {
      const parsedVisitId = visitId ? Number(visitId) : NaN;
      return createOrder(accessToken!, {
        posCustomerId: parsedCustomerId,
        visitId:
          Number.isInteger(parsedVisitId) && parsedVisitId > 0
            ? parsedVisitId
            : undefined,
        clientId: clientIdRef.current,
        priceBookId: selectedPriceBook?.id,
        saleChannel: 'DIRECT',
        discountType: 'FIXED',
        totalDiscount: 0,
        items: cart.map((line) => {
          const unitPrice = line.product.discountedPrice ?? line.product.price;
          return {
            posProductId: line.product.posProductId,
            quantity: line.quantity,
            price: unitPrice,
            productName: line.product.name,
            unit: line.product.unit ?? undefined,
            originalPrice: line.product.price,
            discountType: 'FIXED',
            discount: 0,
          };
        }),
      });
    },
    onSuccess: (created) => {
      clearDraft(draftKey);
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });

      const orderLabel = created.posInvoiceCode ?? created.code ?? '';
      Alert.alert(
        'Đặt hàng thành công',
        orderLabel ? `Đã tạo đơn ${orderLabel}.` : 'Đã tạo đơn hàng thành công.',
        [{ text: 'OK', onPress: () => router.back() }],
      );
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể đặt hàng',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isSubmitting = createOrderMutation.isPending;

  const handleAction = (mode: 'draft' | 'submit') => {
    if (cart.length === 0) {
      Alert.alert('Chưa có sản phẩm', 'Bấm Thêm sản phẩm để chọn hàng cho đơn.');
      return;
    }
    if (mode === 'draft') {
      saveDraft(draftKey, {
        items: cart,
        priceBook: selectedPriceBook,
      });
      Alert.alert(
        'Lưu tạm đơn hàng',
        'Đã lưu tạm giỏ hàng trên thiết bị.',
      );
      return;
    }

    const parsedCustomerId = posCustomerId ? Number(posCustomerId) : NaN;
    if (!accessToken || !Number.isInteger(parsedCustomerId) || parsedCustomerId <= 0) {
      Alert.alert('Thiếu thông tin', 'Không xác định được khách hàng để đặt hàng.');
      return;
    }

    if (isSubmitting) return;
    createOrderMutation.mutate(parsedCustomerId);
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
            <Text style={styles.headerTitle}>Lên đơn</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {displayCustomerName}
            </Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Customer & Price book card */}
        <View style={styles.topCard}>
          <Pressable
            style={({ pressed }) => [styles.topCardRow, pressed && styles.pressed]}
            onPress={() => {
              if (posCustomerId) {
                router.push({
                  pathname: '/customer-detail',
                  params: { posCustomerId: String(posCustomerId) },
                });
              }
            }}>
            <View style={[styles.iconBox, { backgroundColor: BRAND_BLUE }]}>
              <Ionicons name="person" size={17} color="#FFFFFF" />
            </View>
            <View style={styles.customerInfoCol}>
              <Text style={styles.customerName} numberOfLines={1}>
                {displayCustomerName}
              </Text>
              <Text style={styles.customerMeta} numberOfLines={1}>
                {displayCustomerCode}
                {' · '}
                <Text style={displayDebt > 0 ? styles.debtText : undefined}>
                  Nợ {formatVnd(displayDebt)}
                </Text>
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [styles.topCardRow, pressed && styles.pressed]}
            onPress={handleOpenPriceBookModal}>
            <View style={[styles.iconBox, { backgroundColor: '#F59E0B' }]}>
              <Ionicons name="list" size={17} color="#FFFFFF" />
            </View>
            <Text style={styles.priceBookLabel}>Bảng giá</Text>
            <View style={styles.priceBookRight}>
              <Text style={styles.priceBookValue} numberOfLines={1}>
                {priceBookName}
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
            </View>
          </Pressable>
        </View>

        {/* Sản phẩm header */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionTitle}>Sản phẩm</Text>
            <Text style={styles.sectionCount}>{cart.length}</Text>
          </View>
          <Pressable
            style={({ pressed }) => [styles.addProductsBtn, pressed && styles.pressed]}
            onPress={() => setProductModalVisible(true)}>
            <Text style={styles.addProductsText}>Thêm sản phẩm</Text>
            <Ionicons name="chevron-forward" size={16} color={BRAND_BLUE} />
          </Pressable>
        </View>

        {/* Product list or empty state */}
        {cart.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIllustration}>
              <Ionicons name="cube" size={40} color="#D97706" />
            </View>
            <Text style={styles.emptyTitle}>Chưa có sản phẩm nào</Text>
            <Text style={styles.emptySub}>
              Bấm Thêm sản phẩm để chọn hàng cho đơn
            </Text>
          </View>
        ) : (
          <View style={styles.cartCard}>
            {cart.map((line, idx) => {
              const unitPrice =
                line.product.discountedPrice ?? line.product.price;
              const lineTotal = unitPrice * line.quantity;
              return (
                <React.Fragment key={line.product.posProductId}>
                  {idx > 0 && <View style={styles.divider} />}
                  <View style={styles.cartRow}>
                    <View style={styles.cartInfo}>
                      <Text style={styles.cartName} numberOfLines={2}>
                        {line.product.name}
                      </Text>
                      <Text style={styles.cartMeta}>
                        {formatVnd(unitPrice)}
                        {line.product.unit ? ` / ${line.product.unit}` : ''}
                      </Text>
                    </View>
                    <View style={styles.qtyColumn}>
                      <View style={styles.qtyStepper}>
                        <Pressable
                          style={styles.qtyBtn}
                          onPress={() => updateProductQty(line.product, -1)}>
                          <Ionicons name="remove" size={16} color={TEXT_DARK} />
                        </Pressable>
                        <Text style={styles.qtyValue}>{line.quantity}</Text>
                        <Pressable
                          style={styles.qtyBtn}
                          onPress={() => updateProductQty(line.product, 1)}>
                          <Ionicons name="add" size={16} color={BRAND_BLUE} />
                        </Pressable>
                      </View>
                      <Text style={styles.lineTotal}>{formatVnd(lineTotal)}</Text>
                    </View>
                  </View>
                </React.Fragment>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Bottom summary & CTAs */}
      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Tổng tiền hàng ({totalQuantity})</Text>
          <Text style={styles.totalValue}>{formatVnd(totalAmount)}</Text>
        </View>

        <View style={styles.ctaRow}>
          <Pressable
            style={({ pressed }) => [styles.draftBtn, pressed && styles.pressed]}
            onPress={() => handleAction('draft')}>
            <Text
              style={[
                styles.draftText,
                cart.length > 0 && styles.draftTextActive,
              ]}>
              Lưu tạm
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.submitBtn,
              isSubmitting && styles.submitBtnDisabled,
              pressed && !isSubmitting && styles.pressed,
            ]}
            disabled={isSubmitting}
            onPress={() => handleAction('submit')}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Đặt hàng</Text>
            )}
          </Pressable>
        </View>
      </SafeAreaView>

      {/* Màn hình chọn sản phẩm */}
      {productModalVisible && (
        <OrderProductPickerModal
          visible={productModalVisible}
          priceBookName={priceBookName}
          priceBookId={selectedPriceBook?.id}
          posCustomerId={posCustomerId}
          initialSelected={cart}
          onClose={() => setProductModalVisible(false)}
          onConfirm={handleConfirmProducts}
        />
      )}

      {/* Bottom sheet chọn bảng giá */}
      <Modal
        visible={priceBookModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPriceBookModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalOverlay}
            onPress={() => setPriceBookModalVisible(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalGrabber} />
            <View style={styles.modalHeader}>
              <View style={styles.modalSpacer} />
              <Text style={styles.modalTitle}>Chọn bảng giá</Text>
              <Pressable
                style={({ pressed }) => [styles.modalCloseBtn, pressed && styles.pressed]}
                onPress={() => setPriceBookModalVisible(false)}
                hitSlop={8}>
                <Ionicons name="close" size={18} color={BRAND_BLUE} />
              </Pressable>
            </View>

            {isLoadingPriceBooks ? (
              <View style={styles.modalLoader}>
                <ActivityIndicator size="small" color={BRAND_BLUE} />
                <Text style={styles.modalLoaderText}>Đang tải bảng giá...</Text>
              </View>
            ) : (
              <ScrollView
                style={styles.modalScroll}
                showsVerticalScrollIndicator={false}>
                <View style={styles.priceBookListCard}>
                  <Pressable
                    style={styles.priceBookOptionRow}
                    onPress={() => {
                      setSelectedPriceBook(null);
                      setPriceBookModalVisible(false);
                    }}>
                    <Text style={styles.priceBookOptionText}>Bảng giá chung</Text>
                    {selectedPriceBook === null && (
                      <Ionicons name="checkmark" size={20} color={BRAND_BLUE} />
                    )}
                  </Pressable>

                  {priceBooks.map((pb) => {
                    const isSelected = selectedPriceBook?.id === pb.id;
                    return (
                      <React.Fragment key={pb.id}>
                        <View style={styles.divider} />
                        <Pressable
                          style={styles.priceBookOptionRow}
                          onPress={() => {
                            setSelectedPriceBook(pb);
                            setPriceBookModalVisible(false);
                          }}>
                          <View style={styles.priceBookOptionLeft}>
                            <Text style={styles.priceBookOptionText}>{pb.name}</Text>
                            {!pb.isActive && (
                              <Text style={styles.inactiveTag}>Ngưng áp dụng</Text>
                            )}
                          </View>
                          {isSelected && (
                            <Ionicons name="checkmark" size={20} color={BRAND_BLUE} />
                          )}
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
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
  topCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 18,
    ...cardShadow,
  },
  topCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerInfoCol: {
    flex: 1,
    gap: 2,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  customerMeta: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  debtText: {
    color: '#B91C1C',
    fontWeight: '500',
  },
  priceBookLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
    flex: 1,
  },
  priceBookRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  priceBookValue: {
    fontSize: 15,
    color: TEXT_MUTED,
    maxWidth: 160,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  sectionCount: {
    fontSize: 16,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  addProductsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  addProductsText: {
    fontSize: 15,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingVertical: 48,
    alignItems: 'center',
    gap: 8,
    ...cardShadow,
  },
  emptyIllustration: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  emptySub: {
    fontSize: 14,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 20,
  },
  cartCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    ...cardShadow,
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  cartInfo: {
    flex: 1,
    gap: 4,
  },
  cartName: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  cartMeta: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  qtyColumn: {
    alignItems: 'flex-end',
    gap: 6,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SCREEN_BG,
    borderRadius: 999,
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 6,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValue: {
    minWidth: 20,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  lineTotal: {
    fontSize: 14,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  bottomBar: {
    backgroundColor: SCREEN_BG,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 12,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: 15,
    color: TEXT_MUTED,
  },
  totalValue: {
    fontSize: 22,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  draftBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#E5EEF6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  draftTextActive: {
    color: BRAND_BLUE,
  },
  submitBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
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
    maxHeight: '65%',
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
  modalSpacer: {
    width: 34,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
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
  modalLoader: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  modalLoaderText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  modalScroll: {
    flexGrow: 0,
  },
  priceBookListCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    ...cardShadow,
  },
  priceBookOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    gap: 12,
  },
  priceBookOptionLeft: {
    flex: 1,
    gap: 2,
  },
  priceBookOptionText: {
    fontSize: 16,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  inactiveTag: {
    fontSize: 12,
    color: TEXT_MUTED,
  },
});
