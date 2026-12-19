import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { queryClient, setUnauthorizedHandler } from '@/lib/query-client';
import { useOrderDraftStore } from '@/stores';
import {
  fetchCurrentUser,
  loginApp,
  logoutApp,
  UnauthorizedError,
} from '@/services/auth';
import { AuthSession, UserProfile } from '@/types';
import { clearAuthSession, loadAuthSession, saveAuthSession } from '@/utils/storage';

interface AuthContextValue {
  session: AuthSession | null;
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<AuthSession>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<UserProfile | null>;
  updateAccessToken: (accessToken: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Provides authentication state, user profile, and auth actions across the application.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function hydrateAuth() {
      try {
        const stored = await loadAuthSession();
        if (!mounted || !stored) {
          return;
        }
        if (stored.role !== 'sale' && stored.role !== 'driver') {
          await clearAuthSession();
          return;
        }

        const restoredSession: AuthSession = {
          accessToken: stored.accessToken,
          role: stored.role,
        };

        try {
          const profile = await fetchCurrentUser(stored.accessToken);
          if (!mounted) return;
          setSession(restoredSession);
          setUser(profile);
        } catch (error) {
          if (!mounted) return;
          if (error instanceof UnauthorizedError) {
            await clearAuthSession();
            setSession(null);
            setUser(null);
          } else {
            // Keep session on transient network errors so offline users aren't logged out.
            setSession(restoredSession);
          }
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    hydrateAuth();

    return () => {
      mounted = false;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const nextSession = await loginApp({ email, password });
    await saveAuthSession(nextSession);
    setSession(nextSession);

    try {
      const profile = await fetchCurrentUser(nextSession.accessToken);
      setUser(profile);
    } catch {
      setUser(null);
    }

    return nextSession;
  }, []);

  const signOut = useCallback(async () => {
    const token = session?.accessToken;
    if (token) {
      try {
        await logoutApp(token);
      } catch {
        // Always clear local session even if server logout fails.
      }
    }
    await clearAuthSession();
    queryClient.clear();
    useOrderDraftStore.getState().clearAllDrafts();
    setSession(null);
    setUser(null);
  }, [session]);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [signOut]);

  const refreshUser = useCallback(async () => {
    if (!session?.accessToken) {
      return null;
    }
    try {
      const profile = await fetchCurrentUser(session.accessToken);
      setUser(profile);
      return profile;
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        await clearAuthSession();
        queryClient.clear();
        setSession(null);
        setUser(null);
      }
      throw error;
    }
  }, [session]);

  const updateAccessToken = useCallback(
    async (accessToken: string) => {
      if (!session) return;
      const nextSession: AuthSession = {
        ...session,
        accessToken,
      };
      await saveAuthSession(nextSession);
      setSession(nextSession);
    },
    [session],
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        isAuthenticated: session !== null,
        isLoading,
        signIn,
        signOut,
        refreshUser,
        updateAccessToken,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Returns the current authentication context. Must be used inside AuthProvider.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
