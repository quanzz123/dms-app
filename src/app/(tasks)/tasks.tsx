import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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

import {
  TASK_STATUS_MAP as STATUS_MAP,
  TASK_STATUS_OPTIONS as STATUS_OPTIONS,
} from '@/constants/status';
import { AppColors } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { useTasksInfiniteQuery, useTasksStatusCountsQuery } from '@/queries';
import { TaskItem, TaskStatus } from '@/types';
import { formatDateTime } from '@/utils/format';


export default function TasksScreen() {
  const { session } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<TaskStatus[]>([]);
  const [draftStatuses, setDraftStatuses] = useState<TaskStatus[]>([]);
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const tasksQuery = useTasksInfiniteQuery({
    search: debouncedSearch || undefined,
    statuses: selectedStatuses,
  });

  const statusCountsQuery = useTasksStatusCountsQuery();

  useRefreshOnFocus(tasksQuery.refetch);
  useRefreshOnFocus(statusCountsQuery.refetch);

  const items = useMemo(
    () => tasksQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [tasksQuery.data],
  );
  const statusCounts = statusCountsQuery.data ?? {
    todo: 0,
    overdue: 0,
    done: 0,
    failed: 0,
  };
  const isLoading = tasksQuery.isPending && Boolean(accessToken);
  const isRefreshing = tasksQuery.isRefetching && !tasksQuery.isFetchingNextPage;
  const isLoadingMore = tasksQuery.isFetchingNextPage;
  const errorMessage =
    tasksQuery.error instanceof Error
      ? tasksQuery.error.message
      : tasksQuery.isError
        ? 'Không thể tải danh sách nhiệm vụ.'
        : null;

  const handleLoadMore = () => {
    if (isLoading || isRefreshing || isLoadingMore || !tasksQuery.hasNextPage) {
      return;
    }
    void tasksQuery.fetchNextPage();
  };

  const openFilterModal = () => {
    setDraftStatuses(selectedStatuses);
    setFilterModalVisible(true);
    void statusCountsQuery.refetch();
  };

  const toggleDraftStatus = (status: TaskStatus) => {
    setDraftStatuses((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status],
    );
  };

  const applyFilters = () => {
    setSelectedStatuses(draftStatuses);
    setFilterModalVisible(false);
  };

  const clearFilters = () => {
    setDraftStatuses([]);
    setSelectedStatuses([]);
    setFilterModalVisible(false);
  };

  const hasActiveFilters = selectedStatuses.length > 0;

  const renderTask = ({ item }: { item: TaskItem }) => {
    const meta = STATUS_MAP[item.status] ?? STATUS_OPTIONS[0];
    const dueText = formatDateTime(item.dueAt, 'Không có hạn');

    return (
      <Pressable
        style={({ pressed }) => [styles.taskRow, pressed && styles.rowPressed]}
        onPress={() =>
          router.push({
            pathname: '/task-detail',
            params: { id: String(item.id) },
          })
        }>
        <View style={[styles.statusIconBox, { backgroundColor: meta.iconBg }]}>
          <Ionicons name={meta.icon} size={18} color="#FFFFFF" />
        </View>

        <View style={styles.taskBody}>
          <Text style={styles.taskTitle} numberOfLines={2}>
            {item.title}
          </Text>
          {item.content ? (
            <Text style={styles.taskContent} numberOfLines={2}>
              {item.content}
            </Text>
          ) : null}

          <View style={styles.taskFooter}>
            <Text style={[styles.taskDueText, { color: meta.dateColor }]}>
              {dueText}
            </Text>
            <View style={[styles.statusBadge, { backgroundColor: meta.badgeBg }]}>
              <Text style={[styles.statusBadgeText, { color: meta.badgeText }]}>
                {meta.label}
              </Text>
            </View>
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
            <Ionicons name="chevron-back" size={22} color={AppColors.brandBlue} />
          </Pressable>
          <Text style={styles.headerTitle}>Nhiệm vụ</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchFilterRow}>
          <View style={styles.searchPill}>
            <Ionicons name="search-outline" size={19} color="#9CA3AF" />
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm theo tiêu đề nhiệm vụ"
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

          <Pressable
            style={({ pressed }) => [styles.filterButton, pressed && styles.pressed]}
            onPress={openFilterModal}
            accessibilityRole="button"
            accessibilityLabel="Lọc nhiệm vụ">
            <Ionicons name="funnel-outline" size={19} color={AppColors.brandBlue} />
            {hasActiveFilters && <View style={styles.filterDot} />}
          </Pressable>
        </View>
      </SafeAreaView>

      <View style={styles.listContainer}>
        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={AppColors.brandBlue} />
            <Text style={styles.stateText}>Đang tải nhiệm vụ...</Text>
          </View>
        ) : errorMessage && items.length === 0 ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => void tasksQuery.refetch()}>
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.listCard}>
            <FlatList
              data={items}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderTask}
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
                  onRefresh={() => {
                    void tasksQuery.refetch();
                    void statusCountsQuery.refetch();
                  }}
                  tintColor={AppColors.brandBlue}
                />
              }
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Ionicons name="clipboard-outline" size={40} color="#9CA3AF" />
                  <Text style={styles.stateText}>Không có nhiệm vụ nào.</Text>
                </View>
              }
              ListFooterComponent={
                isLoadingMore ? (
                  <View style={styles.footerLoader}>
                    <ActivityIndicator color={AppColors.brandBlue} />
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
              <Text style={styles.modalTitle}>Lọc nhiệm vụ</Text>
              <Pressable
                style={({ pressed }) => [styles.modalCloseButton, pressed && styles.pressed]}
                onPress={() => setFilterModalVisible(false)}
                hitSlop={8}>
                <Ionicons name="close" size={20} color={AppColors.brandBlue} />
              </Pressable>
            </View>

            <Text style={styles.filterSectionLabel}>Trạng thái</Text>

            <View style={styles.filterCard}>
              {STATUS_OPTIONS.map((option, idx) => {
                const checked = draftStatuses.includes(option.key);
                return (
                  <React.Fragment key={option.key}>
                    {idx > 0 && <View style={styles.filterDivider} />}
                    <Pressable
                      style={styles.filterOptionRow}
                      onPress={() => toggleDraftStatus(option.key)}>
                      <View style={styles.filterOptionLeft}>
                        <View
                          style={[
                            styles.filterIconBox,
                            { backgroundColor: option.iconBg },
                          ]}>
                          <Ionicons name={option.icon} size={17} color="#FFFFFF" />
                        </View>
                        <View>
                          <Text style={styles.filterOptionLabel}>{option.label}</Text>
                          <Text style={styles.filterOptionCount}>
                            {statusCounts[option.key]} nhiệm vụ
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                        {checked && (
                          <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                        )}
                      </View>
                    </Pressable>
                  </React.Fragment>
                );
              })}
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
    backgroundColor: AppColors.screenBg,
  },
  safeTop: {
    backgroundColor: AppColors.screenBg,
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
    color: AppColors.textDark,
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
    color: AppColors.textDark,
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
    backgroundColor: AppColors.brandBlue,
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
  taskRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    gap: 12,
  },
  rowPressed: {
    opacity: 0.75,
  },
  statusIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  taskBody: {
    flex: 1,
    gap: 4,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: AppColors.textDark,
    lineHeight: 22,
  },
  taskContent: {
    fontSize: 14,
    color: AppColors.textMuted,
    lineHeight: 20,
  },
  taskFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  taskDueText: {
    fontSize: 13,
    fontWeight: '500',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '600',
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
    color: AppColors.textMuted,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#DC2626',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: AppColors.brandBlue,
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
    backgroundColor: AppColors.screenBg,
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
    color: AppColors.textDark,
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
    paddingVertical: 13,
  },
  filterOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  filterIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterOptionLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: AppColors.textDark,
  },
  filterOptionCount: {
    fontSize: 13,
    color: AppColors.textMuted,
    marginTop: 1,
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
    backgroundColor: AppColors.brandBlue,
    borderColor: AppColors.brandBlue,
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
    color: AppColors.brandBlue,
  },
  applyButton: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: AppColors.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
