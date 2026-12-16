import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddCustomerNoteModal } from '@/components/add-customer-note-modal';
import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { fetchCustomerNotes } from '@/services/customers';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const PAGE_LIMIT = 20;

function formatNoteDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

export default function CustomerNotesScreen() {
  const { posCustomerId, customerName } = useLocalSearchParams<{
    posCustomerId?: string;
    customerName?: string;
  }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;
  const numericCustomerId = posCustomerId ? Number(posCustomerId) : NaN;

  const [isAddModalVisible, setIsAddModalVisible] = useState(false);

  const notesQuery = useInfiniteQuery({
    queryKey: queryKeys.customers.notes(numericCustomerId),
    queryFn: ({ pageParam }) =>
      fetchCustomerNotes(accessToken!, posCustomerId!, {
        limit: PAGE_LIMIT,
        offset: pageParam,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.meta.offset + lastPage.items.length;
      return nextOffset < lastPage.meta.total ? nextOffset : undefined;
    },
    enabled: Boolean(accessToken && posCustomerId),
  });

  const notes = useMemo(() => {
    const all = notesQuery.data?.pages.flatMap((page) => page.items) ?? [];
    const seen = new Set<number>();
    return all.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [notesQuery.data]);

  const isLoading = notesQuery.isPending && Boolean(accessToken && posCustomerId);
  const isRefreshing = notesQuery.isRefetching && !notesQuery.isFetchingNextPage;
  const isLoadingMore = notesQuery.isFetchingNextPage;
  const errorMessage = !posCustomerId
    ? 'Thiếu mã khách hàng.'
    : notesQuery.error instanceof Error
      ? notesQuery.error.message
      : notesQuery.isError
        ? 'Không thể tải ghi chú kinh nghiệm.'
        : null;

  const handleLoadMore = () => {
    if (isLoading || isRefreshing || isLoadingMore || !notesQuery.hasNextPage) {
      return;
    }
    void notesQuery.fetchNextPage();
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
            <Text style={styles.headerTitle}>Ghi chú kinh nghiệm</Text>
            {customerName ? (
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {customerName}
              </Text>
            ) : null}
          </View>

          <Pressable
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
            onPress={() => setIsAddModalVisible(true)}
            disabled={!posCustomerId}
            accessibilityRole="button"
            accessibilityLabel="Thêm ghi chú">
            <Ionicons name="add" size={22} color={BRAND_BLUE} />
          </Pressable>
        </View>
      </SafeAreaView>

      {isLoading && notes.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
          <Text style={styles.stateText}>Đang tải ghi chú...</Text>
        </View>
      ) : errorMessage && notes.length === 0 ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable style={styles.retryButton} onPress={() => void notesQuery.refetch()}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={notes}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={
            notes.length === 0 ? styles.emptyListContainer : styles.listContent
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void notesQuery.refetch()}
              tintColor={BRAND_BLUE}
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="document-text-outline" size={32} color="#F59E0B" />
              </View>
              <Text style={styles.emptyTitle}>Chưa có ghi chú kinh nghiệm</Text>
              <Text style={styles.emptySub}>
                Các ghi chú về thói quen, giờ nhận hàng của khách sẽ hiện ở đây.
              </Text>
              <Pressable
                style={({ pressed }) => [styles.emptyAddBtn, pressed && styles.pressed]}
                onPress={() => setIsAddModalVisible(true)}>
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={styles.emptyAddText}>Thêm ghi chú</Text>
              </Pressable>
            </View>
          }
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={BRAND_BLUE} />
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <View style={styles.noteCard}>
              {item.isPinned && (
                <View style={styles.pinnedBadge}>
                  <Ionicons name="pin" size={12} color="#B45309" />
                  <Text style={styles.pinnedText}>Đã ghim</Text>
                </View>
              )}
              <Text style={styles.noteContent}>{item.content}</Text>
              <View style={styles.noteFooter}>
                <View style={styles.authorRow}>
                  <Ionicons name="person-circle-outline" size={15} color={TEXT_MUTED} />
                  <Text style={styles.authorText} numberOfLines={1}>
                    {item.author?.fullName ?? 'Nhân viên'}
                  </Text>
                </View>
                <Text style={styles.dateText}>{formatNoteDate(item.createdAt)}</Text>
              </View>
            </View>
          )}
        />
      )}

      {posCustomerId ? (
        <AddCustomerNoteModal
          visible={isAddModalVisible}
          posCustomerId={posCustomerId}
          customerName={customerName}
          onClose={() => setIsAddModalVisible(false)}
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
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  emptyAddBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BRAND_BLUE,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 22,
  },
  emptyAddText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 28,
    gap: 12,
  },
  emptyListContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  noteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    gap: 10,
    ...cardShadow,
  },
  pinnedBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pinnedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B45309',
  },
  noteContent: {
    fontSize: 15,
    lineHeight: 22,
    color: TEXT_DARK,
  },
  noteFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  authorText: {
    fontSize: 13,
    fontWeight: '500',
    color: TEXT_MUTED,
    flexShrink: 1,
  },
  dateText: {
    fontSize: 12,
    color: '#9CA3AF',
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
  emptyBox: {
    alignItems: 'center',
    gap: 8,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  emptySub: {
    fontSize: 13,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 19,
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
