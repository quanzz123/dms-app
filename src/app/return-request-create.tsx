import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useRef, useState } from 'react';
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
import {
  ReturnRequestCreateFormValues,
  returnRequestCreateSchema,
} from '@/schemas';
import { UnauthorizedError } from '@/services/auth';
import { uploadMultipleMedia } from '@/services/media';
import { createReturnRequest } from '@/services/return-requests';
import { fetchVisitById } from '@/services/visits';
import { LocalImageAsset, VisitOrderItem } from '@/types';
import { formatVnd } from '@/utils/format';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

function formatOrderDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mo}/${yyyy}`;
}

export default function ReturnRequestCreateScreen() {
  const { posCustomerId, customerName, visitId } = useLocalSearchParams<{
    posCustomerId?: string;
    customerName?: string;
    visitId?: string;
  }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;

  const [selectedOrders, setSelectedOrders] = useState<VisitOrderItem[]>([]);
  const [photos, setPhotos] = useState<LocalImageAsset[]>([]);

  const [orderModalVisible, setOrderModalVisible] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [draftOrderIds, setDraftOrderIds] = useState<number[]>([]);
  const clientIdRef = useRef<string>(Crypto.randomUUID());

  const {
    control,
    handleSubmit,
    setValue,
    formState: { isValid },
  } = useForm<ReturnRequestCreateFormValues>({
    resolver: zodResolver(returnRequestCreateSchema),
    defaultValues: {
      type: 'return',
      content: '',
    },
    mode: 'onChange',
  });

  const type = useWatch({ control, name: 'type' });
  const contentValue = useWatch({ control, name: 'content' });

  const parsedCustomerId = posCustomerId ? Number(posCustomerId) : NaN;
  const parsedVisitId = visitId ? Number(visitId) : NaN;
  const hasValidVisitId = Number.isInteger(parsedVisitId) && parsedVisitId > 0;

  const visitOrdersQuery = useQuery({
    queryKey: queryKeys.visits.detail(parsedVisitId),
    queryFn: () => fetchVisitById(accessToken!, parsedVisitId),
    enabled: Boolean(accessToken && hasValidVisitId),
  });

  const visitOrders = useMemo(
    () => visitOrdersQuery.data?.orders ?? [],
    [visitOrdersQuery.data],
  );
  const isLoadingOrders = visitOrdersQuery.isFetching;
  const ordersError =
    visitOrdersQuery.error instanceof Error
      ? visitOrdersQuery.error.message
      : visitOrdersQuery.isError
        ? 'Không thể tải danh sách đơn gốc.'
        : null;

  const loadVisitOrders = () => {
    if (!accessToken || !hasValidVisitId) return;
    void visitOrdersQuery.refetch();
  };

  const pickImage = async (source: 'camera' | 'library') => {
    if (photos.length >= 5) {
      Alert.alert('Đã đạt giới hạn', 'Tối đa 5 ảnh.');
      return;
    }

    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền camera để chụp ảnh.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setPhotos((prev) => [
          ...prev,
          {
            uri: asset.uri,
            fileName: asset.fileName ?? `return-${Date.now()}.jpg`,
            mimeType: asset.mimeType ?? 'image/jpeg',
          },
        ]);
      }
      return;
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Cần quyền Thư viện ảnh', 'Vui lòng cấp quyền thư viện để chọn ảnh.');
      return;
    }
    const remaining = Math.max(1, 5 - photos.length);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 0.85,
    });
    if (!result.canceled && result.assets.length > 0) {
      const added: LocalImageAsset[] = result.assets.slice(0, remaining).map((asset, i) => ({
        uri: asset.uri,
        fileName: asset.fileName ?? `return-${Date.now()}-${i}.jpg`,
        mimeType: asset.mimeType ?? 'image/jpeg',
      }));
      setPhotos((prev) => [...prev, ...added].slice(0, 5));
    }
  };

  const handleAddPhoto = () => {
    if (photos.length >= 5) {
      Alert.alert('Đã đạt giới hạn', 'Tối đa 5 ảnh.');
      return;
    }
    Alert.alert('Thêm ảnh', 'Chọn nguồn ảnh', [
      { text: 'Chụp ảnh', onPress: () => pickImage('camera') },
      { text: 'Chọn từ thư viện', onPress: () => pickImage('library') },
      { text: 'Huỷ', style: 'cancel' },
    ]);
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return visitOrders;
    return visitOrders.filter((item) => item.code.toLowerCase().includes(q));
  }, [orderSearch, visitOrders]);

  const handleOpenOrderModal = () => {
    setDraftOrderIds(selectedOrders.map((o) => o.posInvoiceId));
    setOrderSearch('');
    setOrderModalVisible(true);
    if (
      visitOrders.length === 0 &&
      Number.isInteger(parsedVisitId) &&
      parsedVisitId > 0
    ) {
      loadVisitOrders();
    }
  };

  const toggleDraftOrder = (posInvoiceId: number) => {
    setDraftOrderIds((prev) =>
      prev.includes(posInvoiceId)
        ? prev.filter((id) => id !== posInvoiceId)
        : [...prev, posInvoiceId],
    );
  };

  const handleConfirmOrder = () => {
    const next = visitOrders.filter((o) => draftOrderIds.includes(o.posInvoiceId));
    setSelectedOrders(next);
    setOrderModalVisible(false);
  };

  const createReturnMutation = useMutation({
    mutationFn: async (values: ReturnRequestCreateFormValues) => {
      const uploaded = await uploadMultipleMedia(accessToken!, photos, 'return-request');
      const photoMediaIds = uploaded.map((item) => item.id);

      const hasVisit = Number.isInteger(parsedVisitId) && parsedVisitId > 0;
      return createReturnRequest(accessToken!, {
        clientId: clientIdRef.current,
        type: values.type,
        posCustomerId: parsedCustomerId,
        source: hasVisit ? 'visit' : 'customer_detail',
        visitId: hasVisit ? parsedVisitId : undefined,
        content: values.content.trim(),
        photoMediaIds,
        posInvoiceId:
          selectedOrders.length === 1 ? selectedOrders[0].posInvoiceId : undefined,
        posInvoiceIds:
          selectedOrders.length > 1
            ? selectedOrders.slice(0, 20).map((o) => o.posInvoiceId)
            : undefined,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.returnRequests.all });
      Alert.alert('Thành công', 'Đã gửi yêu cầu trả hàng / bảo hành.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể gửi yêu cầu',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isSubmitting = createReturnMutation.isPending;

  const canSubmit =
    Boolean(accessToken) &&
    Number.isInteger(parsedCustomerId) &&
    parsedCustomerId > 0 &&
    isValid &&
    photos.length >= 1 &&
    !isSubmitting;

  const onSubmit = (values: ReturnRequestCreateFormValues) => {
    if (!accessToken || !canSubmit) return;
    createReturnMutation.mutate(values);
  };

  const subtitle = [
    customerName?.trim() || 'Khách hàng',
    visitId ? 'từ lượt ghé' : null,
  ]
    .filter(Boolean)
    .join(' · ');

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
            <Text style={styles.headerTitle} numberOfLines={1}>
              Yêu cầu trả hàng / bảo hành
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {subtitle}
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
          {/* Segmented control: Trả hàng / Bảo hành */}
          <View style={styles.segmentedControl}>
            <Pressable
              style={[
                styles.segmentBtn,
                type === 'return' && styles.segmentBtnActive,
              ]}
              onPress={() => setValue('type', 'return')}>
              <Text
                style={[
                  styles.segmentText,
                  type === 'return' && styles.segmentTextActive,
                ]}>
                Trả hàng
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.segmentBtn,
                type === 'warranty' && styles.segmentBtnActive,
              ]}
              onPress={() => setValue('type', 'warranty')}>
              <Text
                style={[
                  styles.segmentText,
                  type === 'warranty' && styles.segmentTextActive,
                ]}>
                Bảo hành
              </Text>
            </Pressable>
          </View>

          {/* Đơn gốc (tuỳ chọn) */}
          <Text style={styles.sectionLabel}>Đơn gốc (tuỳ chọn)</Text>
          <Pressable
            style={({ pressed }) => [styles.orderCard, pressed && styles.pressed]}
            onPress={handleOpenOrderModal}>
            <View style={styles.orderIconBox}>
              <Ionicons name="document-text" size={18} color="#FFFFFF" />
            </View>
            <Text style={styles.orderText} numberOfLines={1}>
              {selectedOrders.length > 0
                ? selectedOrders.map((o) => o.code).join(', ')
                : 'Chọn đơn gốc'}
            </Text>
            {selectedOrders.length > 0 && (
              <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
            )}
          </Pressable>

          {/* Nội dung * */}
          <Text style={styles.sectionLabel}>
            Nội dung <Text style={styles.requiredMark}>*</Text>
          </Text>
          <Controller
            control={control}
            name="content"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                style={styles.contentInput}
                placeholder="Mô tả sản phẩm và lý do trả hàng / bảo hành..."
                placeholderTextColor="#9CA3AF"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
                maxLength={500}
                multiline
                textAlignVertical="top"
                editable={!isSubmitting}
              />
            )}
          />
          <Text style={styles.charCounter}>{contentValue.length}/500</Text>

          {/* Ảnh * (ít nhất 1) */}
          <Text style={styles.sectionLabel}>
            Ảnh <Text style={styles.requiredMark}>*</Text> (ít nhất 1)
          </Text>
          <View style={styles.photosGrid}>
            {photos.map((photo, idx) => (
              <View key={`${photo.uri}-${idx}`} style={styles.photoThumbWrap}>
                <Image
                  source={{ uri: photo.uri }}
                  style={styles.photoThumb}
                  contentFit="cover"
                />
                <Pressable
                  style={styles.removePhotoBtn}
                  onPress={() =>
                    setPhotos((prev) => prev.filter((_, i) => i !== idx))
                  }
                  hitSlop={6}>
                  <Ionicons name="close" size={13} color="#FFFFFF" />
                </Pressable>
              </View>
            ))}

            {photos.length < 5 && (
              <Pressable
                style={({ pressed }) => [styles.addPhotoTile, pressed && styles.pressed]}
                onPress={handleAddPhoto}
                disabled={isSubmitting}>
                <Ionicons name="camera-outline" size={24} color={BRAND_BLUE} />
                <Text style={styles.addPhotoText}>Chụp ảnh</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
          <Pressable
            style={({ pressed }) => [
              styles.submitBtn,
              !canSubmit && styles.submitBtnDisabled,
              pressed && canSubmit && styles.pressed,
            ]}
            disabled={!canSubmit}
            onPress={() => void handleSubmit(onSubmit)()}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Gửi yêu cầu</Text>
            )}
          </Pressable>
        </SafeAreaView>
      </KeyboardAvoidingView>

      {/* Modal chọn đơn gốc */}
      <Modal
        visible={orderModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setOrderModalVisible(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable
            style={styles.modalOverlay}
            onPress={() => setOrderModalVisible(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalGrabber} />

            <View style={styles.modalHeader}>
              <Pressable
                style={({ pressed }) => [
                  styles.modalCircleBtn,
                  draftOrderIds.length > 0 && styles.modalConfirmCircleBtn,
                  pressed && styles.pressed,
                ]}
                onPress={handleConfirmOrder}
                accessibilityRole="button"
                accessibilityLabel="Xác nhận đơn gốc">
                <Ionicons
                  name="checkmark"
                  size={18}
                  color={draftOrderIds.length > 0 ? '#FFFFFF' : '#9CA3AF'}
                />
              </Pressable>

              <Text style={styles.modalTitle}>Chọn đơn gốc</Text>

              <Pressable
                style={({ pressed }) => [styles.modalCircleBtn, pressed && styles.pressed]}
                onPress={() => setOrderModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Đóng">
                <Ionicons name="close" size={18} color={BRAND_BLUE} />
              </Pressable>
            </View>

            <View style={styles.modalSearchBox}>
              <Ionicons name="search" size={17} color="#9CA3AF" />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Tìm theo mã đơn"
                placeholderTextColor="#9CA3AF"
                value={orderSearch}
                onChangeText={setOrderSearch}
                autoCapitalize="characters"
              />
              {orderSearch.length > 0 && (
                <Pressable onPress={() => setOrderSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={17} color="#9CA3AF" />
                </Pressable>
              )}
            </View>

            <ScrollView
              style={styles.modalList}
              contentContainerStyle={styles.modalListContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {isLoadingOrders ? (
                <View style={styles.modalStateBox}>
                  <ActivityIndicator size="small" color={BRAND_BLUE} />
                  <Text style={styles.modalStateText}>Đang tải đơn hàng...</Text>
                </View>
              ) : ordersError ? (
                <View style={styles.modalStateBox}>
                  <Text style={styles.modalErrorText}>{ordersError}</Text>
                  <Pressable style={styles.modalRetryBtn} onPress={loadVisitOrders}>
                    <Text style={styles.modalRetryText}>Thử lại</Text>
                  </Pressable>
                </View>
              ) : filteredOrders.length === 0 ? (
                <View style={styles.modalStateBox}>
                  <Ionicons name="receipt-outline" size={32} color="#9CA3AF" />
                  <Text style={styles.modalStateText}>
                    {orderSearch.trim()
                      ? 'Không tìm thấy đơn phù hợp.'
                      : 'Chưa có đơn hàng nào trong lượt ghé này.'}
                  </Text>
                </View>
              ) : (
                filteredOrders.map((order) => {
                  const isSelected = draftOrderIds.includes(order.posInvoiceId);
                  const metaParts = [
                    order.itemCount !== undefined ? `${order.itemCount} mặt hàng` : null,
                    formatOrderDate(order.createdAt),
                    order.totalAmount !== null && order.totalAmount !== undefined
                      ? formatVnd(order.totalAmount)
                      : null,
                  ].filter(Boolean);

                  return (
                    <Pressable
                      key={order.posInvoiceId}
                      style={({ pressed }) => [
                        styles.modalOrderCard,
                        isSelected && styles.modalOrderCardSelected,
                        pressed && styles.pressed,
                      ]}
                      onPress={() => toggleDraftOrder(order.posInvoiceId)}>
                      <View style={styles.modalOrderInfo}>
                        <Text style={styles.modalOrderCode}>{order.code}</Text>
                        {metaParts.length > 0 && (
                          <Text style={styles.modalOrderMeta}>
                            {metaParts.join(' · ')}
                          </Text>
                        )}
                      </View>
                      {isSelected && (
                        <Ionicons name="checkmark-circle" size={22} color={BRAND_BLUE} />
                      )}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 999,
    padding: 3,
    marginBottom: 18,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    ...cardShadow,
  },
  segmentText: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_MUTED,
  },
  segmentTextActive: {
    color: TEXT_DARK,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_MUTED,
    marginBottom: 8,
  },
  requiredMark: {
    color: '#DC2626',
  },
  orderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
    marginBottom: 18,
    ...cardShadow,
  },
  orderIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  contentInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    minHeight: 120,
    fontSize: 15,
    color: TEXT_DARK,
    ...cardShadow,
  },
  charCounter: {
    alignSelf: 'flex-end',
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 6,
    marginBottom: 14,
  },
  photosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  photoThumbWrap: {
    position: 'relative',
    width: 104,
    height: 104,
  },
  photoThumb: {
    width: 104,
    height: 104,
    borderRadius: 16,
    backgroundColor: '#E5E7EB',
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoTile: {
    width: 104,
    height: 104,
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
  submitBtn: {
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    backgroundColor: '#93C5FD',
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
    maxHeight: '78%',
    minHeight: 360,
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
  modalCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  modalConfirmCircleBtn: {
    backgroundColor: BRAND_BLUE,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
    marginBottom: 14,
    ...cardShadow,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 15,
    color: TEXT_DARK,
  },
  modalList: {
    flexGrow: 0,
  },
  modalListContent: {
    gap: 10,
    paddingBottom: 8,
  },
  modalOrderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    gap: 10,
    ...cardShadow,
  },
  modalOrderCardSelected: {
    borderColor: BRAND_BLUE,
    backgroundColor: '#F0F7FF',
  },
  modalOrderInfo: {
    flex: 1,
    gap: 4,
  },
  modalOrderCode: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  modalOrderMeta: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  modalStateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    gap: 10,
  },
  modalStateText: {
    fontSize: 14,
    color: TEXT_MUTED,
    textAlign: 'center',
  },
  modalErrorText: {
    fontSize: 14,
    color: '#DC2626',
    textAlign: 'center',
  },
  modalRetryBtn: {
    backgroundColor: BRAND_BLUE,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 18,
  },
  modalRetryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
});
