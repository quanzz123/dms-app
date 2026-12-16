import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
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

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import {
  fetchNotificationDetail,
  markNotificationRead,
} from '@/services/notifications';
import { NotificationDetail } from '@/types';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getHeaderIcon(item: NotificationDetail): {
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
  categoryLabel: string;
} {
  if (item.category === 'internal') {
    return { icon: 'megaphone', bg: BRAND_BLUE, categoryLabel: 'Tin tức' };
  }
  if (item.refType === 'return_request' || item.type.includes('return')) {
    return { icon: 'refresh', bg: BRAND_BLUE, categoryLabel: 'Vận hành' };
  }
  if (item.refType === 'task' || item.type.includes('task')) {
    return { icon: 'clipboard', bg: '#F59E0B', categoryLabel: 'Vận hành' };
  }
  return { icon: 'notifications', bg: BRAND_BLUE, categoryLabel: 'Vận hành' };
}

export default function NotificationDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const accessToken = session?.accessToken;
  const numericId = id ? Number(id) : NaN;

  const [isRefreshing, setIsRefreshing] = useState(false);

  const detailQuery = useQuery({
    queryKey: queryKeys.notifications.detail(numericId),
    queryFn: async () => {
      const data = await fetchNotificationDetail(accessToken!, id!);
      if (!data.isRead) {
        markNotificationRead(accessToken!, data.id)
          .then(() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
          })
          .catch(() => {});
      }
      return data;
    },
    enabled: Boolean(accessToken && id),
  });

  const detail = detailQuery.data ?? null;
  const isLoading = detailQuery.isPending && Boolean(accessToken && id);
  const errorMessage = !id
    ? 'Thiếu mã thông báo.'
    : detailQuery.error instanceof Error
      ? detailQuery.error.message
      : detailQuery.isError
        ? 'Không thể tải chi tiết thông báo.'
        : null;

  const loadDetail = useCallback(async () => {
    if (!accessToken || !id) {
      setIsRefreshing(false);
      return;
    }
    try {
      await detailQuery.refetch();
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken, id, detailQuery]);

  const handleOpenAttachment = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Không thể mở tệp', url);
    }
  };

  const handleActionPress = () => {
    if (!detail) return;
    if (detail.refType === 'task' && detail.refId) {
      router.push({
        pathname: '/task-detail',
        params: { id: String(detail.refId) },
      });
      return;
    }
    if (detail.refType === 'return_request') {
      router.push('/return-requests');
    }
  };

  const actionButtonLabel =
    detail?.refType === 'task' && detail.refId
      ? 'Xem nhiệm vụ'
      : detail?.refType === 'return_request'
        ? 'Xem yêu cầu'
        : null;

  const iconMeta = detail ? getHeaderIcon(detail) : null;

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
          <Text style={styles.headerTitle}>Chi tiết thông báo</Text>
          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      {isLoading && !detail ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
          <Text style={styles.stateText}>Đang tải thông báo...</Text>
        </View>
      ) : errorMessage && !detail ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable style={styles.retryButton} onPress={loadDetail}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : detail && iconMeta ? (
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
                loadDetail();
              }}
              tintColor={BRAND_BLUE}
            />
          }
          showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: iconMeta.bg }]}>
                <Ionicons name={iconMeta.icon} size={19} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.categoryLabel}>{iconMeta.categoryLabel}</Text>
                <Text style={styles.timeText}>
                  {formatDateTime(detail.createdAt)}
                </Text>
              </View>
            </View>

            <Text style={styles.titleText}>{detail.title}</Text>
            <Text style={styles.bodyText}>{detail.body}</Text>

            {detail.attachments && detail.attachments.length > 0 && (
              <View style={styles.attachmentsSection}>
                <Text style={styles.attachmentsLabel}>Tệp đính kèm</Text>
                {detail.attachments.map((att) => {
                  const isImage = att.mimeType?.startsWith('image/');
                  if (isImage) {
                    return (
                      <Pressable
                        key={att.mediaId}
                        style={styles.imageAttachmentWrapper}
                        onPress={() => handleOpenAttachment(att.url)}>
                        <Image
                          source={{ uri: att.url }}
                          style={styles.attachmentImage}
                          contentFit="cover"
                        />
                      </Pressable>
                    );
                  }
                  return (
                    <Pressable
                      key={att.mediaId}
                      style={({ pressed }) => [
                        styles.attachmentRow,
                        pressed && styles.pressed,
                      ]}
                      onPress={() => handleOpenAttachment(att.url)}>
                      <View style={styles.attachmentIcon}>
                        <Ionicons name="document-text" size={18} color={BRAND_BLUE} />
                      </View>
                      <View style={styles.attachmentInfo}>
                        <Text style={styles.attachmentName} numberOfLines={1}>
                          {att.fileName}
                        </Text>
                        <Text style={styles.attachmentSize}>
                          {formatFileSize(att.fileSize)}
                        </Text>
                      </View>
                      <Ionicons name="open-outline" size={18} color={BRAND_BLUE} />
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {actionButtonLabel && (
            <Pressable
              style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
              onPress={handleActionPress}>
              <Text style={styles.actionButtonText}>{actionButtonLabel}</Text>
            </Pressable>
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    ...cardShadow,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  timeText: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  titleText: {
    fontSize: 22,
    fontWeight: '700',
    color: TEXT_DARK,
    marginBottom: 10,
    lineHeight: 29,
  },
  bodyText: {
    fontSize: 15,
    color: '#374151',
    lineHeight: 23,
  },
  attachmentsSection: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    gap: 10,
  },
  attachmentsLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: TEXT_MUTED,
  },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  attachmentIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#E5F1FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachmentInfo: {
    flex: 1,
  },
  attachmentName: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  attachmentSize: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  imageAttachmentWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
  },
  attachmentImage: {
    width: '100%',
    height: 180,
  },
  actionButton: {
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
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
