import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { fetchProducts } from '@/services/products';
import { ProductItem } from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const PAGE_SIZE = 20;

export default function ProductsScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isDiscount, setIsDiscount] = useState(false);
  const [isBestSell, setIsBestSell] = useState(false);
  const [draftDiscount, setDraftDiscount] = useState(false);
  const [draftBestSell, setDraftBestSell] = useState(false);
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const productsQuery = useInfiniteQuery({
    queryKey: [
      ...queryKeys.products.list({ search: debouncedSearch || undefined }),
      { isDiscount, isBestSell },
    ],
    queryFn: ({ pageParam }) =>
      fetchProducts(accessToken!, {
        search: debouncedSearch || undefined,
        isDiscount: isDiscount || undefined,
        isBestSell: isBestSell || undefined,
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

  const items = useMemo(
    () => productsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [productsQuery.data],
  );
  const isLoading = productsQuery.isPending && Boolean(accessToken);
  const isRefreshing = productsQuery.isRefetching && !productsQuery.isFetchingNextPage;
  const isLoadingMore = productsQuery.isFetchingNextPage;
  const errorMessage =
    productsQuery.error instanceof Error
      ? productsQuery.error.message
      : productsQuery.isError
        ? 'Không thể tải danh sách sản phẩm từ POS.'
        : null;

  const handleLoadMore = () => {
    if (isLoading || isRefreshing || isLoadingMore || !productsQuery.hasNextPage) {
      return;
    }
    void productsQuery.fetchNextPage();
  };

  const hasActiveFilters = isDiscount || isBestSell;

  const openFilterModal = () => {
    setDraftDiscount(isDiscount);
    setDraftBestSell(isBestSell);
    setFilterModalVisible(true);
  };

  const applyFilters = () => {
    setIsDiscount(draftDiscount);
    setIsBestSell(draftBestSell);
    setFilterModalVisible(false);
  };

  const clearFilters = () => {
    setDraftDiscount(false);
    setDraftBestSell(false);
    setIsDiscount(false);
    setIsBestSell(false);
    setFilterModalVisible(false);
  };

  const renderProduct = ({ item }: { item: ProductItem }) => {
    const outOfStock = item.quantity <= 0;
    const orderedQty = item.qtyInOrder ?? 0;
    const hasDiscount =
      item.discountedPrice !== null &&
      item.discountedPrice !== undefined &&
      item.discountedPrice < item.price;
    const displayPrice = hasDiscount ? item.discountedPrice! : item.price;

    return (
      <Pressable
        style={({ pressed }) => [styles.productRow, pressed && styles.rowPressed]}
        onPress={() => {
          const variantCount = item.variants?.length ?? 0;
          Alert.alert(
            item.name,
            `Mã SKU: ${item.sku}\nTồn kho: ${item.quantity}${item.unit ? ` ${item.unit}` : ''}\nGiá bán: ${formatVnd(displayPrice)}${variantCount > 0 ? `\nBiến thể: ${variantCount}` : ''}`,
          );
        }}>
        <View style={styles.thumbnailBox}>
          {item.imageUrl ? (
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.thumbnailImage}
              contentFit="cover"
            />
          ) : (
            <Ionicons name="cube" size={26} color="#94A3B8" />
          )}
        </View>

        <View style={styles.productInfo}>
          <Text style={styles.productName} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.productMeta} numberOfLines={1}>
            {item.sku}
            {item.unit ? ` · ĐVT: ${item.unit}` : ''}
          </Text>

          <View style={styles.badgesRow}>
            <View
              style={[
                styles.stockBadge,
                outOfStock ? styles.stockBadgeEmpty : styles.stockBadgeAvailable,
              ]}>
              <Text
                style={[
                  styles.stockBadgeText,
                  outOfStock ? styles.stockTextEmpty : styles.stockTextAvailable,
                ]}>
                Tồn {item.quantity}
              </Text>
            </View>

            <View
              style={[
                styles.orderedBadge,
                orderedQty > 0 && styles.orderedBadgeActive,
              ]}>
              <Text
                style={[
                  styles.orderedBadgeText,
                  orderedQty > 0 && styles.orderedTextActive,
                ]}>
                KH đặt {orderedQty}
              </Text>
            </View>
          </View>

          <View style={styles.priceRow}>
            <Text style={styles.productPrice}>{formatVnd(displayPrice)}</Text>
            {hasDiscount && (
              <Text style={styles.originalPrice}>{formatVnd(item.price)}</Text>
            )}
          </View>
        </View>
      </Pressable>
    );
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
          <Text style={styles.headerTitle}>Danh sách sản phẩm</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchFilterRow}>
          <View style={styles.searchPill}>
            <Ionicons name="search-outline" size={19} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm tên, mã SKU, mã..."
              placeholderTextColor="#9CA3AF"
              value={searchInput}
              onChangeText={setSearchInput}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {searchInput.length > 0 ? (
              <Pressable onPress={() => setSearchInput('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </Pressable>
            ) : (
              <Ionicons name="mic-outline" size={19} color={BRAND_BLUE} />
            )}
          </View>

          <Pressable
            style={({ pressed }) => [styles.filterButton, pressed && styles.pressed]}
            onPress={openFilterModal}
            accessibilityRole="button"
            accessibilityLabel="Bộ lọc sản phẩm">
            <Ionicons name="funnel-outline" size={19} color={BRAND_BLUE} />
            {hasActiveFilters && <View style={styles.filterDot} />}
          </Pressable>
        </View>
      </SafeAreaView>

      <View style={styles.listContainer}>
        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
            <Text style={styles.stateText}>Đang tải sản phẩm...</Text>
          </View>
        ) : errorMessage && items.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => void productsQuery.refetch()}>
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.listCard}>
            <FlatList
              data={items}
              keyExtractor={(item) => String(item.posProductId)}
              renderItem={renderProduct}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              contentContainerStyle={[
                styles.flatListContent,
                { paddingBottom: Math.max(insets.bottom, 16) },
              ]}
              showsVerticalScrollIndicator={false}
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.4}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={() => void productsQuery.refetch()}
                  tintColor={BRAND_BLUE}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Ionicons name="cube-outline" size={40} color="#9CA3AF" />
                  <Text style={styles.stateText}>Không tìm thấy sản phẩm phù hợp.</Text>
                </View>
              }
              ListFooterComponent={
                isLoadingMore ? (
                  <View style={styles.footerLoader}>
                    <ActivityIndicator color={BRAND_BLUE} />
                  </View>
                ) : undefined
              }
            />
          </View>
        )}
      </View>

      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setFilterModalVisible(false)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.dragHandle} />

            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderSpacer} />
              <Text style={styles.modalTitle}>Lọc sản phẩm</Text>
              <Pressable
                style={({ pressed }) => [styles.modalCloseButton, pressed && styles.pressed]}
                onPress={() => setFilterModalVisible(false)}
                hitSlop={8}>
                <Ionicons name="close" size={20} color={BRAND_BLUE} />
              </Pressable>
            </View>

            <Text style={styles.filterSectionLabel}>Ưu đãi</Text>

            <View style={styles.filterCard}>
              <Pressable
                style={styles.filterOptionRow}
                onPress={() => setDraftDiscount((prev) => !prev)}>
                <View style={styles.filterOptionLeft}>
                  <View style={[styles.filterIconBox, { backgroundColor: '#EF4444' }]}>
                    <Ionicons name="pricetag" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.filterOptionLabel}>Giảm giá</Text>
                </View>
                <View style={[styles.checkbox, draftDiscount && styles.checkboxChecked]}>
                  {draftDiscount && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
                </View>
              </Pressable>

              <View style={styles.filterDivider} />

              <Pressable
                style={styles.filterOptionRow}
                onPress={() => setDraftBestSell((prev) => !prev)}>
                <View style={styles.filterOptionLeft}>
                  <View style={[styles.filterIconBox, { backgroundColor: '#F59E0B' }]}>
                    <Ionicons name="flame" size={16} color="#FFFFFF" />
                  </View>
                  <Text style={styles.filterOptionLabel}>Bán chạy</Text>
                </View>
                <View style={[styles.checkbox, draftBestSell && styles.checkboxChecked]}>
                  {draftBestSell && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
                </View>
              </Pressable>
            </View>

            <SafeAreaView edges={['bottom']} style={styles.modalActions}>
              <Pressable
                style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}
                onPress={clearFilters}>
                <Text style={styles.resetButtonText}>Xoá lọc</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.applyButton, pressed && styles.pressed]}
                onPress={applyFilters}>
                <Text style={styles.applyButtonText}>Áp dụng</Text>
              </Pressable>
            </SafeAreaView>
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
    paddingBottom: 12,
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
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  headerSpacer: {
    width: 40,
  },
  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchPill: {
    flex: 1,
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
  filterButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  filterDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND_BLUE,
  },
  listContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  listCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    ...cardShadow,
  },
  flatListContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  productRow: {
    flexDirection: 'row',
    paddingVertical: 14,
    gap: 14,
  },
  rowPressed: {
    opacity: 0.75,
  },
  thumbnailBox: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  productInfo: {
    flex: 1,
    gap: 4,
  },
  productName: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
    lineHeight: 22,
  },
  productMeta: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  stockBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  stockBadgeEmpty: {
    backgroundColor: '#FEE2E2',
  },
  stockBadgeAvailable: {
    backgroundColor: '#D1FAE5',
  },
  stockBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  stockTextEmpty: {
    color: '#DC2626',
  },
  stockTextAvailable: {
    color: '#059669',
  },
  orderedBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  orderedBadgeActive: {
    backgroundColor: '#FEF3C7',
  },
  orderedBadgeText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#4B5563',
  },
  orderedTextActive: {
    color: '#B45309',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  productPrice: {
    fontSize: 16,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  originalPrice: {
    fontSize: 13,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  separator: {
    height: 1,
    backgroundColor: '#F3F4F6',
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
    textAlign: 'center',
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
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: SCREEN_BG,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#9CA3AF',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalHeaderSpacer: {
    width: 36,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  filterSectionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  filterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 18,
    ...cardShadow,
  },
  filterOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  filterOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  filterIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterOptionLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  filterDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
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
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  resetButton: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  applyButton: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
