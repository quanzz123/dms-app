import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchCustomerRecentOrderProducts,
  fetchProducts,
} from '@/services/products';
import { ProductItem } from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

export interface SelectedProductEntry {
  product: ProductItem;
  quantity: number;
}

interface OrderProductPickerModalProps {
  visible: boolean;
  priceBookName: string;
  priceBookId?: number;
  posCustomerId?: number | string;
  initialSelected: SelectedProductEntry[];
  onClose: () => void;
  onConfirm: (selected: SelectedProductEntry[]) => void;
}

type PickerTab = 'all' | 'recent';

export function OrderProductPickerModal({
  visible,
  priceBookName,
  priceBookId,
  posCustomerId,
  initialSelected,
  onClose,
  onConfirm,
}: OrderProductPickerModalProps) {
  const { session } = useAuth();
  const accessToken = session?.accessToken;

  const [activeTab, setActiveTab] = useState<PickerTab>('all');
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [draftMap, setDraftMap] = useState<Record<number, SelectedProductEntry>>(() => {
    const next: Record<number, SelectedProductEntry> = {};
    for (const item of initialSelected) {
      next[item.product.posProductId] = item;
    }
    return next;
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  const productsQuery = useInfiniteQuery({
    queryKey: [
      ...queryKeys.products.list({ search: debouncedSearch || undefined }),
      { priceBookId: priceBookId ?? null },
    ],
    queryFn: ({ pageParam }) =>
      fetchProducts(accessToken!, {
        search: debouncedSearch || undefined,
        priceBookId,
        limit: 30,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(visible && activeTab === 'all' && accessToken),
  });

  const recentProductsQuery = useInfiniteQuery({
    queryKey: ['customers', posCustomerId ?? null, 'recentOrderProducts'],
    queryFn: ({ pageParam }) =>
      fetchCustomerRecentOrderProducts(accessToken!, posCustomerId!, {
        limit: 20,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(visible && activeTab === 'recent' && accessToken && posCustomerId),
  });

  const products = useMemo(() => {
    const all = productsQuery.data?.pages.flatMap((page) => page.items) ?? [];
    const seen = new Set<number>();
    return all.filter((p) => {
      if (seen.has(p.posProductId)) return false;
      seen.add(p.posProductId);
      return true;
    });
  }, [productsQuery.data]);

  const recentItems = useMemo(
    () => recentProductsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [recentProductsQuery.data],
  );

  const isLoading = productsQuery.isPending && Boolean(visible && activeTab === 'all' && accessToken);
  const isLoadingMore = productsQuery.isFetchingNextPage;
  const isLoadingRecent =
    recentProductsQuery.isPending &&
    Boolean(visible && activeTab === 'recent' && accessToken && posCustomerId);
  const isLoadingMoreRecent = recentProductsQuery.isFetchingNextPage;

  const filteredRecentProducts = useMemo<ProductItem[]>(() => {
    const q = searchText.trim().toLowerCase();
    const mapped: ProductItem[] = recentItems.map((item) => {
      const matchedPriceBook =
        priceBookId !== undefined
          ? item.priceBookItems?.find(
              (pb) =>
                pb.priceBookId === priceBookId &&
                (pb.posVariantId === null ||
                  pb.posVariantId === (item.posVariantId ?? null)),
            )
          : undefined;
      return {
        posProductId: item.posProductId,
        name: item.variantName ? `${item.name} · ${item.variantName}` : item.name,
        sku: item.variantSku ?? item.sku,
        unit: item.unit,
        price: matchedPriceBook?.price ?? item.price,
        quantity: item.quantity,
        qtyInOrder: item.purchasedQuantity,
        imageUrl: item.imageUrl,
        variants: item.variants,
      };
    });
    if (!q) return mapped;
    return mapped.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q),
    );
  }, [priceBookId, recentItems, searchText]);

  const adjustQty = (product: ProductItem, delta: number) => {
    setDraftMap((prev) => {
      const current = prev[product.posProductId];
      const nextQty = (current?.quantity ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[product.posProductId];
        return copy;
      }
      return {
        ...prev,
        [product.posProductId]: { product, quantity: nextQty },
      };
    });
  };

  const selectedEntries = useMemo(() => Object.values(draftMap), [draftMap]);
  const selectedCount = selectedEntries.length;
  const totalSelectedQty = useMemo(
    () => selectedEntries.reduce((sum, item) => sum + item.quantity, 0),
    [selectedEntries],
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}>
      <View style={styles.root}>
        <SafeAreaView edges={['top']} style={styles.safeTop}>
          {__DEV__ && (
            <View style={styles.stagingBadge}>
              <Text style={styles.stagingText}>STAGING</Text>
            </View>
          )}

          <View style={styles.headerRow}>
            <Pressable
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Quay lại">
              <Ionicons name="chevron-back" size={22} color={BRAND_BLUE} />
            </Pressable>

            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Chọn sản phẩm</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {priceBookName}
              </Text>
            </View>

            <View style={styles.headerSpacer} />
          </View>

          <View style={styles.segmentedControl}>
            <Pressable
              style={[
                styles.segmentBtn,
                activeTab === 'all' && styles.segmentBtnActive,
              ]}
              onPress={() => setActiveTab('all')}>
              <Text
                style={[
                  styles.segmentText,
                  activeTab === 'all' && styles.segmentTextActive,
                ]}>
                Tất cả
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.segmentBtn,
                activeTab === 'recent' && styles.segmentBtnActive,
              ]}
              onPress={() => {
                setActiveTab('recent');
              }}>
              <Text
                style={[
                  styles.segmentText,
                  activeTab === 'recent' && styles.segmentTextActive,
                ]}>
                Mua gần đây
              </Text>
            </Pressable>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm tên, mã SKU, mã vạch"
              placeholderTextColor="#9CA3AF"
              value={searchText}
              onChangeText={setSearchText}
            />
            {searchText.length > 0 ? (
              <Pressable onPress={() => setSearchText('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </Pressable>
            ) : (
              <Ionicons name="mic-outline" size={18} color={BRAND_BLUE} />
            )}
          </View>
        </SafeAreaView>

        {activeTab === 'recent' && isLoadingRecent && recentItems.length === 0 ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
            <Text style={styles.stateText}>Đang tải sản phẩm đã mua...</Text>
          </View>
        ) : activeTab === 'all' && isLoading && products.length === 0 ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
            <Text style={styles.stateText}>Đang tải sản phẩm...</Text>
          </View>
        ) : (
          <FlatList
            data={activeTab === 'recent' ? filteredRecentProducts : products}
            keyExtractor={(item, idx) => `${item.posProductId}-${item.sku}-${idx}`}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            onEndReached={() => {
              if (activeTab === 'recent') {
                if (
                  !isLoadingMoreRecent &&
                  !isLoadingRecent &&
                  recentProductsQuery.hasNextPage
                ) {
                  void recentProductsQuery.fetchNextPage();
                }
                return;
              }
              if (
                activeTab === 'all' &&
                !isLoadingMore &&
                !isLoading &&
                productsQuery.hasNextPage
              ) {
                void productsQuery.fetchNextPage();
              }
            }}
            onEndReachedThreshold={0.4}
            ListEmptyComponent={
              <View style={styles.centerState}>
                <Ionicons name="search-outline" size={36} color="#9CA3AF" />
                <Text style={styles.stateText}>Không tìm thấy sản phẩm phù hợp.</Text>
              </View>
            }
            ListFooterComponent={
              (activeTab === 'all' && isLoadingMore) ||
              (activeTab === 'recent' && isLoadingMoreRecent) ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={BRAND_BLUE} />
                </View>
              ) : undefined
            }
            renderItem={({ item, index }) => {
              const selectedQty = draftMap[item.posProductId]?.quantity ?? 0;
              const isSelected = selectedQty > 0;
              const hasDiscount =
                item.discountedPrice !== null &&
                item.discountedPrice !== undefined &&
                item.discountedPrice < item.price;
              const displayPrice = hasDiscount
                ? item.discountedPrice!
                : item.price;
              const qtyInOrder = item.qtyInOrder ?? 0;
              const isLowStock = item.quantity <= 0;
              const isFirst = index === 0;
              const currentLength =
                activeTab === 'recent'
                  ? filteredRecentProducts.length
                  : products.length;
              const isLast = index === currentLength - 1;

              return (
                <Pressable
                  style={[
                    styles.productRow,
                    isFirst && styles.productRowFirst,
                    isLast && styles.productRowLast,
                    !isLast && styles.productRowBorder,
                    isSelected && styles.productRowSelected,
                  ]}
                  onPress={() => adjustQty(item, 1)}>
                  {item.imageUrl ? (
                    <Image
                      source={{ uri: item.imageUrl }}
                      style={styles.thumb}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={styles.thumbPlaceholder}>
                      <Ionicons name="cube-outline" size={22} color="#9CA3AF" />
                    </View>
                  )}

                  <View style={styles.infoCol}>
                    <Text style={styles.productName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={styles.skuText} numberOfLines={1}>
                      {item.sku}
                      {item.unit ? ` · ĐVT: ${item.unit}` : ''}
                    </Text>

                    <View style={styles.badgesRow}>
                      <View
                        style={[
                          styles.badge,
                          isLowStock ? styles.badgeRed : styles.badgeGreen,
                        ]}>
                        <Text
                          style={[
                            styles.badgeText,
                            isLowStock
                              ? styles.badgeRedText
                              : styles.badgeGreenText,
                          ]}>
                          Tồn {item.quantity}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.badge,
                          qtyInOrder > 0 ? styles.badgeAmber : styles.badgeGray,
                        ]}>
                        <Text
                          style={[
                            styles.badgeText,
                            qtyInOrder > 0
                              ? styles.badgeAmberText
                              : styles.badgeGrayText,
                          ]}>
                          KH đặt {qtyInOrder}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.priceBottomRow}>
                      <View style={styles.priceWrap}>
                        <Text style={styles.priceText}>
                          {formatVnd(displayPrice)}
                        </Text>
                        {hasDiscount && (
                          <View style={[styles.badge, styles.badgeAmber]}>
                            <Text style={[styles.badgeText, styles.badgeAmberText]}>
                              KM
                            </Text>
                          </View>
                        )}
                      </View>

                      {isSelected && (
                        <View style={styles.stepper}>
                          <Pressable
                            style={styles.stepperBtn}
                            onPress={(e) => {
                              e.stopPropagation();
                              adjustQty(item, -1);
                            }}
                            hitSlop={6}>
                            <Ionicons name="remove" size={15} color={TEXT_DARK} />
                          </Pressable>
                          <Text style={styles.stepperValue}>{selectedQty}</Text>
                          <Pressable
                            style={styles.stepperBtn}
                            onPress={(e) => {
                              e.stopPropagation();
                              adjustQty(item, 1);
                            }}
                            hitSlop={6}>
                            <Ionicons name="add" size={15} color={BRAND_BLUE} />
                          </Pressable>
                        </View>
                      )}
                    </View>
                  </View>
                </Pressable>
              );
            }}
          />
        )}

        <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
          <Pressable
            style={({ pressed }) => [
              styles.clearBtn,
              pressed && selectedCount > 0 && styles.pressed,
            ]}
            disabled={selectedCount === 0}
            onPress={() => setDraftMap({})}>
            <Text
              style={[
                styles.clearBtnText,
                selectedCount > 0 && styles.clearBtnTextActive,
              ]}>
              Bỏ chọn hết
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.confirmBtn,
              selectedCount === 0 && styles.confirmBtnDisabled,
              pressed && selectedCount > 0 && styles.pressed,
            ]}
            disabled={selectedCount === 0}
            onPress={() => {
              onConfirm(selectedEntries);
              onClose();
            }}>
            <Text style={styles.confirmBtnText}>
              {selectedCount > 0
                ? `Thêm vào đơn (${totalSelectedQty})`
                : 'Thêm vào đơn...'}
            </Text>
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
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
    gap: 12,
  },
  stagingBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DC2626',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    marginBottom: -4,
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
    marginTop: 1,
  },
  headerSpacer: {
    width: 40,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 999,
    padding: 3,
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 14,
    height: 44,
    gap: 8,
    ...cardShadow,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: TEXT_DARK,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
    paddingBottom: 20,
  },
  productRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  productRowFirst: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  productRowLast: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  productRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  productRowSelected: {
    backgroundColor: '#F0F7FF',
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
  },
  thumbPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
    gap: 4,
  },
  productName: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
    lineHeight: 22,
  },
  skuText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  badgeGreen: {
    backgroundColor: '#DCFCE7',
  },
  badgeGreenText: {
    color: '#15803D',
  },
  badgeRed: {
    backgroundColor: '#FEE2E2',
  },
  badgeRedText: {
    color: '#B91C1C',
  },
  badgeGray: {
    backgroundColor: '#F3F4F6',
  },
  badgeGrayText: {
    color: '#4B5563',
  },
  badgeAmber: {
    backgroundColor: '#FEF3C7',
  },
  badgeAmberText: {
    color: '#B45309',
  },
  priceBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 8,
  },
  priceWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  priceText: {
    fontSize: 16,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 6,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  stepperBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: SCREEN_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    minWidth: 18,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 10,
  },
  stateText: {
    fontSize: 14,
    color: TEXT_MUTED,
    textAlign: 'center',
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: SCREEN_BG,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  clearBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#E5EEF6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  clearBtnTextActive: {
    color: BRAND_BLUE,
  },
  confirmBtn: {
    flex: 1.4,
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnDisabled: {
    backgroundColor: '#93C5FD',
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.85,
  },
});
