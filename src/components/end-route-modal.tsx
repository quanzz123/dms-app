import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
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

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import { endRouteDay, fetchSkipReasons } from '@/services/route-days';
import { RouteDay } from '@/types';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

interface EndRouteModalProps {
  visible: boolean;
  routeDay: RouteDay;
  onClose: () => void;
  onSuccess: () => void;
}

export function EndRouteModal({
  visible,
  routeDay,
  onClose,
  onSuccess,
}: EndRouteModalProps) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  const [selectedReasons, setSelectedReasons] = useState<Record<number, string>>({});
  const [notesByStop, setNotesByStop] = useState<Record<number, string>>({});

  const remainingStops = useMemo(
    () => routeDay.stops.filter((stop) => stop.status === 'not_visited'),
    [routeDay.stops],
  );

  const visitedCount = routeDay.progress?.done ?? routeDay.totalStops - remainingStops.length;
  const totalStops = routeDay.progress?.total ?? routeDay.totalStops;

  const skipReasonsQuery = useQuery({
    queryKey: ['routeDays', 'skipReasons'],
    queryFn: () => fetchSkipReasons(accessToken!),
    enabled: Boolean(visible && accessToken),
  });

  const skipReasons = useMemo(
    () => skipReasonsQuery.data ?? [],
    [skipReasonsQuery.data],
  );
  const isLoadingReasons = skipReasonsQuery.isPending && Boolean(visible && accessToken);

  const missingCount = useMemo(() => {
    let missing = 0;
    for (const stop of remainingStops) {
      const code = selectedReasons[stop.id];
      if (!code) {
        missing += 1;
        continue;
      }
      const option = skipReasons.find((r) => r.code === code);
      if (option?.requiresNote && !(notesByStop[stop.id] ?? '').trim()) {
        missing += 1;
      }
    }
    return missing;
  }, [notesByStop, remainingStops, selectedReasons, skipReasons]);

  const endRouteMutation = useMutation({
    mutationFn: () =>
      endRouteDay(accessToken!, {
        reasons: remainingStops.map((stop) => ({
          stopId: stop.id,
          reasonCode: selectedReasons[stop.id],
          note: (notesByStop[stop.id] ?? '').trim() || undefined,
        })),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.routeDays.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview.all });
      onClose();
      onSuccess();
      Alert.alert('Thành công', 'Đã kết thúc tuyến hôm nay.');
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể kết thúc tuyến',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isSubmitting = endRouteMutation.isPending;
  const canSubmit = missingCount === 0 && !isSubmitting;

  const handleConfirmEnd = () => {
    if (!accessToken || !canSubmit) return;
    endRouteMutation.mutate();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!isSubmitting) onClose();
      }}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          style={styles.overlay}
          onPress={() => {
            if (!isSubmitting) onClose();
          }}
        />
        <View style={styles.sheet}>
          <View style={styles.grabber} />

          <View style={styles.header}>
            <View style={styles.headerSpacer} />
            <View style={styles.headerCenter}>
              <Text style={styles.title}>Kết thúc tuyến hôm nay</Text>
              <Text style={styles.subtitle}>
                Đã ghé {visitedCount}/{totalStops} · còn {remainingStops.length} điểm chưa ghé
              </Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
              onPress={() => {
                if (!isSubmitting) onClose();
              }}
              hitSlop={8}>
              <Ionicons name="close" size={18} color={BRAND_BLUE} />
            </Pressable>
          </View>

          {remainingStops.length > 0 ? (
            <Text style={styles.instructionText}>
              Chọn lý do không ghé cho từng điểm còn lại.
            </Text>
          ) : (
            <Text style={styles.instructionText}>
              Tất cả các điểm trong tuyến đã được ghé. Xác nhận để kết thúc tuyến hôm nay.
            </Text>
          )}

          {isLoadingReasons && skipReasons.length === 0 ? (
            <View style={styles.loaderBox}>
              <ActivityIndicator size="small" color={BRAND_BLUE} />
              <Text style={styles.loaderText}>Đang tải danh sách lý do...</Text>
            </View>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {remainingStops.map((stop) => {
                const chosenCode = selectedReasons[stop.id];
                const chosenOption = skipReasons.find((r) => r.code === chosenCode);
                const customerName = stop.customer?.fullName ?? `Khách hàng #${stop.posCustomerId}`;
                const address = stop.customer?.fullAddress ?? '';

                return (
                  <View key={stop.id} style={styles.stopCard}>
                    <View style={styles.stopHeader}>
                      <View style={styles.posBadge}>
                        <Text style={styles.posBadgeText}>{stop.position}</Text>
                      </View>
                      <View style={styles.stopInfo}>
                        <Text style={styles.stopName} numberOfLines={1}>
                          {customerName}
                        </Text>
                        <Text style={styles.stopSub} numberOfLines={1}>
                          Điểm {stop.position}
                          {address ? ` · ${address}` : ''}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.reasonsGrid}>
                      {skipReasons.map((reason) => {
                        const isSelected = chosenCode === reason.code;
                        return (
                          <Pressable
                            key={reason.code}
                            style={[
                              styles.reasonPill,
                              isSelected && styles.reasonPillSelected,
                            ]}
                            onPress={() =>
                              setSelectedReasons((prev) => ({
                                ...prev,
                                [stop.id]: reason.code,
                              }))
                            }>
                            <Text
                              style={[
                                styles.reasonText,
                                isSelected && styles.reasonTextSelected,
                              ]}
                              numberOfLines={1}>
                              {reason.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {chosenOption?.requiresNote && (
                      <TextInput
                        style={styles.noteInput}
                        placeholder="Nhập lý do chi tiết *"
                        placeholderTextColor="#9CA3AF"
                        value={notesByStop[stop.id] ?? ''}
                        onChangeText={(text) =>
                          setNotesByStop((prev) => ({ ...prev, [stop.id]: text }))
                        }
                        maxLength={200}
                        editable={!isSubmitting}
                      />
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}

          <Pressable
            style={({ pressed }) => [
              styles.submitBtn,
              !canSubmit && styles.submitBtnDisabled,
              pressed && canSubmit && styles.pressed,
            ]}
            disabled={!canSubmit}
            onPress={handleConfirmEnd}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>
                {missingCount > 0
                  ? `Kết thúc tuyến · còn ${missingCount} lý do`
                  : 'Kết thúc tuyến'}
              </Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    backgroundColor: SCREEN_BG,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 32 : 20,
    maxHeight: '82%',
  },
  grabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerSpacer: {
    width: 34,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  subtitle: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  instructionText: {
    fontSize: 14,
    color: TEXT_MUTED,
    marginBottom: 12,
  },
  loaderBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  loaderText: {
    fontSize: 14,
    color: TEXT_MUTED,
  },
  scroll: {
    flexGrow: 0,
    marginBottom: 14,
  },
  scrollContent: {
    gap: 12,
  },
  stopCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    gap: 12,
    ...cardShadow,
  },
  stopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  posBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#9CA3AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posBadgeText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  stopInfo: {
    flex: 1,
    gap: 2,
  },
  stopName: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_DARK,
  },
  stopSub: {
    fontSize: 13,
    color: TEXT_MUTED,
  },
  reasonsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  reasonPill: {
    width: '48.5%',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonPillSelected: {
    borderColor: BRAND_BLUE,
    backgroundColor: '#EFF6FF',
  },
  reasonText: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_DARK,
  },
  reasonTextSelected: {
    color: BRAND_BLUE,
    fontWeight: '700',
  },
  noteInput: {
    backgroundColor: SCREEN_BG,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: TEXT_DARK,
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
});
