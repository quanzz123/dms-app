import { Ionicons } from '@expo/vector-icons';
import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { queryClient, subscribeAppStateFocus } from '@/lib/query-client';
import { useAppUiStore } from '@/stores';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hideAsync();
    }
  }, [isLoading]);

  if (isLoading) {
    return null;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isAuthenticated} redirectTo="login">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="products" />
        <Stack.Screen name="kpi" />
        <Stack.Screen name="tasks" />
        <Stack.Screen name="task-detail" />
        <Stack.Screen name="return-requests" />
        <Stack.Screen name="return-orders" />
        <Stack.Screen name="return-order-detail" />
        <Stack.Screen name="return-request-create" />
        <Stack.Screen name="return-request-edit" />
        <Stack.Screen name="customer-detail" />
        <Stack.Screen name="customer-create" />
        <Stack.Screen name="customer-notes" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="notification-detail" />
        <Stack.Screen name="routes-list" />
        <Stack.Screen name="route-create" />
        <Stack.Screen name="route-detail" />
        <Stack.Screen name="check-in" />
        <Stack.Screen name="check-out" />
        <Stack.Screen name="order-create" />
        <Stack.Screen name="order-detail" />
        <Stack.Screen name="change-password" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

function GlobalToast() {
  const insets = useSafeAreaInsets();
  const globalToast = useAppUiStore((state) => state.globalToast);
  const clearGlobalToast = useAppUiStore((state) => state.clearGlobalToast);

  useEffect(() => {
    if (!globalToast) return;
    const timer = setTimeout(() => {
      clearGlobalToast();
    }, 2800);
    return () => clearTimeout(timer);
  }, [clearGlobalToast, globalToast]);

  if (!globalToast) {
    return null;
  }

  return (
    <View
      style={[toastStyles.wrapper, { top: Math.max(insets.top, 12) }]}
      pointerEvents="none">
      <View style={toastStyles.pill}>
        <Ionicons name="checkmark-circle" size={24} color="#10B981" />
        <Text style={toastStyles.text}>{globalToast}</Text>
      </View>
    </View>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    return subscribeAppStateFocus();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <RootNavigator />
            <GlobalToast />
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const toastStyles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 100,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 14,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: '0px 6px 18px rgba(15, 23, 42, 0.14)',
      },
    }),
  },
  text: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
});
