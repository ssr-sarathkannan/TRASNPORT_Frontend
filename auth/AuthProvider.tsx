import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';
import api, {
  ApiError,
  clearStoredSession,
  getErrorMessage,
  getStoredRefreshToken,
  loginSession,
  refreshStoredSession,
  saveRefreshToken,
  setAccessToken,
  setAuthCallbacks,
} from '../lib/api';
import type { User } from '../lib/types';

type AuthValue = {
  user: User | null;
  initializing: boolean;
  bootstrapError: string;
  retrySession: () => Promise<void>;
  login: (identifier: string, password: string, method: 'email' | 'phone') => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  updateProfile: (payload: { name: string; phone: string }) => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [bootstrapError, setBootstrapError] = useState('');
  const restoreRequest = useRef(0);

  const expireSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  const restoreSession = useCallback(async () => {
    const request = ++restoreRequest.current;
    try {
      const session = await refreshStoredSession();
      if (request === restoreRequest.current) {
        setBootstrapError('');
        setUser(session?.user || null);
      }
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        try {
          await clearStoredSession();
          if (request === restoreRequest.current) setUser(null);
        } catch (storageError: unknown) {
          if (request === restoreRequest.current) setBootstrapError(getErrorMessage(storageError));
        }
      } else if (request === restoreRequest.current) {
        setBootstrapError(getErrorMessage(error));
      }
    } finally {
      if (request === restoreRequest.current) setInitializing(false);
    }
  }, []);

  const retrySession = useCallback(() => {
    setInitializing(true);
    setBootstrapError('');
    return restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    setAuthCallbacks({
      onExpired: expireSession,
      onUpdated: setUser,
    });

    void Promise.resolve().then(restoreSession);
    return () => {
      restoreRequest.current += 1;
    };
  }, [expireSession, restoreSession]);

  const login = useCallback(async (identifier: string, password: string, method: 'email' | 'phone') => {
    const { data } = await loginSession(identifier, password, method);
    const nativeClient = Platform.OS !== 'web';
    if (!data.accessToken || !data.user) {
      throw new Error('The server returned an incomplete login response.');
    }
    if (nativeClient) {
      if (!data.refreshToken) throw new Error('The server returned an incomplete login response.');
      await saveRefreshToken(data.refreshToken);
    } else {
      await clearStoredSession();
    }
    setAccessToken(data.accessToken);
    setUser(data.user);
    setBootstrapError('');
  }, []);

  const logout = useCallback(async () => {
    try {
      const nativeClient = Platform.OS !== 'web';
      const refreshToken = nativeClient ? await getStoredRefreshToken() : null;
      const body = nativeClient ? { client: 'native', refreshToken } : {};
      await api.post('/auth/logout', body);
    } finally {
      try {
        await clearStoredSession();
      } finally {
        expireSession();
      }
    }
  }, [expireSession]);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const { data } = await api.put('/auth/change-password', {
      currentPassword,
      newPassword,
      ...(Platform.OS !== 'web' ? { client: 'native' } : {}),
    });
    const nativeClient = Platform.OS !== 'web';
    if (!data.accessToken || !data.user) {
      throw new Error('The server returned an incomplete password-change response.');
    }
    if (nativeClient) {
      if (!data.refreshToken) throw new Error('The server returned an incomplete password-change response.');
      await saveRefreshToken(data.refreshToken);
    } else {
      await clearStoredSession();
    }
    setAccessToken(data.accessToken);
    setUser(data.user);
  }, []);

  const updateProfile = useCallback(async (payload: { name: string; phone: string }) => {
    const { data } = await api.put('/auth/me', payload);
    setUser(data.user);
  }, []);

  const value = useMemo(
    () => ({ user, initializing, bootstrapError, retrySession, login, logout, changePassword, updateProfile }),
    [user, initializing, bootstrapError, retrySession, login, logout, changePassword, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
