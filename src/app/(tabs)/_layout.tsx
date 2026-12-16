import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const BRAND_BLUE = '#0068B7';
const ACTIVE_PILL_BG = '#EBF5FF';
const INACTIVE_COLOR = '#6B7280';

type TabHref = '/' | '/routes' | '/orders' | '/customers' | '/profile';

interface TabItemConfig {
  href: TabHref;
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
}

const TAB_CONFIG: Record<string, TabItemConfig> = {
  index: {
    href: '/',
    label: 'Trang chủ',
    activeIcon: 'home',
    inactiveIcon: 'home-outline',
  },
  routes: {
    href: '/routes',
    label: 'Tuyến đi',
    activeIcon: 'map',
    inactiveIcon: 'map-outline',
  },
  orders: {
    href: '/orders',
    label: 'Đơn hàng',
    activeIcon: 'receipt',
    inactiveIcon: 'receipt-outline',
  },
  customers: {
    href: '/customers',
    label: 'Khách hàng',
    activeIcon: 'people',
    inactiveIcon: 'people-outline',
  },
  profile: {
    href: '/profile',
    label: 'Cá nhân',
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
  },
};

interface FloatingTabBarProps {
  state: {
    index: number;
    routes: { key: string; name: string }[];
  };
}

function FloatingTabBar({ state }: FloatingTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const bottomOffset = Math.max(insets.bottom, 12);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (keyboardVisible) {
    return null;
  }

  return (
    <View style={[styles.floatingWrapper, { bottom: bottomOffset }]} pointerEvents="box-none">
      <View style={styles.tabBarContainer}>
        {state.routes.map((route, index) => {
          const config = TAB_CONFIG[route.name];
          if (!config) {
            return null;
          }

          const isFocused = state.index === index;

          const onPress = () => {
            if (!isFocused) {
              router.navigate(config.href);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={config.label}
              onPress={onPress}
              style={[styles.tabItem, isFocused && styles.tabItemActive]}>
              <Ionicons
                name={isFocused ? config.activeIcon : config.inactiveIcon}
                size={21}
                color={isFocused ? BRAND_BLUE : INACTIVE_COLOR}
              />
              <Text
                style={[styles.tabLabel, isFocused && styles.tabLabelActive]}
                numberOfLines={1}>
                {config.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar state={props.state} />}
      screenOptions={{
        headerShown: false,
      }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="routes" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="customers" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  floatingWrapper: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
  },
  tabBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 32,
    paddingHorizontal: 6,
    paddingVertical: 6,
    width: '100%',
    maxWidth: 520,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
      },
      android: {
        elevation: 10,
      },
      web: {
        boxShadow: '0px 8px 24px rgba(15, 23, 42, 0.12)',
      },
    }),
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 26,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: ACTIVE_PILL_BG,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: INACTIVE_COLOR,
  },
  tabLabelActive: {
    color: BRAND_BLUE,
    fontWeight: '600',
  },
});
