import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  authApi,
  refreshAccessToken,
  setUnauthorizedHandler,
} from '../api/client';
import { ApiError } from '../api/errors';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
} from '../api/tokenStorage';
import type { AuthUser, LoginPayload } from '../api/types';

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  sessionMessage: string | null;
  clearSessionMessage: () => void;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState<boolean>(() =>
    Boolean(getRefreshToken()),
  );

  const clearSessionMessage = useCallback(() => {
    setSessionMessage(null);
  }, []);

  const logout = useCallback(() => {
    clearTokens();
    void queryClient.cancelQueries();
    queryClient.clear();
    setSessionMessage(null);
    setUser(null);
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler((reason) => {
      clearTokens();
      void queryClient.cancelQueries();
      queryClient.clear();
      setUser(null);
      setSessionMessage(
        reason || 'Your session expired or is no longer active. Please sign in again.',
      );
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [queryClient]);

  useEffect(() => {
    const existingRefresh = getRefreshToken();
    if (!existingRefresh) {
      setIsInitializing(false);
      return;
    }

    let cancelled = false;

    async function restoreSession() {
      try {
        if (!getAccessToken()) {
          await refreshAccessToken();
        }
        const me = await authApi.me();
        if (!cancelled) {
          setSessionMessage(null);
          setUser(me);
        }
      } catch (error) {
        clearTokens();
        queryClient.clear();
        if (!cancelled) {
          setUser(null);
          setSessionMessage(
            error instanceof ApiError
              ? error.detail
              : 'Your session expired. Please sign in again.',
          );
        }
      } finally {
        if (!cancelled) {
          setIsInitializing(false);
        }
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, [queryClient]);

  const login = useCallback(
    async (payload: LoginPayload): Promise<AuthUser> => {
      const response = await authApi.login(payload);
      setAccessToken(response.access);
      setRefreshToken(response.refresh);
      queryClient.clear();
      setSessionMessage(null);
      setUser(response.user);
      setIsInitializing(false);
      return response.user;
    },
    [queryClient],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isInitializing,
      sessionMessage,
      clearSessionMessage,
      login,
      logout,
    }),
    [user, isInitializing, sessionMessage, clearSessionMessage, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
