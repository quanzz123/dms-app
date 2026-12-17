import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppColors } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { LoginFormValues, loginSchema } from '@/schemas';


export default function LoginScreen() {
  const { signIn } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await signIn(values.email.trim(), values.password);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
      setServerError(message);
    }
  };

  const displayError =
    errors.email?.message ?? errors.password?.message ?? serverError;

  const handleForgotPassword = () => {
    Alert.alert(
      'Quên mật khẩu?',
      'Vui lòng liên hệ quản trị viên hệ thống để được cấp lại mật khẩu.',
    );
  };

  const handleRequestRegister = () => {
    Alert.alert(
      'Yêu cầu đăng ký',
      'Tài khoản Sale / Giao hàng được cấp bởi quản trị viên DMS. Vui lòng liên hệ quản lý của bạn.',
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Decorative background circles in the blue header */}
      <View style={styles.decorCircleLarge} pointerEvents="none" />
      <View style={styles.decorCircleSmall} pointerEvents="none" />

      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {__DEV__ && (
          <View style={styles.stagingBadge}>
            <Text style={styles.stagingText}>STAGING</Text>
          </View>
        )}

        <View style={styles.headerContent}>
          <View style={styles.logoPill}>
            <View style={styles.logoPinWrapper}>
              <Ionicons name="location" size={24} color={AppColors.brandBlue} />
              <Text style={styles.logoPinNumber}>1</Text>
            </View>
            <Text style={styles.logoText}>
              <Text style={styles.logoTextSale}>Sale</Text>
              <Text style={styles.logoTextOne}>One</Text>
            </Text>
          </View>

          <Text style={styles.welcomeTitle}>Chào mừng trở lại</Text>
          <Text style={styles.welcomeSubtitle}>
            Đăng nhập để bắt đầu tuyến đi và giao hàng hôm nay.
          </Text>
        </View>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.card}>
          <ScrollView
            contentContainerStyle={styles.cardScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <View style={styles.formSection}>
              <Text style={styles.label}>Email</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="mail-outline" size={20} color="#9CA3AF" style={styles.inputIcon} />
                <Controller
                  control={control}
                  name="email"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      placeholder="sale@example.com"
                      placeholderTextColor="#9CA3AF"
                      value={value}
                      onBlur={onBlur}
                      onChangeText={(text) => {
                        onChange(text);
                        if (serverError) setServerError(null);
                      }}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      textContentType="emailAddress"
                      returnKeyType="next"
                      editable={!isSubmitting}
                    />
                  )}
                />
              </View>

              <Text style={[styles.label, styles.labelSpacing]}>Mật khẩu</Text>
              <View style={styles.inputWrapper}>
                <Ionicons
                  name="lock-closed-outline"
                  size={20}
                  color="#9CA3AF"
                  style={styles.inputIcon}
                />
                <Controller
                  control={control}
                  name="password"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      style={styles.input}
                      placeholder="Nhập mật khẩu"
                      placeholderTextColor="#9CA3AF"
                      value={value}
                      onBlur={onBlur}
                      onChangeText={(text) => {
                        onChange(text);
                        if (serverError) setServerError(null);
                      }}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="password"
                      textContentType="password"
                      returnKeyType="done"
                      onSubmitEditing={() => void handleSubmit(onSubmit)()}
                      editable={!isSubmitting}
                    />
                  )}
                />
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color="#9CA3AF"
                  />
                </Pressable>
              </View>

              <View style={styles.forgotRow}>
                <Pressable onPress={handleForgotPassword} hitSlop={8}>
                  <Text style={styles.forgotText}>Quên mật khẩu?</Text>
                </Pressable>
              </View>

              {displayError && (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
                  <Text style={styles.errorText}>{displayError}</Text>
                </View>
              )}

              <Pressable
                style={({ pressed }) => [
                  styles.loginButton,
                  pressed && !isSubmitting && styles.loginButtonPressed,
                  isSubmitting && styles.loginButtonDisabled,
                ]}
                onPress={() => void handleSubmit(onSubmit)()}
                disabled={isSubmitting}>
                {isSubmitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.loginButtonText}>Đăng nhập</Text>
                )}
              </Pressable>

              <View style={styles.registerRow}>
                <Text style={styles.registerPrompt}>Chưa có tài khoản? </Text>
                <Pressable onPress={handleRequestRegister} hitSlop={8}>
                  <Text style={styles.registerLink}>Yêu cầu đăng ký</Text>
                </Pressable>
              </View>
            </View>

            <SafeAreaView edges={['bottom']} style={styles.footer}>
              <Text style={styles.versionText}>Phiên bản {appVersion}</Text>
            </SafeAreaView>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AppColors.brandBlue,
  },
  decorCircleLarge: {
    position: 'absolute',
    top: -40,
    right: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  decorCircleSmall: {
    position: 'absolute',
    top: 80,
    right: 40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  safeArea: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  stagingBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 10,
  },
  stagingText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  headerContent: {
    paddingTop: 4,
  },
  logoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    marginBottom: 22,
    gap: 8,
  },
  logoPinWrapper: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoPinNumber: {
    position: 'absolute',
    top: 3,
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  logoText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  logoTextSale: {
    color: AppColors.textDark,
  },
  logoTextOne: {
    color: AppColors.brandBlue,
  },
  welcomeTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 8,
  },
  welcomeSubtitle: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 15,
    lineHeight: 22,
  },
  keyboardContainer: {
    flex: 1,
  },
  card: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  cardScrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 16,
  },
  formSection: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 8,
  },
  labelSpacing: {
    marginTop: 16,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AppColors.inputBg,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 52,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: AppColors.textDark,
    paddingVertical: 10,
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: 12,
    marginBottom: 20,
  },
  forgotText: {
    color: AppColors.brandBlue,
    fontSize: 14,
    fontWeight: '600',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    gap: 8,
  },
  errorText: {
    flex: 1,
    color: '#DC2626',
    fontSize: 13,
    lineHeight: 18,
  },
  loginButton: {
    backgroundColor: AppColors.brandBlue,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: AppColors.brandBlue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  loginButtonPressed: {
    opacity: 0.9,
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  registerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  registerPrompt: {
    color: AppColors.textMuted,
    fontSize: 14,
  },
  registerLink: {
    color: AppColors.brandBlue,
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    paddingTop: 24,
  },
  versionText: {
    color: '#9CA3AF',
    fontSize: 13,
  },
});
