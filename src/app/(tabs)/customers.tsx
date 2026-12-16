import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import { fetchCustomers } from '@/services/customers';
import { CustomerItem } from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const PAGE_SIZE = 20;

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'KH';
  }
  if (parts.length === 1) {
    return parts[0].charAt(0).toUpperCase();
  }
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export default function CustomersScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const customersQuery = useInfiniteQuery({
    queryKey: queryKeys.customers.list({ search: debouncedSearch || undefined }),
    queryFn: ({ pageParam }) =>
      fetchCustomers(accessToken!, {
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

  useRefreshOnFocus(customersQuery.refetch);

  const items = useMemo(
    () => customersQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [customersQuery.data],
  );
  const isLoading = customersQuery.isPending && Boolean(accessToken);
  const isRefreshing = customersQuery.isRefetching && !customersQuery.isFetchingNextPage;
  const isLoadingMore = customersQuery.isFetchingNextPage;
  const errorMessage =
    customersQuery.error instanceof Error
      ? customersQuery.error.message
      : customersQuery.isError
        ? 'Không thể tải danh sách khách hàng từ POS.'
        : null;

  const handleLoadMore = () => {
    if (isLoading || isRefreshing || isLoadingMore || !customersQuery.hasNextPage) {
      return;
    }
    void customersQuery.fetchNextPage();
  };

  const renderCustomer = ({ item }: { item: CustomerItem }) => {
    const hasPositiveDebt = item.debt > 0;

    return (
      <Pressable
        style={({ pressed }) => [styles.customerRow, pressed && styles.rowPressed]}
        onPress={() =>
          router.push({
            pathname: '/customer-detail',
            params: { posCustomerId: String(item.posCustomerId) },
          })
        }>
        <View style={styles.avatarCircle}>
          {item.avatarUrl ? (
            <Image
              source={{ uri: item.avatarUrl }}
              style={styles.avatarImage}
              contentFit="cover"
            />
          ) : (
            <Text style={styles.avatarInitials}>{getInitials(item.fullName)}</Text>
          )}
        </View>

        <View style={styles.customerBody}>
          <View style={styles.topLine}>
            <Text style={styles.customerName} numberOfLines={1}>
              {item.fullName}
            </Text>
            <Text
              style={[
                styles.debtText,
                hasPositiveDebt ? styles.debtPositive : styles.debtNeutral,
              ]}>
              {formatVnd(item.debt)}
            </Text>
          </View>

          <Text style={styles.metaLine} numberOfLines={1}>
            {item.code}
            {item.phoneNumber ? ` · ${item.phoneNumber}` : ''}
          </Text>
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
          <Text style={styles.headerTitle}>Khách hàng</Text>
          <Pressable
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
            onPress={() => router.push('/customer-create')}
            accessibilityRole="button"
            accessibilityLabel="Thêm khách hàng">
            <Ionicons name="add" size={24} color={BRAND_BLUE} />
          </Pressable>
        </View>

        <View style={styles.searchPill}>
          <Ionicons name="search-outline" size={19} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm tên, mã, số điện thoại"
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
      </SafeAreaView>

      <View style={styles.listContainer}>
        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={BRAND_BLUE} />
            <Text style={styles.stateText}>Đang tải khách hàng...</Text>
          </View>
        ) : errorMessage && items.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => void customersQuery.refetch()}>
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.listCard}>
            <FlatList
              data={items}
              keyExtractor={(item) => String(item.posCustomerId)}
              renderItem={renderCustomer}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              contentContainerStyle={[
                styles.flatListContent,
                { paddingBottom: Math.max(insets.bottom, 12) + 92 },
              ]}
              showsVerticalScrollIndicator={false}
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.4}
              refreshControl={
                <RefreshControl
                  refreshing={isRefreshing}
                  onRefresh={() => void customersQuery.refetch()}
                  tintColor={BRAND_BLUE}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Ionicons name="people-outline" size={40} color="#9CA3AF" />
                  <Text style={styles.stateText}>Không tìm thấy khách hàng nào.</Text>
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
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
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
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    ...cardShadow,
  },
  flatListContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  rowPressed: {
    opacity: 0.75,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    fontSize: 15,
    fontWeight: '700',
    color: BRAND_BLUE,
  },
  customerBody: {
    flex: 1,
    gap: 3,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  customerName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  debtText: {
    fontSize: 15,
    fontWeight: '600',
  },
  debtPositive: {
    color: TEXT_DARK,
  },
  debtNeutral: {
    color: TEXT_MUTED,
    fontWeight: '500',
  },
  metaLine: {
    fontSize: 13,
    color: TEXT_MUTED,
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
    opacity: 0.85,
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
    gap: 8,
  },
  modalHeaderSpacer: {
    width: 36,
  },
  modalTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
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
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    ...cardShadow,
  },
  detailLabel: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 15,
    color: TEXT_DARK,
    lineHeight: 22,
  },
  detailDebtValue: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  detailSpacing: {
    marginTop: 12,
  },
  modalFooter: {
    paddingBottom: 4,
  },
  closePillBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePillText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
