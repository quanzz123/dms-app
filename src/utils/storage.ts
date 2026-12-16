import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const SESSION_KEY = 'sale_one_auth_session';

export interface StoredAuthSession {
  accessToken: string;
  role: string;
}

/**
 * Persists the auth session using SecureStore on native platforms and localStorage on web.
 */
export async function saveAuthSession(session: StoredAuthSession): Promise<void> {
  const serialized = JSON.stringify(session);
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SESSION_KEY, serialized);
    }
    return;
  }
  await SecureStore.setItemAsync(SESSION_KEY, serialized);
}

/**
 * Loads the persisted auth session, or returns null if none exists or parsing fails.
 */
export async function loadAuthSession(): Promise<StoredAuthSession | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? typeof localStorage !== 'undefined'
          ? localStorage.getItem(SESSION_KEY)
          : null
        : await SecureStore.getItemAsync(SESSION_KEY);

    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (typeof parsed.accessToken === 'string' && typeof parsed.role === 'string') {
      return {
        accessToken: parsed.accessToken,
        role: parsed.role,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Removes the persisted auth session from storage.
 */
export async function clearAuthSession(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SESSION_KEY);
    }
    return;
  }
  await SecureStore.deleteItemAsync(SESSION_KEY);
}
