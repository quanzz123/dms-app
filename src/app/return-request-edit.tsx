import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { ReturnRequestEditFormValues, returnRequestEditSchema } from '@/schemas';
import { UnauthorizedError } from '@/services/auth';
import { uploadMultipleMedia } from '@/services/media';
import {
  updateReturnRequest,
} from '@/services/return-requests';
import { LocalImageAsset, ReturnRequestItem, ReturnRequestOrder } from '@/types';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

type EditablePhoto =
  | { key: string; kind: 'remote'; mediaId: number; url: string }
  | { key: string; kind: 'local'; asset: LocalImageAsset };

function formatDateTime(iso: string | null): string {
  if (!iso) {
    return '';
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

export default function ReturnRequestEditScreen() {
  const { data } = useLocalSearchParams<{ data?: string }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;

  const initialItem = useMemo<ReturnRequestItem | null>(() => {
    if (!data) return null;
    try {
      return JSON.parse(data) as ReturnRequestItem;
    } catch {
      return null;
    }
  }, [data]);

  const initialOrders: ReturnRequestOrder[] = useMemo(() => {
    if (!initialItem) return [];
    if (initialItem.orders && initialItem.orders.length > 0) {
      return initialItem.orders;
    }
    return initialItem.order ? [initialItem.order] : [];
  }, [initialItem]);

  const [orders, setOrders] = useState<ReturnRequestOrder[]>(initialOrders);
  const [photos, setPhotos] = useState<EditablePhoto[]>(() =>
    (initialItem?.photos ?? []).map((p) => ({
      key: `remote-${p.mediaId}`,
      kind: 'remote',
      mediaId: p.mediaId,
      url: p.url,
    })),
  );

  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm<ReturnRequestEditFormValues>({
    resolver: zodResolver(returnRequestEditSchema),
    defaultValues: {
      content: initialItem?.content ?? '',
    },
    mode: 'onChange',
  });

  const contentValue = useWatch({ control, name: 'content' });
  const [orderModalVisible, setOrderModalVisible] = useState(false);
  const [orderIdInput, setOrderIdInput] = useState(
    initialOrders[0]?.posInvoiceId ? String(initialOrders[0].posInvoiceId) : '',
  );

  const saveReturnMutation = useMutation({
    mutationFn: async (trimmedContent: string) => {
      const remoteIds = photos
        .filter((p): p is Extract<EditablePhoto, { kind: 'remote' }> => p.kind === 'remote')
        .map((p) => p.mediaId);

      const localAssets = photos
        .filter((p): p is Extract<EditablePhoto, { kind: 'local' }> => p.kind === 'local')
        .map((p) => p.asset);

      let uploadedIds: number[] = [];
      if (localAssets.length > 0) {
        const uploaded = await uploadMultipleMedia(
          accessToken!,
          localAssets,
          'return-request',
        );
        uploadedIds = uploaded.map((m) => m.id);
      }

      const photoMediaIds = [...remoteIds, ...uploadedIds].slice(0, 5);
      const posInvoiceIds = orders.map((o) => o.posInvoiceId);

      return updateReturnRequest(accessToken!, initialItem!.id, {
        content: trimmedContent,
        photoMediaIds,
        posInvoiceIds,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.returnRequests.all });
      Alert.alert('Thành công', 'Đã cập nhật yêu cầu.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể cập nhật',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isSaving = saveReturnMutation.isPending;

  if (!initialItem) {
    return (
      <View style={styles.root}>
        <SafeAreaView edges={['top']} style={styles.safeTop}>
          <View style={styles.headerRow}>
            <Pressable style={styles.backButton} onPress={() => router.back()}>
              <Ionicons name="chevron-back" size={22} color={BRAND_BLUE} />
            </Pressable>
            <Text style={styles.headerTitle}>Sửa yêu cầu</Text>
            <View style={styles.headerSpacer} />
          </View>
        </SafeAreaView>
        <View style={styles.centerState}>
          <Text style={styles.errorText}>Không tìm thấy dữ liệu yêu cầu.</Text>
        </View>
      </View>
    );
  }

  const pickImage = async (source: 'camera' | 'library') => {
    if (photos.length >= 5) {
      Alert.alert('Đã đạt giới hạn', 'Tối đa 5 ảnh.');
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
        setPhotos((prev) =>
          [
            ...prev,
            {
              key: `local-${Date.now()}-${Math.random()}`,
              kind: 'local' as const,
              asset: {
                uri: asset.uri,
                fileName: asset.fileName,
                mimeType: asset.mimeType,
                width: asset.width,
                height: asset.height,
              },
            },
          ].slice(0, 5),
        );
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
      selectionLimit: 5 - photos.length,
      quality: 0.8,
    });
    if (!res.canceled && res.assets.length > 0) {
      const picked: EditablePhoto[] = res.assets.map((a, idx) => ({
        key: `local-${Date.now()}-${idx}-${Math.random()}`,
        kind: 'local',
        asset: {
          uri: a.uri,
          fileName: a.fileName,
          mimeType: a.mimeType,
          width: a.width,
          height: a.height,
        },
      }));
      setPhotos((prev) => [...prev, ...picked].slice(0, 5));
    }
  };

  const handleAddPhoto = () => {
    if (Platform.OS === 'web') {
      pickImage('library');
      return;
    }
    Alert.alert('Thêm ảnh', 'Chọn nguồn ảnh', [
      { text: 'Chụp ảnh', onPress: () => pickImage('camera') },
      { text: 'Chọn từ thư viện', onPress: () => pickImage('library') },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const onSubmit = (values: ReturnRequestEditFormValues) => {
    if (!accessToken) return;
    if (photos.length === 0) {
      Alert.alert('Thiếu ảnh', 'Vui lòng giữ hoặc tải lên ít nhất 1 ảnh.');
      return;
    }
    saveReturnMutation.mutate(values.content.trim());
  };

  const isEditable = initialItem.status === 'pending';
  const typeLabel = initialItem.type === 'warranty' ? 'Bảo hành' : 'Trả hàng';
  const typeIcon: keyof typeof Ionicons.glyphMap =
    initialItem.type === 'warranty' ? 'shield-checkmark' : 'return-down-back';
  const statusDisplay =
    initialItem.status === 'processed'
      ? {
          label: 'Đã xử lý',
          icon: 'checkmark-circle' as const,
          iconBg: '#10B981',
          badgeBg: '#D1FAE5',
          badgeText: '#059669',
        }
      : initialItem.status === 'rejected'
        ? {
            label: 'Từ chối',
            icon: 'close-circle' as const,
            iconBg: '#EF4444',
            badgeBg: '#FEE2E2',
            badgeText: '#DC2626',
          }
        : {
            label: 'Chờ xử lý',
            icon: 'time' as const,
            iconBg: '#F59E0B',
            badgeBg: '#FEF3C7',
            badgeText: '#B45309',
          };
  const canSubmit = contentValue.trim().length > 0 && photos.length > 0 && !isSaving;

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
            <Text style={styles.headerTitle}>
              {isEditable ? 'Sửa yêu cầu' : 'Chi tiết yêu cầu'}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {initialItem.customer?.name ?? 'Khách hàng'}
            </Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={styles.keyboardFlex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Read-only Info Card */}
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <View style={[styles.infoIconBox, { backgroundColor: BRAND_BLUE }]}>
                  <Ionicons name={typeIcon} size={17} color="#FFFFFF" />
                </View>
                <Text style={styles.infoLabel}>Loại</Text>
              </View>
              <Text style={styles.infoValue}>
                {typeLabel} · {initialItem.code}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <View style={[styles.infoIconBox, { backgroundColor: statusDisplay.iconBg }]}>
                  <Ionicons name={statusDisplay.icon} size={17} color="#FFFFFF" />
                </View>
                <Text style={styles.infoLabel}>Trạng thái</Text>
              </View>
              <View style={[styles.pendingBadge, { backgroundColor: statusDisplay.badgeBg }]}>
                <Text style={[styles.pendingBadgeText, { color: statusDisplay.badgeText }]}>
                  {statusDisplay.label}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <View style={[styles.infoIconBox, { backgroundColor: '#6366F1' }]}>
                  <Ionicons name="calendar" size={17} color="#FFFFFF" />
                </View>
                <Text style={styles.infoLabel}>Thời gian</Text>
              </View>
              <Text style={styles.infoValue}>
                {formatDateTime(initialItem.createdAt)}
              </Text>
            </View>
          </View>

          {/* Đơn gốc (tuỳ chọn) */}
          <Text style={styles.sectionLabel}>
            {isEditable ? 'Đơn gốc (tuỳ chọn)' : 'Đơn gốc'}
          </Text>
          <View style={styles.orderCard}>
            <View style={styles.orderLeft}>
              <View style={styles.orderIconBox}>
                <Ionicons name="document-text" size={18} color="#FFFFFF" />
              </View>
              <View style={styles.orderTextBox}>
                <Text style={styles.orderCode}>
                  {orders.length > 0
                    ? orders.map((o) => o.code).join(', ')
                    : 'Chưa gắn đơn gốc'}
                </Text>
                <Text style={styles.orderSub}>
                  {orders.length > 0
                    ? `${orders.length} đơn được gắn`
                    : isEditable
                      ? 'Bấm Đổi để gắn hoặc thay đổi đơn'
                      : 'Không có đơn gốc'}
                </Text>
              </View>
            </View>
            {isEditable && (
              <Pressable
                style={styles.changeOrderBtn}
                onPress={() => {
                  setOrderIdInput(
                    orders[0]?.posInvoiceId ? String(orders[0].posInvoiceId) : '',
                  );
                  setOrderModalVisible(true);
                }}
                hitSlop={8}>
                <Text style={styles.changeOrderText}>Đổi</Text>
                <Ionicons name="chevron-forward" size={15} color={BRAND_BLUE} />
              </Pressable>
            )}
          </View>

          {/* Nội dung */}
          <Text style={styles.sectionLabel}>
            Nội dung {isEditable && <Text style={styles.requiredMark}>*</Text>}
          </Text>
          {isEditable ? (
            <>
              <Controller
                control={control}
                name="content"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={styles.noteInput}
                    placeholder="Nhập nội dung yêu cầu..."
                    placeholderTextColor="#9CA3AF"
                    value={value}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    maxLength={500}
                    multiline
                    textAlignVertical="top"
                    editable={!isSaving}
                  />
                )}
              />
              <Text style={styles.charCounter}>{contentValue.length}/500</Text>
            </>
          ) : (
            <View style={styles.readOnlyCard}>
              <Text style={styles.readOnlyText}>{initialItem.content}</Text>
            </View>
          )}

          {/* Kết quả xử lý / từ chối (nếu có) */}
          {!isEditable && (initialItem.returnCode || initialItem.handleNote || initialItem.rejectReason) && (
            <>
              <Text style={styles.sectionLabel}>Kết quả xử lý</Text>
              <View style={styles.readOnlyCard}>
                {initialItem.returnCode && (
                  <Text style={styles.readOnlyMeta}>
                    Mã phiếu trả: <Text style={styles.readOnlyBold}>{initialItem.returnCode}</Text>
                  </Text>
                )}
                {initialItem.handleNote && (
                  <Text style={styles.readOnlyText}>{initialItem.handleNote}</Text>
                )}
                {initialItem.rejectReason && (
                  <Text style={[styles.readOnlyText, { color: '#DC2626' }]}>
                    Lý do từ chối: {initialItem.rejectReason}
                  </Text>
                )}
              </View>
            </>
          )}

          {/* Ảnh */}
          <Text style={styles.sectionLabel}>
            Ảnh {isEditable && <Text style={styles.requiredMark}>*</Text>}{' '}
            {isEditable ? '(ít nhất 1)' : ''}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.photoPickerRow}>
            {photos.map((photo) => (
              <View key={photo.key} style={styles.pickedPhotoWrapper}>
                <Image
                  source={{ uri: photo.kind === 'remote' ? photo.url : photo.asset.uri }}
                  style={styles.pickedPhoto}
                  contentFit="cover"
                />
                {isEditable && (
                  <Pressable
                    style={styles.removePhotoBtn}
                    onPress={() =>
                      setPhotos((prev) => prev.filter((p) => p.key !== photo.key))
                    }
                    hitSlop={6}>
                    <Ionicons name="close" size={14} color="#FFFFFF" />
                  </Pressable>
                )}
              </View>
            ))}

            {isEditable && photos.length < 5 && (
              <Pressable
                style={({ pressed }) => [styles.addPhotoTile, pressed && styles.pressed]}
                onPress={handleAddPhoto}>
                <Ionicons name="camera-outline" size={24} color={BRAND_BLUE} />
                <Text style={styles.addPhotoText}>Chụp thêm</Text>
              </Pressable>
            )}
          </ScrollView>
        </ScrollView>

        {isEditable && (
          <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
            <Pressable
              style={({ pressed }) => [
                styles.saveButton,
                !canSubmit && styles.saveButtonDisabled,
                pressed && canSubmit && styles.pressed,
              ]}
              onPress={() => void handleSubmit(onSubmit)()}
              disabled={!canSubmit || !isValid}>
              {isSaving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveButtonText}>Lưu thay đổi</Text>
              )}
            </Pressable>
          </SafeAreaView>
        )}
      </KeyboardAvoidingView>

      {/* Order Change Modal */}
      <Modal
        visible={orderModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setOrderModalVisible(false)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setOrderModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Đổi đơn gốc</Text>
            <Text style={styles.modalSubtitle}>
              Nhập mã ID hóa đơn POS (posInvoiceId) hoặc bỏ trống để không gắn đơn.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ví dụ: 31"
              placeholderTextColor="#9CA3AF"
              value={orderIdInput}
              onChangeText={setOrderIdInput}
              keyboardType="number-pad"
            />
            <View style={styles.modalActions}>
              <Pressable
                style={styles.modalClearBtn}
                onPress={() => {
                  setOrders([]);
                  setOrderModalVisible(false);
                }}>
                <Text style={styles.modalClearText}>Bỏ gắn đơn</Text>
              </Pressable>
              <Pressable
                style={styles.modalApplyBtn}
                onPress={() => {
                  const parsed = Number(orderIdInput.trim());
                  if (!orderIdInput.trim()) {
                    setOrders([]);
                    setOrderModalVisible(false);
                    return;
                  }
                  if (!Number.isInteger(parsed) || parsed <= 0) {
                    Alert.alert('Không hợp lệ', 'Vui lòng nhập posInvoiceId hợp lệ.');
                    return;
                  }
                  setOrders([{ posInvoiceId: parsed, code: `HD #${parsed}` }]);
                  setOrderModalVisible(false);
                }}>
                <Text style={styles.modalApplyText}>Xác nhận</Text>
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
  pendingBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  pendingBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B45309',
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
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
  orderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 18,
    gap: 12,
    ...cardShadow,
  },
  orderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  orderIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderTextBox: {
    flex: 1,
  },
  orderCode: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  orderSub: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  changeOrderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  changeOrderText: {
    fontSize: 14,
    fontWeight: '600',
    color: BRAND_BLUE,
  },
  noteInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    minHeight: 112,
    fontSize: 15,
    color: TEXT_DARK,
    ...cardShadow,
  },
  readOnlyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
    gap: 6,
    ...cardShadow,
  },
  readOnlyText: {
    fontSize: 15,
    color: TEXT_DARK,
    lineHeight: 22,
  },
  readOnlyMeta: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  readOnlyBold: {
    fontWeight: '700',
    color: TEXT_DARK,
  },
  charCounter: {
    alignSelf: 'flex-end',
    fontSize: 13,
    color: '#9CA3AF',
    marginTop: 6,
    marginBottom: 14,
  },
  photoPickerRow: {
    gap: 10,
    paddingBottom: 8,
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
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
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
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: SCREEN_BG,
  },
  saveButton: {
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: '#93C5FD',
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  errorText: {
    fontSize: 14,
    color: '#DC2626',
  },
  pressed: {
    opacity: 0.85,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
  },
  modalInput: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    fontSize: 15,
    color: TEXT_DARK,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalClearBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalClearText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#DC2626',
  },
  modalApplyBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalApplyText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
