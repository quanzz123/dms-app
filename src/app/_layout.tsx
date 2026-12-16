import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { queryClient, subscribeAppStateFocus } from '@/lib/query-client';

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
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    return subscribeAppStateFocus();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <RootNavigator />
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
