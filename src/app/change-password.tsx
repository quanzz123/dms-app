import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useChangePasswordMutation } from '@/mutations';
import { ChangePasswordFormValues, changePasswordSchema } from '@/schemas';
import { useAppUiStore } from '@/stores';

const BRAND_BLUE = '#0068B7';
const BRAND_BLUE_DISABLED = '#8DC0E4';
const SCREEN_BG = '#F4F7FA';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const showGlobalToast = useAppUiStore((state) => state.showGlobalToast);
  const changePasswordMutation = useChangePasswordMutation();

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const currentPassword = useWatch({ control, name: 'currentPassword' });
  const newPassword = useWatch({ control, name: 'newPassword' });
  const confirmPassword = useWatch({ control, name: 'confirmPassword' });

  const isReady =
    currentPassword.length > 0 &&
    newPassword.length >= 8 &&
    confirmPassword === newPassword &&
    !changePasswordMutation.isPending;

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setSubmitError(null);
    try {
      await changePasswordMutation.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      showGlobalToast('Đổi mật khẩu thành công');
      router.back();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Không thể đổi mật khẩu.',
      );
    }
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

          <Text style={styles.headerTitle}>Đổi mật khẩu</Text>

          <View style={styles.headerSpacer} />
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionLabel}>Mật khẩu hiện tại</Text>
          <View style={styles.card}>
            <View style={styles.inputRow}>
              <Controller
                control={control}
                name="currentPassword"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={styles.input}
                    placeholder="Nhập mật khẩu hiện tại"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry={!showCurrent}
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={value}
                    onBlur={onBlur}
                    onChangeText={(text) => {
                      if (submitError) setSubmitError(null);
                      onChange(text);
                    }}
                  />
                )}
              />
              <Pressable
                onPress={() => setShowCurrent((prev) => !prev)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showCurrent ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                <Ionicons
                  name={showCurrent ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color="#9CA3AF"
                />
              </Pressable>
            </View>
          </View>
          {errors.currentPassword?.message ? (
            <Text style={styles.fieldError}>{errors.currentPassword.message}</Text>
          ) : null}

          <Text style={[styles.sectionLabel, styles.sectionLabelTop]}>
            Mật khẩu mới
          </Text>
          <View style={styles.card}>
            <View style={styles.inputRow}>
              <Controller
                control={control}
                name="newPassword"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={styles.input}
                    placeholder="Nhập mật khẩu mới"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry={!showNew}
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={value}
                    onBlur={onBlur}
                    onChangeText={(text) => {
                      if (submitError) setSubmitError(null);
                      onChange(text);
                    }}
                  />
                )}
              />
              <Pressable
                onPress={() => setShowNew((prev) => !prev)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showNew ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                <Ionicons
                  name={showNew ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color="#9CA3AF"
                />
              </Pressable>
            </View>

            <View style={styles.divider} />

            <View style={styles.inputRow}>
              <Controller
                control={control}
                name="confirmPassword"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    style={styles.input}
                    placeholder="Nhập lại mật khẩu mới"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry={!showConfirm}
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={value}
                    onBlur={onBlur}
                    onChangeText={(text) => {
                      if (submitError) setSubmitError(null);
                      onChange(text);
                    }}
                  />
                )}
              />
              <Pressable
                onPress={() => setShowConfirm((prev) => !prev)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showConfirm ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                <Ionicons
                  name={showConfirm ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color="#9CA3AF"
                />
              </Pressable>
            </View>
          </View>

          <Text style={styles.helperText}>Tối thiểu 8 ký tự</Text>
          {errors.newPassword?.message ? (
            <Text style={styles.fieldError}>{errors.newPassword.message}</Text>
          ) : null}
          {errors.confirmPassword?.message ? (
            <Text style={styles.fieldError}>{errors.confirmPassword.message}</Text>
          ) : null}
          {submitError ? <Text style={styles.submitError}>{submitError}</Text> : null}
        </ScrollView>

        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, 16) + 8 },
          ]}>
          <Pressable
            style={({ pressed }) => [
              styles.saveButton,
              !isReady && styles.saveButtonDisabled,
              pressed && isReady && styles.pressed,
            ]}
            disabled={changePasswordMutation.isPending}
            onPress={() => void handleSubmit(onSubmit)()}>
            {changePasswordMutation.isPending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveButtonText}>Lưu mật khẩu</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  flex: {
    flex: 1,
  },
  safeTop: {
    backgroundColor: SCREEN_BG,
  },
  stagingBadge: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 44 : 8,
    left: 4,
    zIndex: 20,
    backgroundColor: '#C53929',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  stagingText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 14,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  headerSpacer: {
    width: 38,
  },
  pressed: {
    opacity: 0.72,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 24,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: TEXT_MUTED,
    marginBottom: 8,
    marginLeft: 14,
  },
  sectionLabelTop: {
    marginTop: 22,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    height: 52,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: TEXT_DARK,
    paddingVertical: 0,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
    marginLeft: 16,
  },
  helperText: {
    marginTop: 8,
    marginLeft: 14,
    fontSize: 13.5,
    color: TEXT_MUTED,
  },
  fieldError: {
    marginTop: 6,
    marginLeft: 14,
    fontSize: 13,
    color: '#DC2626',
  },
  submitError: {
    marginTop: 14,
    marginHorizontal: 14,
    fontSize: 14,
    color: '#DC2626',
    textAlign: 'center',
    lineHeight: 20,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  saveButton: {
    height: 52,
    borderRadius: 26,
    backgroundColor: BRAND_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: BRAND_BLUE_DISABLED,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '700',
  },
});
