import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import { uploadMultipleMedia } from '@/services/media';
import {
  completeTask,
  explainTask,
  fetchTaskDetail,
} from '@/services/tasks';
import { LocalImageAsset, TaskStatus } from '@/types';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

const STATUS_DISPLAY: Record<
  TaskStatus,
  { label: string; icon: keyof typeof Ionicons.glyphMap; iconBg: string }
> = {
  todo: { label: 'Cần làm', icon: 'time', iconBg: BRAND_BLUE },
  overdue: { label: 'Quá hạn', icon: 'alarm', iconBg: '#EF4444' },
  done: { label: 'Hoàn thành', icon: 'checkmark-circle', iconBg: '#10B981' },
  failed: { label: 'Không hoàn thành', icon: 'alert-circle', iconBg: '#F59E0B' },
};

const EXPLAIN_REASONS = [
  { code: 'not_enough_time', label: 'Không đủ thời gian' },
  { code: 'customer_uncooperative', label: 'Khách không hợp tác' },
  { code: 'missing_info', label: 'Thiếu thông tin' },
  { code: 'other', label: 'Khác' },
] as const;

function formatDateTime(iso: string | null): string {
  if (!iso) {
    return 'Không có hạn';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${hours}:${minutes} · ${day}/${month}/${year}`;
}

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;
  const numericId = id ? Number(id) : NaN;

  const [isRefreshing, setIsRefreshing] = useState(false);

  // Complete form state
  const [completePhotos, setCompletePhotos] = useState<LocalImageAsset[]>([]);
  const [completeNote, setCompleteNote] = useState('');
  const completeClientIdRef = useRef<string>(Crypto.randomUUID());

  // Explain modal state
  const [explainModalVisible, setExplainModalVisible] = useState(false);
  const [selectedReasonCode, setSelectedReasonCode] = useState<string>(
    EXPLAIN_REASONS[0].code,
  );
  const [explainContent, setExplainContent] = useState('');
  const [explainPhotos, setExplainPhotos] = useState<LocalImageAsset[]>([]);
  const explainClientIdRef = useRef<string>(Crypto.randomUUID());

  const taskQuery = useQuery({
    queryKey: queryKeys.tasks.detail(numericId),
    queryFn: () => fetchTaskDetail(accessToken!, id!),
    enabled: Boolean(accessToken && id),
  });

  const task = taskQuery.data ?? null;
  const isLoading = taskQuery.isPending && Boolean(accessToken && id);
  const errorMessage = !id
    ? 'Thiếu mã nhiệm vụ.'
    : taskQuery.error instanceof Error
      ? taskQuery.error.message
      : taskQuery.isError
        ? 'Không thể tải chi tiết nhiệm vụ.'
        : null;

  const loadDetail = useCallback(async () => {
    if (!accessToken || !id) {
      setIsRefreshing(false);
      return;
    }
    try {
      await taskQuery.refetch();
    } finally {
      setIsRefreshing(false);
    }
  }, [accessToken, id, taskQuery]);

  const pickImage = async (
    source: 'camera' | 'library',
    target: 'complete' | 'explain',
    maxPhotos: number,
    currentCount: number,
  ) => {
    if (currentCount >= maxPhotos) {
      Alert.alert('Đã đạt giới hạn', `Tối đa ${maxPhotos} ảnh.`);
      return;
    }

    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền camera để chụp ảnh.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (!res.canceled && res.assets.length > 0) {
        const asset = res.assets[0];
        const next: LocalImageAsset = {
          uri: asset.uri,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          width: asset.width,
          height: asset.height,
        };
        if (target === 'complete') {
          setCompletePhotos((prev) => [...prev, next].slice(0, maxPhotos));
        } else {
          setExplainPhotos((prev) => [...prev, next].slice(0, maxPhotos));
        }
      }
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Cần quyền Thư viện', 'Vui lòng cấp quyền thư viện để chọn ảnh.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: maxPhotos - currentCount,
      quality: 0.8,
    });
    if (!res.canceled && res.assets.length > 0) {
      const picked = res.assets.map((a) => ({
        uri: a.uri,
        fileName: a.fileName,
        mimeType: a.mimeType,
        width: a.width,
        height: a.height,
      }));
      if (target === 'complete') {
        setCompletePhotos((prev) => [...prev, ...picked].slice(0, maxPhotos));
      } else {
        setExplainPhotos((prev) => [...prev, ...picked].slice(0, maxPhotos));
      }
    }
  };

  const handleOpenPhotoPicker = (
    target: 'complete' | 'explain',
    maxPhotos: number,
    currentCount: number,
  ) => {
    if (Platform.OS === 'web') {
      pickImage('library', target, maxPhotos, currentCount);
      return;
    }
    Alert.alert('Thêm ảnh', 'Chọn nguồn ảnh', [
      {
        text: 'Chụp ảnh',
        onPress: () => pickImage('camera', target, maxPhotos, currentCount),
      },
      {
        text: 'Chọn từ thư viện',
        onPress: () => pickImage('library', target, maxPhotos, currentCount),
      },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const completeMutation = useMutation({
    mutationFn: async (trimmedNote: string) => {
      let photoMediaIds: number[] = [];
      if (completePhotos.length > 0) {
        const uploaded = await uploadMultipleMedia(accessToken!, completePhotos, 'task');
        photoMediaIds = uploaded.map((m) => m.id);
      }

      return completeTask(accessToken!, task!.id, {
        photoMediaIds,
        note: trimmedNote,
        clientId: completeClientIdRef.current,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.tasks.detail(numericId), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
      Alert.alert('Thành công', 'Đã hoàn thành nhiệm vụ.');
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể hoàn thành',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const explainMutation = useMutation({
    mutationFn: async (trimmedContent: string) => {
      let photoMediaIds: number[] = [];
      if (explainPhotos.length > 0) {
        const uploaded = await uploadMultipleMedia(accessToken!, explainPhotos, 'task');
        photoMediaIds = uploaded.map((m) => m.id);
      }

      return explainTask(accessToken!, task!.id, {
        reasonCode: selectedReasonCode,
        content: trimmedContent,
        photoMediaIds,
        clientId: explainClientIdRef.current,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.tasks.detail(numericId), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      setExplainModalVisible(false);
      Alert.alert('Thành công', 'Đã gửi giải trình nhiệm vụ.');
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể gửi giải trình',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isCompleting = completeMutation.isPending;
  const isExplaining = explainMutation.isPending;

  const handleCompleteSubmit = () => {
    if (!accessToken || !task) return;
    const trimmedNote = completeNote.trim();
    if (!trimmedNote) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập ghi chú kết quả.');
      return;
    }
    completeMutation.mutate(trimmedNote);
  };

  const handleExplainSubmit = () => {
    if (!accessToken || !task) return;
    const trimmedContent = explainContent.trim();
    if (!trimmedContent) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập nội dung giải trình.');
      return;
    }
    explainMutation.mutate(trimmedContent);
  };

  const openExplainModal = () => {
    explainClientIdRef.current = Crypto.randomUUID();
    setSelectedReasonCode(EXPLAIN_REASONS[0].code);
    setExplainContent('');
    setExplainPhotos([]);
    setExplainModalVisible(true);
  };

  const statusMeta = task
    ? (STATUS_DISPLAY[task.status] ?? STATUS_DISPLAY.todo)
    : STATUS_DISPLAY.todo;

  const canSubmitComplete = completeNote.trim().length > 0 && !isCompleting;
  const canSubmitExplain = explainContent.trim().length > 0 && !isExplaining;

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
          <Text style={styles.headerTitle} numberOfLines={1}>
            {task?.title ?? 'Chi tiết nhiệm vụ'}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      {isLoading && !task ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={BRAND_BLUE} />
          <Text style={styles.stateText}>Đang tải chi tiết nhiệm vụ...</Text>
        </View>
      ) : errorMessage && !task ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable style={styles.retryButton} onPress={loadDetail}>
            <Text style={styles.retryButtonText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : task ? (
        <KeyboardAvoidingView
          style={styles.keyboardFlex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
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
            <Text style={styles.sectionLabel}>Nội dung</Text>
            <View style={styles.contentCard}>
              <Text style={styles.contentText}>
                {task.content?.trim() || 'Không có mô tả chi tiết.'}
              </Text>
            </View>

            <View style={styles.infoCard}>
              <View style={styles.infoRow}>
                <View style={styles.infoLeft}>
                  <View style={[styles.infoIconBox, { backgroundColor: statusMeta.iconBg }]}>
                    <Ionicons name={statusMeta.icon} size={17} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Trạng thái</Text>
                </View>
                <Text style={styles.infoValue}>{statusMeta.label}</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <View style={styles.infoLeft}>
                  <View style={[styles.infoIconBox, { backgroundColor: '#F59E0B' }]}>
                    <Ionicons name="calendar" size={17} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Hạn</Text>
                </View>
                <Text style={styles.infoValue}>{formatDateTime(task.dueAt)}</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <View style={styles.infoLeft}>
                  <View style={[styles.infoIconBox, { backgroundColor: '#6366F1' }]}>
                    <Ionicons name="person" size={17} color="#FFFFFF" />
                  </View>
                  <Text style={styles.infoLabel}>Người giao</Text>
                </View>
                <Text style={styles.infoValue}>
                  {task.assignedBy?.fullName ?? '—'}
                </Text>
              </View>
            </View>

            {task.canComplete && (
              <>
                <Text style={styles.sectionLabel}>Ảnh kết quả (tuỳ chọn)</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.photoPickerRow}>
                  {completePhotos.map((photo, index) => (
                    <View key={`${photo.uri}-${index}`} style={styles.pickedPhotoWrapper}>
                      <Image
                        source={{ uri: photo.uri }}
                        style={styles.pickedPhoto}
                        contentFit="cover"
                      />
                      <Pressable
                        style={styles.removePhotoBtn}
                        onPress={() =>
                          setCompletePhotos((prev) => prev.filter((_, i) => i !== index))
                        }
                        hitSlop={6}>
                        <Ionicons name="close" size={14} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  ))}

                  {completePhotos.length < 5 && (
                    <Pressable
                      style={({ pressed }) => [styles.addPhotoTile, pressed && styles.pressed]}
                      onPress={() =>
                        handleOpenPhotoPicker('complete', 5, completePhotos.length)
                      }>
                      <Ionicons name="camera-outline" size={24} color={BRAND_BLUE} />
                      <Text style={styles.addPhotoText}>Chụp ảnh</Text>
                    </Pressable>
                  )}
                </ScrollView>

                <Text style={styles.sectionLabel}>
                  Ghi chú <Text style={styles.requiredMark}>*</Text>
                </Text>
                <TextInput
                  style={styles.noteInput}
                  placeholder="Nhập ghi chú kết quả"
                  placeholderTextColor="#9CA3AF"
                  value={completeNote}
                  onChangeText={setCompleteNote}
                  maxLength={500}
                  multiline
                  textAlignVertical="top"
                  editable={!isCompleting}
                />
                <Text style={styles.charCounter}>{completeNote.length}/500</Text>
              </>
            )}

            {task.result && (
              <>
                <Text style={styles.sectionLabel}>Kết quả đã gửi</Text>
                <View style={styles.contentCard}>
                  <Text style={styles.subMetaText}>
                    Hoàn thành lúc: {formatDateTime(task.result.completedAt)}
                  </Text>
                  {task.result.note && (
                    <Text style={styles.contentText}>{task.result.note}</Text>
                  )}
                  {task.result.photos.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.photosRow}>
                      {task.result.photos.map((photo) => (
                        <Image
                          key={photo.mediaId}
                          source={{ uri: photo.url }}
                          style={styles.photoThumb}
                          contentFit="cover"
                        />
                      ))}
                    </ScrollView>
                  )}
                </View>
              </>
            )}

            {task.explanation && (
              <>
                <Text style={styles.sectionLabel}>Giải trình đã gửi</Text>
                <View style={styles.contentCard}>
                  <Text style={styles.reasonTitle}>{task.explanation.reasonName}</Text>
                  <Text style={styles.subMetaText}>
                    Gửi lúc: {formatDateTime(task.explanation.explainedAt)}
                  </Text>
                  {task.explanation.content && (
                    <Text style={styles.contentText}>{task.explanation.content}</Text>
                  )}
                  {task.explanation.photos.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.photosRow}>
                      {task.explanation.photos.map((photo) => (
                        <Image
                          key={photo.mediaId}
                          source={{ uri: photo.url }}
                          style={styles.photoThumb}
                          contentFit="cover"
                        />
                      ))}
                    </ScrollView>
                  )}
                </View>
              </>
            )}
          </ScrollView>

          {(task.canComplete || task.canExplain) && (
            <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
              {task.canExplain && (
                <Pressable
                  style={({ pressed }) => [styles.explainButton, pressed && styles.pressed]}
                  onPress={openExplainModal}
                  disabled={isCompleting}>
                  <Text style={styles.explainButtonText}>
                    {task.canComplete ? 'Không làm được' : 'Giải trình'}
                  </Text>
                </Pressable>
              )}

              {task.canComplete && (
                <Pressable
                  style={({ pressed }) => [
                    styles.completeButton,
                    !canSubmitComplete && styles.completeButtonDisabled,
                    pressed && canSubmitComplete && styles.pressed,
                  ]}
                  onPress={handleCompleteSubmit}
                  disabled={!canSubmitComplete}>
                  {isCompleting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.completeButtonText}>Hoàn thành</Text>
                  )}
                </Pressable>
              )}
            </SafeAreaView>
          )}

          <Modal
            visible={explainModalVisible}
            transparent
            animationType="slide"
            onRequestClose={() => {
              if (!isExplaining) setExplainModalVisible(false);
            }}>
            <KeyboardAvoidingView
              style={styles.modalWrapper}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <Pressable
                style={styles.modalBackdrop}
                onPress={() => !isExplaining && setExplainModalVisible(false)}>
                <Pressable style={styles.modalSheet} onPress={() => {}}>
                  <View style={styles.dragHandle} />

                  <View style={styles.modalHeader}>
                    <View style={styles.modalHeaderSpacer} />
                    <View style={styles.modalTitleGroup}>
                      <Text style={styles.modalTitle}>Giải trình</Text>
                      <Text style={styles.modalSubtitle}>
                        {statusMeta.label} · {formatDateTime(task.dueAt)}
                      </Text>
                    </View>
                    <Pressable
                      style={({ pressed }) => [
                        styles.modalCloseButton,
                        pressed && styles.pressed,
                      ]}
                      onPress={() => !isExplaining && setExplainModalVisible(false)}
                      hitSlop={8}>
                      <Ionicons name="close" size={20} color={BRAND_BLUE} />
                    </Pressable>
                  </View>

                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    style={styles.modalScroll}>
                    <Text style={styles.sectionLabel}>
                      Lý do <Text style={styles.requiredMark}>*</Text>
                    </Text>
                    <View style={styles.reasonCard}>
                      {EXPLAIN_REASONS.map((reason, idx) => {
                        const selected = selectedReasonCode === reason.code;
                        return (
                          <React.Fragment key={reason.code}>
                            {idx > 0 && <View style={styles.divider} />}
                            <Pressable
                              style={[
                                styles.reasonRow,
                                selected && styles.reasonRowSelected,
                              ]}
                              onPress={() => setSelectedReasonCode(reason.code)}>
                              <Text
                                style={[
                                  styles.reasonRowText,
                                  selected && styles.reasonRowTextSelected,
                                ]}>
                                {reason.label}
                              </Text>
                              {selected && (
                                <Ionicons name="checkmark" size={18} color={BRAND_BLUE} />
                              )}
                            </Pressable>
                          </React.Fragment>
                        );
                      })}
                    </View>

                    <Text style={styles.sectionLabel}>
                      Giải trình <Text style={styles.requiredMark}>*</Text>
                    </Text>
                    <TextInput
                      style={styles.explainInput}
                      placeholder="Nhập nội dung giải trình"
                      placeholderTextColor="#9CA3AF"
                      value={explainContent}
                      onChangeText={setExplainContent}
                      maxLength={500}
                      multiline
                      textAlignVertical="top"
                      editable={!isExplaining}
                    />
                    <Text style={styles.charCounter}>{explainContent.length}/500</Text>

                    <Text style={styles.sectionLabel}>Ảnh (tuỳ chọn)</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.photoPickerRow}>
                      {explainPhotos.map((photo, index) => (
                        <View key={`${photo.uri}-${index}`} style={styles.pickedPhotoWrapper}>
                          <Image
                            source={{ uri: photo.uri }}
                            style={styles.pickedPhoto}
                            contentFit="cover"
                          />
                          <Pressable
                            style={styles.removePhotoBtn}
                            onPress={() =>
                              setExplainPhotos((prev) =>
                                prev.filter((_, i) => i !== index),
                              )
                            }
                            hitSlop={6}>
                            <Ionicons name="close" size={14} color="#FFFFFF" />
                          </Pressable>
                        </View>
                      ))}

                      {explainPhotos.length < 3 && (
                        <Pressable
                          style={({ pressed }) => [
                            styles.addPhotoTile,
                            pressed && styles.pressed,
                          ]}
                          onPress={() =>
                            handleOpenPhotoPicker('explain', 3, explainPhotos.length)
                          }>
                          <Ionicons name="camera-outline" size={24} color={BRAND_BLUE} />
                          <Text style={styles.addPhotoText}>Chụp ảnh</Text>
                        </Pressable>
                      )}
                    </ScrollView>
                  </ScrollView>

                  <SafeAreaView edges={['bottom']} style={styles.modalFooter}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.submitExplainButton,
                        !canSubmitExplain && styles.completeButtonDisabled,
                        pressed && canSubmitExplain && styles.pressed,
                      ]}
                      onPress={handleExplainSubmit}
                      disabled={!canSubmitExplain}>
                      {isExplaining ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.submitExplainText}>Gửi giải trình</Text>
                      )}
                    </Pressable>
                  </SafeAreaView>
                </Pressable>
              </Pressable>
            </KeyboardAvoidingView>
          </Modal>
        </KeyboardAvoidingView>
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
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 40,
  },
  keyboardFlex: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 24,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  requiredMark: {
    color: '#DC2626',
  },
  contentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    gap: 8,
    ...cardShadow,
  },
  contentText: {
    fontSize: 15,
    color: TEXT_DARK,
    lineHeight: 22,
  },
  reasonTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  subMetaText: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  photosRow: {
    gap: 10,
    paddingTop: 4,
  },
  photoThumb: {
    width: 88,
    height: 88,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 18,
    ...cardShadow,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  infoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: '500',
    color: '#4B5563',
    textAlign: 'right',
    flexShrink: 1,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  photoPickerRow: {
    gap: 10,
    marginBottom: 16,
  },
  pickedPhotoWrapper: {
    width: 96,
    height: 96,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
  },
  pickedPhoto: {
    width: '100%',
    height: '100%',
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(17, 24, 39, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoTile: {
    width: 96,
    height: 96,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...cardShadow,
  },
  addPhotoText: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  noteInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    minHeight: 110,
    fontSize: 15,
    color: TEXT_DARK,
    ...cardShadow,
  },
  charCounter: {
    alignSelf: 'flex-end',
    fontSize: 13,
    color: '#9CA3AF',
    marginTop: 6,
    marginBottom: 12,
  },
  bottomBar: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: SCREEN_BG,
  },
  explainButton: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  explainButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#DC2626',
  },
  completeButton: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeButtonDisabled: {
    backgroundColor: '#93C5FD',
  },
  completeButtonText: {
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
  modalWrapper: {
    flex: 1,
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
    paddingBottom: 8,
    maxHeight: '88%',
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
  modalTitleGroup: {
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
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
  modalScroll: {
    flexGrow: 0,
  },
  reasonCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 16,
    ...cardShadow,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  reasonRowSelected: {
    backgroundColor: '#F8FAFC',
  },
  reasonRowText: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  reasonRowTextSelected: {
    color: BRAND_BLUE,
    fontWeight: '600',
  },
  explainInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    minHeight: 104,
    fontSize: 15,
    color: TEXT_DARK,
    ...cardShadow,
  },
  modalFooter: {
    paddingTop: 8,
    paddingBottom: 6,
  },
  submitExplainButton: {
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitExplainText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
