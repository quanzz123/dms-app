import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAuth } from '@/contexts/auth-context';
import { queryKeys } from '@/lib/query-keys';
import { UnauthorizedError } from '@/services/auth';
import { createCustomerNote, CustomerNote } from '@/services/customers';

const BRAND_BLUE = '#0068B7';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

interface AddCustomerNoteModalProps {
  visible: boolean;
  posCustomerId: number | string;
  customerName?: string;
  onClose: () => void;
  onSuccess?: (note: CustomerNote) => void;
}

export function AddCustomerNoteModal({
  visible,
  posCustomerId,
  customerName,
  onClose,
  onSuccess,
}: AddCustomerNoteModalProps) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;

  const [content, setContent] = useState('');
  const [pin, setPin] = useState(true);
  const clientIdRef = useRef<string>(Crypto.randomUUID());

  useEffect(() => {
    if (visible) {
      clientIdRef.current = Crypto.randomUUID();
    }
  }, [visible]);

  const createNoteMutation = useMutation({
    mutationFn: (trimmed: string) =>
      createCustomerNote(accessToken!, posCustomerId, {
        clientId: clientIdRef.current,
        content: trimmed,
        pin,
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.customers.notes(Number(posCustomerId)),
      });
      setContent('');
      setPin(true);
      onClose();
      onSuccess?.(created);
    },
    onError: (error) => {
      if (error instanceof UnauthorizedError) {
        return;
      }
      Alert.alert(
        'Không thể lưu ghi chú',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    },
  });

  const isSubmitting = createNoteMutation.isPending;
  const trimmedContent = content.trim();
  const canSave = trimmedContent.length > 0 && !isSubmitting;

  const handleSave = () => {
    if (!accessToken || !canSave) return;
    createNoteMutation.mutate(trimmedContent);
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
              <Text style={styles.title}>Thêm ghi chú kinh nghiệm</Text>
              {customerName ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {customerName}
                </Text>
              ) : null}
            </View>
            <Pressable
              style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
              onPress={() => {
                if (!isSubmitting) onClose();
              }}
              hitSlop={8}>
              <Ionicons name="close" size={18} color={TEXT_MUTED} />
            </Pressable>
          </View>

          <Text style={styles.label}>Nội dung</Text>
          <TextInput
            style={styles.input}
            placeholder="Ví dụ: Chủ chỉ có mặt buổi sáng, gọi trước khi đến..."
            placeholderTextColor="#9CA3AF"
            value={content}
            onChangeText={setContent}
            maxLength={500}
            multiline
            textAlignVertical="top"
            editable={!isSubmitting}
          />
          <Text style={styles.counter}>{content.length}/500</Text>

          <View style={styles.pinCard}>
            <View style={styles.pinTextCol}>
              <Text style={styles.pinTitle}>Ghim ghi chú này</Text>
              <Text style={styles.pinSub}>
                Hiện ở Tuyến hôm nay, Tạo tuyến và Check-in
              </Text>
            </View>
            <Switch
              value={pin}
              onValueChange={setPin}
              disabled={isSubmitting}
              trackColor={{ false: '#D1D5DB', true: BRAND_BLUE }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.saveBtn,
              !canSave && styles.saveBtnDisabled,
              pressed && canSave && styles.pressed,
            ]}
            disabled={!canSave}
            onPress={handleSave}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveText}>Lưu</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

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
    marginBottom: 16,
  },
  headerSpacer: {
    width: 34,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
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
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_MUTED,
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    minHeight: 112,
    fontSize: 15,
    color: TEXT_DARK,
  },
  counter: {
    alignSelf: 'flex-end',
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 6,
    marginBottom: 14,
  },
  pinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
    marginBottom: 18,
  },
  pinTextCol: {
    flex: 1,
    gap: 2,
  },
  pinTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: TEXT_DARK,
  },
  pinSub: {
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
  },
  saveBtn: {
    height: 50,
    borderRadius: 25,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    backgroundColor: '#93C5FD',
  },
  saveText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.85,
  },
});
