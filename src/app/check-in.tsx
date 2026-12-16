import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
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
import { UnauthorizedError } from '@/services/auth';
import { fetchCustomerNotes } from '@/services/customers';
import { LocalImageAsset, uploadMultipleMedia } from '@/services/media';
import { RouteDayStop } from '@/services/route-days';
import {
  checkInVisit,
  fetchVisitExceptionReasons,
  fetchVisitSettings,
  VisitSettings,
} from '@/services/visits';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

function formatDistance(meters: number): string {
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${km.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
  }
  return `${meters}m`;
}

function getDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export default function CheckInScreen() {
  const { stopData, totalStops } = useLocalSearchParams<{
    stopData?: string;
    totalStops?: string;
  }>();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accessToken = session?.accessToken;

  const stop = useMemo<RouteDayStop | null>(() => {
    if (!stopData) return null;
    try {
      return JSON.parse(stopData) as RouteDayStop;
    } catch {
      return null;
    }
  }, [stopData]);

  const [selectedReasonCode, setSelectedReasonCode] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number | null;
    isMockLocation: boolean;
    capturedAt: string;
  } | null>(null);
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);

  const [photos, setPhotos] = useState<LocalImageAsset[]>([]);
  const [note, setNote] = useState('');
  const clientIdRef = useRef<string>(Crypto.randomUUID());

  const visitSettingsQuery = useQuery({
    queryKey: ['visits', 'settings'],
    queryFn: () => fetchVisitSettings(accessToken!),
    enabled: Boolean(accessToken),
  });

  const exceptionReasonsQuery = useQuery({
    queryKey: ['visits', 'exceptionReasons'],
    queryFn: () => fetchVisitExceptionReasons(accessToken!),
    enabled: Boolean(accessToken),
  });

  const customerNotesCountQuery = useQuery({
    queryKey: [...queryKeys.customers.notes(stop?.posCustomerId ?? 0), 'count'],
    queryFn: () => fetchCustomerNotes(accessToken!, stop!.posCustomerId, { limit: 1 }),
    enabled: Boolean(accessToken && stop?.posCustomerId),
  });

  const visitSettings = visitSettingsQuery.data ?? null;
  const exceptionReasons = exceptionReasonsQuery.data ?? [];
  const notesTotal = customerNotesCountQuery.data?.meta.total ?? null;

  const acquireGpsWithSettings = useCallback(
    async (settings: VisitSettings | null, isActive?: () => boolean) => {
      const checkActive = isActive ?? (() => true);
      setGpsStatus('loading');
      setGpsErrorMsg(null);

      try {
        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!checkActive()) return;
        if (!servicesEnabled) {
          setGpsStatus('error');
          setGpsErrorMsg('Dịch vụ định vị (GPS) đang tắt.');
          return;
        }

        const perm = await Location.requestForegroundPermissionsAsync();
        if (!checkActive()) return;
        if (!perm.granted) {
          setGpsStatus('error');
          setGpsErrorMsg('Chưa cấp quyền truy cập vị trí.');
          return;
        }

        const maxAccuracy = settings?.maxAccuracyM ?? 50;
        const retryMs = Math.max(1, settings?.retrySeconds ?? 3) * 1000;
        const waitMs = Math.max(5, settings?.gpsWaitSeconds ?? 30) * 1000;
        const deadline = Date.now() + waitMs;

        let bestCoords: {
          latitude: number;
          longitude: number;
          accuracy: number | null;
          isMockLocation: boolean;
          capturedAt: string;
        } | null = null;

        while (checkActive()) {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          });
          if (!checkActive()) return;

          const current = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy ?? null,
            isMockLocation: Boolean(pos.mocked),
            capturedAt: pos.timestamp
              ? new Date(pos.timestamp).toISOString()
              : new Date().toISOString(),
          };

          if (
            !bestCoords ||
            (current.accuracy !== null &&
              (bestCoords.accuracy === null || current.accuracy < bestCoords.accuracy))
          ) {
            bestCoords = current;
          }

          if (current.accuracy !== null && current.accuracy <= maxAccuracy) {
            break;
          }

          if (Date.now() >= deadline) {
            break;
          }

          await new Promise((resolve) => setTimeout(resolve, retryMs));
        }

        if (!checkActive()) return;
        if (bestCoords) {
          setCoords(bestCoords);
          setGpsStatus('ready');
        } else {
          setGpsStatus('error');
          setGpsErrorMsg('Không thể lấy tín hiệu GPS. Bấm để thử lại.');
        }
      } catch {
        if (!checkActive()) return;
        setGpsStatus('error');
        setGpsErrorMsg('Không thể lấy tín hiệu GPS. Bấm để thử lại.');
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void acquireGpsWithSettings(visitSettings, () => active);
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [acquireGpsWithSettings, visitSettings]);

  const pickPhoto = async (source: 'camera' | 'library') => {
    if (photos.length >= 3) {
      Alert.alert('Đã đạt giới hạn', 'Tối đa 3 ảnh mặt tiền.');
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
        const a = res.assets[0];
        setPhotos((prev) =>
          [
            ...prev,
            {
              uri: a.uri,
              fileName: a.fileName,
              mimeType: a.mimeType,
              width: a.width,
              height: a.height,
            },
          ].slice(0, 3),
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
      selectionLimit: 3 - photos.length,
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
      setPhotos((prev) => [...prev, ...picked].slice(0, 3));
    }
  };

  const handleAddPhoto = () => {
    if (Platform.OS === 'web') {
      pickPhoto('library');
      return;
    }
    Alert.alert('Ảnh mặt tiền', 'Chọn nguồn ảnh', [
      { text: 'Chụp ảnh', onPress: () => pickPhoto('camera') },
      { text: 'Chọn từ thư viện', onPress: () => pickPhoto('library') },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const customerLoc = stop?.customer?.location;
  const distanceMeters =
    coords && customerLoc
      ? getDistanceMeters(
          coords.latitude,
          coords.longitude,
          customerLoc.latitude,
          customerLoc.longitude,
        )
      : null;

  const radiusM = visitSettings?.radiusM ?? 100;
  const maxAccuracyM = visitSettings?.maxAccuracyM ?? 50;
  const isOutsideRadius = distanceMeters !== null && distanceMeters > radiusM;
  const isLowAccuracy =
    coords?.accuracy !== null &&
    coords?.accuracy !== undefined &&
    coords.accuracy > maxAccuracyM;
  const selectedReason =
    exceptionReasons.find((r) => r.code === selectedReasonCode) ?? null;
  const checkInMutation = useMutation({
    mutationFn: async () => {
      const uploaded = await uploadMultipleMedia(accessToken!, photos, 'checkin');
      const photoMediaIds = uploaded.map((m) => m.id);

      const clientGpsStatus = !stop!.customer?.location
        ? undefined
        : isLowAccuracy
          ? 'weak_gps'
          : isOutsideRadius
            ? 'outside'
            : 'inside';

      const trimmedNote = note.trim();

      return checkInVisit(accessToken!, {
        latitude: coords!.latitude,
        longitude: coords!.longitude,
        accuracyM: Math.round((coords!.accuracy ?? 0) * 10) / 10,
        clientId: clientIdRef.current,
        stopId: stop!.id,
        capturedAt: new Date().toISOString(),
        isMockLocation: coords!.isMockLocation,
        clientGpsStatus,
        exceptionReasonCode:
          isOutsideRadius && selectedReasonCode ? selectedReasonCode : undefined,
        exceptionNote:
          isOutsideRadius && selectedReason?.requiresNote && trimmedNote
            ? trimmedNote
            : undefined,
        note: trimmedNote || undefined,
        photoMediaIds,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      router.replace('/check-out');
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể Check-in',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isSubmitting = checkInMutation.isPending;

  const noteSatisfied =
    !isOutsideRadius || !selectedReason?.requiresNote || note.trim().length > 0;
  const canCheckIn =
    gpsStatus === 'ready' &&
    coords !== null &&
    stop !== null &&
    photos.length > 0 &&
    (!isOutsideRadius || selectedReasonCode !== null) &&
    noteSatisfied &&
    !isSubmitting;

  const handleCheckInPress = () => {
    if (!canCheckIn || !accessToken || !coords || !stop) return;
    checkInMutation.mutate();
  };
  const customerName = stop?.customer?.fullName ?? 'Khách hàng';
  const pointText = stop
    ? `điểm ${stop.position}/${totalStops ?? stop.position}`
    : '';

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
            <Text style={styles.headerTitle}>Check-in</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {customerName}
              {pointText ? ` · ${pointText}` : ''}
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
          {/* GPS Status Card */}
          <Pressable
            style={styles.gpsCard}
            onPress={() => {
              if (gpsStatus === 'error') {
                Alert.alert('Định vị', gpsErrorMsg ?? 'Lỗi GPS', [
                  {
                    text: 'Thử lại',
                    onPress: () => acquireGpsWithSettings(visitSettings),
                  },
                  { text: 'Mở cài đặt', onPress: () => Linking.openSettings() },
                  { text: 'Đóng', style: 'cancel' },
                ]);
              }
            }}>
            <View
              style={[
                styles.gpsIconBox,
                gpsStatus === 'ready'
                  ? { backgroundColor: isOutsideRadius ? '#F59E0B' : '#10B981' }
                  : gpsStatus === 'error'
                    ? { backgroundColor: '#EF4444' }
                    : { backgroundColor: '#94A3B8' },
              ]}>
              <Ionicons
                name={isOutsideRadius && gpsStatus === 'ready' ? 'warning' : 'location'}
                size={19}
                color="#FFFFFF"
              />
            </View>
            <View style={styles.gpsTextCol}>
              <Text
                style={[
                  styles.gpsTitle,
                  gpsStatus === 'ready' && isOutsideRadius && styles.gpsTitleWarning,
                ]}>
                {gpsStatus === 'ready'
                  ? isOutsideRadius && distanceMeters !== null
                    ? `Ngoài phạm vi · cách ${formatDistance(distanceMeters)}`
                    : 'Đã xác định vị trí'
                  : gpsStatus === 'error'
                    ? 'Chưa xác định được vị trí'
                    : 'Đang xác định vị trí'}
              </Text>
              <Text style={styles.gpsSubtitle}>
                {gpsStatus === 'ready'
                  ? isOutsideRadius
                    ? `Giới hạn ${radiusM}m${
                        coords?.accuracy !== null && coords?.accuracy !== undefined
                          ? ` · sai số GPS ±${Math.round(coords.accuracy)}m`
                          : ''
                      }. Chọn lý do để check-in.`
                    : distanceMeters !== null
                      ? `Cách điểm ghé ${formatDistance(distanceMeters)} (bán kính ${radiusM}m${
                          coords?.accuracy !== null && coords?.accuracy !== undefined
                            ? ` · sai số ±${Math.round(coords.accuracy)}m`
                            : ''
                        })`
                      : `${coords?.latitude.toFixed(5)}, ${coords?.longitude.toFixed(5)}`
                  : gpsStatus === 'error'
                    ? gpsErrorMsg
                    : 'Vui lòng chờ tín hiệu GPS.'}
              </Text>
            </View>
          </Pressable>

          {/* GPS Low Accuracy Warning */}
          {gpsStatus === 'ready' && !isOutsideRadius && isLowAccuracy && (
            <View style={styles.warningBanner}>
              <Ionicons name="warning" size={18} color="#B45309" />
              <Text style={styles.warningText}>
                Cảnh báo sai số GPS cao (±{Math.round(coords?.accuracy ?? 0)}m &gt; {maxAccuracyM}m).
              </Text>
            </View>
          )}

          {/* Exception Reasons when Outside Radius */}
          {gpsStatus === 'ready' && isOutsideRadius && exceptionReasons.length > 0 && (
            <>
              <Text style={styles.sectionLabel}>
                Lý do <Text style={styles.requiredMark}>*</Text>
              </Text>
              <View style={styles.reasonsCard}>
                {exceptionReasons.map((reason, idx) => {
                  const selected = selectedReasonCode === reason.code;
                  return (
                    <React.Fragment key={reason.code}>
                      {idx > 0 && <View style={styles.divider} />}
                      <Pressable
                        style={[styles.reasonRow, selected && styles.reasonRowSelected]}
                        onPress={() => setSelectedReasonCode(reason.code)}>
                        <Text
                          style={[
                            styles.reasonText,
                            selected && styles.reasonTextSelected,
                          ]}>
                          {reason.name}
                        </Text>
                        {selected && (
                          <Ionicons name="checkmark" size={18} color={BRAND_BLUE} />
                        )}
                      </Pressable>
                    </React.Fragment>
                  );
                })}
              </View>
            </>
          )}

          {/* Ghi chú kinh nghiệm */}
          <Pressable
            style={({ pressed }) => [styles.noteLinkCard, pressed && styles.pressed]}
            onPress={() => {
              if (!stop?.posCustomerId) {
                Alert.alert('Ghi chú kinh nghiệm', 'Thiếu mã khách hàng.');
                return;
              }
              router.push({
                pathname: '/customer-notes',
                params: {
                  posCustomerId: String(stop.posCustomerId),
                  customerName,
                },
              });
            }}>
            <View style={styles.noteLinkLeft}>
              <View style={[styles.smallIconBox, { backgroundColor: '#F59E0B' }]}>
                <Ionicons name="document-text" size={17} color="#FFFFFF" />
              </View>
              <Text style={styles.noteLinkTitle} numberOfLines={1}>
                Ghi chú kinh nghiệm
              </Text>
            </View>
            <View style={styles.noteLinkRight}>
              <Text style={styles.noteLinkCount}>
                {notesTotal ?? (stop?.pinnedNote ? 1 : 0)} ghi chú
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#9CA3AF" />
            </View>
          </Pressable>

          {/* Khách hàng */}
          <Text style={styles.sectionLabel}>Khách hàng</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <View style={[styles.smallIconBox, { backgroundColor: BRAND_BLUE }]}>
                  <Ionicons name="calendar" size={17} color="#FFFFFF" />
                </View>
                <Text style={styles.infoLabel}>Lần ghé gần nhất</Text>
              </View>
              <Text style={styles.infoValue}>—</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <View style={[styles.smallIconBox, { backgroundColor: '#10B981' }]}>
                  <Ionicons name="location" size={17} color="#FFFFFF" />
                </View>
                <Text style={styles.infoLabel}>Số lần ghé</Text>
              </View>
              <Text style={styles.infoValue}>0 lần</Text>
            </View>
          </View>

          {/* Ảnh mặt tiền * */}
          <View style={styles.photoCard}>
            <Text style={styles.photoCardLabel}>
              Ảnh mặt tiền <Text style={styles.requiredMark}>*</Text>
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photoPickerRow}>
              {photos.map((photo, idx) => (
                <View key={`${photo.uri}-${idx}`} style={styles.pickedPhotoWrapper}>
                  <Image
                    source={{ uri: photo.uri }}
                    style={styles.pickedPhoto}
                    contentFit="cover"
                  />
                  <Pressable
                    style={styles.removePhotoBtn}
                    onPress={() =>
                      setPhotos((prev) => prev.filter((_, i) => i !== idx))
                    }
                    hitSlop={6}>
                    <Ionicons name="close" size={14} color="#FFFFFF" />
                  </Pressable>
                </View>
              ))}

              {photos.length < 3 && (
                <Pressable
                  style={({ pressed }) => [styles.addPhotoTile, pressed && styles.pressed]}
                  onPress={handleAddPhoto}>
                  <Ionicons name="camera-outline" size={24} color={BRAND_BLUE} />
                  <Text style={styles.addPhotoText}>Chụp ảnh</Text>
                </Pressable>
              )}
            </ScrollView>
          </View>

          {/* Ghi chú lượt ghé */}
          <Text style={styles.sectionLabel}>
            Ghi chú lượt ghé{' '}
            {isOutsideRadius && selectedReason?.requiresNote ? (
              <Text style={styles.requiredMark}>*</Text>
            ) : (
              '(tuỳ chọn)'
            )}
          </Text>
          <TextInput
            style={styles.noteInput}
            placeholder="Nhập ghi chú cho lượt ghé"
            placeholderTextColor="#9CA3AF"
            value={note}
            onChangeText={setNote}
            maxLength={500}
            multiline
            textAlignVertical="top"
          />
          <Text style={styles.charCounter}>{note.length}/500</Text>
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
          <Pressable
            style={({ pressed }) => [
              styles.checkinButton,
              !canCheckIn && styles.checkinButtonDisabled,
              pressed && canCheckIn && styles.pressed,
            ]}
            disabled={!canCheckIn}
            onPress={handleCheckInPress}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="location-outline" size={19} color="#FFFFFF" />
                <Text style={styles.checkinButtonText}>
                  {isOutsideRadius ? 'Check-in ngoài phạm vi' : 'Check-in'}
                </Text>
              </>
            )}
          </Pressable>
        </SafeAreaView>
      </KeyboardAvoidingView>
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
  gpsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    gap: 12,
    ...cardShadow,
  },
  gpsIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsTextCol: {
    flex: 1,
    gap: 2,
  },
  gpsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  gpsTitleWarning: {
    color: '#92400E',
  },
  gpsSubtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
  },
  reasonsCard: {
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
  reasonText: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  reasonTextSelected: {
    color: BRAND_BLUE,
    fontWeight: '600',
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: '#92400E',
    lineHeight: 19,
  },
  noteLinkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginBottom: 18,
    gap: 10,
    ...cardShadow,
  },
  noteLinkLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  smallIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteLinkTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  noteLinkRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  noteLinkCount: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 8,
  },
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    marginBottom: 16,
    ...cardShadow,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  infoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  infoValue: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
  photoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 18,
    ...cardShadow,
  },
  photoCardLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4B5563',
    marginBottom: 12,
  },
  requiredMark: {
    color: '#DC2626',
  },
  photoPickerRow: {
    gap: 10,
  },
  pickedPhotoWrapper: {
    width: 98,
    height: 98,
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
    width: 98,
    height: 98,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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
    minHeight: 108,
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
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: SCREEN_BG,
  },
  checkinButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
  },
  checkinButtonDisabled: {
    backgroundColor: '#93C5FD',
  },
  checkinButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.85,
  },
});
