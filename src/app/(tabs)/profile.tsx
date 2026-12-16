import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  Modal,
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
import { useRefreshOnFocus } from '@/hooks/use-refresh-on-focus';
import { queryKeys } from '@/lib/query-keys';
import { fetchOverview } from '@/services/overview';
import { fetchReturnRequests } from '@/services/return-requests';
import { fetchTasks } from '@/services/tasks';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

export default function ProfileScreen() {
  const { session, user, signOut } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;

  const [refreshing, setRefreshing] = useState(false);
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);

  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const overviewQuery = useQuery({
    queryKey: [...queryKeys.overview.all, 'month', currentYear, currentMonth],
    queryFn: () =>
      fetchOverview(accessToken!, {
        period: 'month',
        year: currentYear,
        month: currentMonth,
      }),
    enabled: Boolean(accessToken),
  });

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks.list({ status: 'todo,overdue' }),
    queryFn: () => fetchTasks(accessToken!, { status: ['todo', 'overdue'], limit: 1, offset: 0 }),
    enabled: Boolean(accessToken),
  });

  const returnRequestsQuery = useQuery({
    queryKey: queryKeys.returnRequests.list({ status: 'pending' }),
    queryFn: () => fetchReturnRequests(accessToken!, { status: 'pending', limit: 1, offset: 0 }),
    enabled: Boolean(accessToken),
  });

  useRefreshOnFocus(overviewQuery.refetch);
  useRefreshOnFocus(tasksQuery.refetch);
  useRefreshOnFocus(returnRequestsQuery.refetch);

  const overview = overviewQuery.data ?? null;
  const pendingTaskCount = tasksQuery.data?.meta.total ?? 0;
  const pendingReturnCount = returnRequestsQuery.data?.meta.total ?? 0;

  const loadProfileData = useCallback(async () => {
    if (!accessToken) {
      setRefreshing(false);
      return;
    }
    try {
      await Promise.all([
        overviewQuery.refetch(),
        tasksQuery.refetch(),
        returnRequestsQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [accessToken, overviewQuery, tasksQuery, returnRequestsQuery]);

  const activeRole = user?.role ?? session?.role;
  const displayName = user?.fullName?.trim() || 'Nhân viên';
  const roleLabel =
    activeRole === 'driver' ? 'Nhân viên giao hàng' : 'Nhân viên kinh doanh';

  const kpiPercent = overview?.monthly.kpi.achievedPercent ?? null;
  const clampedPercent = Math.min(100, Math.max(0, kpiPercent ?? 0));
  const monthlyRevenue = overview?.monthly.revenue ?? 0;
  const monthlyPointsDone = overview?.performance.pointsDone ?? 0;

  const handleComingSoon = (title: string) => {
    Alert.alert(title, 'Tính năng đang được phát triển.');
  };

  const handleLogoutConfirm = () => {
    setLogoutModalVisible(true);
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
      </SafeAreaView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 12) + 92 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadProfileData();
            }}
            tintColor={BRAND_BLUE}
          />
        }
        showsVerticalScrollIndicator={false}>
        {/* User Header Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatarCircle}>
            <Ionicons name="person" size={30} color={BRAND_BLUE} />
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.nameText}>{displayName}</Text>
            <Text style={styles.roleText}>{roleLabel}</Text>
            {user?.email ? (
              <Text style={styles.emailText} numberOfLines={1}>
                {user.email}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Monthly KPI Summary */}
        <Text style={styles.sectionTitle}>
          Tháng {currentMonth}/{currentYear}
        </Text>
        <View style={styles.kpiCard}>
          <Pressable
            style={({ pressed }) => [pressed && styles.pressed]}
            onPress={() => router.push('/kpi')}>
            <View style={styles.kpiTopRow}>
              <Text style={styles.kpiLabel}>Doanh thu thuần</Text>
              <View style={styles.kpiTargetLink}>
                <Text style={styles.kpiPercentBlue}>
                  {kpiPercent !== null ? `${kpiPercent}%` : '0%'}
                </Text>
                <Text style={styles.kpiTargetText}> mục tiêu</Text>
                <Ionicons name="chevron-forward" size={14} color="#9CA3AF" />
              </View>
            </View>

            <Text style={styles.kpiRevenueValue}>{formatVnd(monthlyRevenue)}</Text>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${clampedPercent}%` }]} />
            </View>
          </Pressable>

          <View style={styles.visitsPill}>
            <View style={styles.visitsLeft}>
              <View style={styles.visitsIconCircle}>
                <Ionicons name="location" size={15} color={BRAND_BLUE} />
              </View>
              <Text style={styles.visitsLabel}>Lượt ghé trong tháng</Text>
            </View>
            <Text style={styles.visitsValue}>{monthlyPointsDone}</Text>
          </View>
        </View>

        {/* Main Menu Card */}
        <View style={styles.menuCard}>
          <Pressable
            style={({ pressed }) => [styles.menuRow, pressed && styles.rowPressed]}
            onPress={() => router.push('/tasks')}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: '#10B981' }]}>
                <Ionicons name="clipboard" size={17} color="#FFFFFF" />
              </View>
              <Text style={styles.menuLabel}>Nhiệm vụ</Text>
            </View>
            <View style={styles.menuRight}>
              {pendingTaskCount > 0 && (
                <View style={styles.redBadge}>
                  <Text style={styles.redBadgeText}>{pendingTaskCount}</Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
            </View>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [styles.menuRow, pressed && styles.rowPressed]}
            onPress={() => router.push('/return-requests')}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: '#F59E0B' }]}>
                <Ionicons name="return-down-back" size={17} color="#FFFFFF" />
              </View>
              <Text style={styles.menuLabel} numberOfLines={1}>
                Yêu cầu trả hàng / bảo hành
              </Text>
            </View>
            <View style={styles.menuRight}>
              {pendingReturnCount > 0 && (
                <View style={styles.amberBadge}>
                  <Text style={styles.amberBadgeText}>{pendingReturnCount}</Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
            </View>
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [styles.menuRow, pressed && styles.rowPressed]}
            onPress={() => handleComingSoon('Phiếu trả hàng')}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: BRAND_BLUE }]}>
                <Ionicons name="receipt" size={17} color="#FFFFFF" />
              </View>
              <Text style={styles.menuLabel}>Phiếu trả hàng</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [styles.menuRow, pressed && styles.rowPressed]}
            onPress={() => handleComingSoon('Đổi mật khẩu')}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: '#94A3B8' }]}>
                <Ionicons name="lock-closed" size={17} color="#FFFFFF" />
              </View>
              <Text style={styles.menuLabel}>Đổi mật khẩu</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [styles.menuRow, pressed && styles.rowPressed]}
            onPress={() => handleComingSoon('Chính sách bảo mật')}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: BRAND_BLUE }]}>
                <Ionicons name="shield-checkmark" size={17} color="#FFFFFF" />
              </View>
              <Text style={styles.menuLabel}>Chính sách bảo mật</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </Pressable>
        </View>

        {/* Account Actions Card */}
        <View style={styles.menuCard}>
          <Pressable
            style={({ pressed }) => [styles.menuRow, pressed && styles.rowPressed]}
            onPress={() =>
              Alert.alert(
                'Dừng hoạt động tài khoản',
                'Vui lòng liên hệ quản trị viên để hỗ trợ khóa hoặc xóa tài khoản.',
              )
            }>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: '#94A3B8' }]}>
                <Ionicons name="ban" size={17} color="#FFFFFF" />
              </View>
              <Text style={styles.menuLabel}>Dừng hoạt động tài khoản</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
          </Pressable>

          <View style={styles.divider} />

          <Pressable
            style={({ pressed }) => [styles.menuRow, pressed && styles.rowPressed]}
            onPress={handleLogoutConfirm}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIconBox, { backgroundColor: '#EF4444' }]}>
                <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
              </View>
              <Text style={styles.logoutLabel}>Đăng xuất</Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={logoutModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLogoutModalVisible(false)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setLogoutModalVisible(false)}>
          <Pressable style={styles.logoutDialog} onPress={() => {}}>
            <View style={styles.dialogIconCircle}>
              <Ionicons name="cube" size={40} color="#D97706" />
              <View style={styles.questionBadge}>
                <Text style={styles.questionMark}>?</Text>
              </View>
            </View>

            <Text style={styles.dialogTitle}>Đăng xuất?</Text>
            <Text style={styles.dialogSubtitle}>
              Bạn có chắc muốn đăng xuất khỏi tài khoản này?
            </Text>

            <View style={styles.dialogActions}>
              <Pressable
                style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                onPress={() => setLogoutModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Huỷ</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.confirmLogoutBtn, pressed && styles.pressed]}
                onPress={() => {
                  setLogoutModalVisible(false);
                  signOut();
                }}>
                <Text style={styles.confirmLogoutText}>Đăng xuất</Text>
              </Pressable>
            </View>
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 18,
    gap: 14,
    ...cardShadow,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  nameText: {
    fontSize: 20,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  roleText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  emailText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 10,
  },
  kpiCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    ...cardShadow,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  kpiLabel: {
    fontSize: 14,
    color: TEXT_MUTED,
    fontWeight: '500',
  },
  kpiTargetLink: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  kpiPercentBlue: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  kpiTargetText: {
    fontSize: 14,
    color: TEXT_MUTED,
    marginRight: 2,
  },
  kpiRevenueValue: {
    fontSize: 28,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 12,
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    backgroundColor: BRAND_BLUE,
    borderRadius: 3,
  },
  visitsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  visitsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  visitsIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  visitsLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  visitsValue: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    marginBottom: 16,
    ...cardShadow,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    gap: 10,
  },
  rowPressed: {
    opacity: 0.75,
  },
  menuLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  logoutLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#EF4444',
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  redBadge: {
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  redBadgeText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '700',
  },
  amberBadge: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBadgeText: {
    color: '#B45309',
    fontSize: 13,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  pressed: {
    opacity: 0.85,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logoutDialog: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    ...cardShadow,
  },
  dialogIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  questionBadge: {
    position: 'absolute',
    top: 2,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  questionMark: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  dialogTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 8,
  },
  dialogSubtitle: {
    fontSize: 15,
    color: TEXT_MUTED,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 22,
  },
  dialogActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  confirmLogoutBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmLogoutText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#DC2626',
  },
});
