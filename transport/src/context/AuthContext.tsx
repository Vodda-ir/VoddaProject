import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiFetch, getMemoryAuthToken, setMemoryAuthToken } from '../api/client';
import type { AuthUser, ScreenId, UserRole } from '../types';
import { useLanguage } from './LanguageContext';
import {
  isAdminProtectedScreen,
  isCustomerProtectedScreen,
  screenToHash,
  useNavigationState,
} from './NavigationContext';

export interface AuthStatus {
  adminClaimed: boolean;
  hasEnvAdminCode: boolean;
}

/** نشستِ ورود با ۶ رقم شاسی — مشتری فقط همین خودرو را می‌بیند */
export interface ChassisScope {
  orderId: string;
  chassisCode: string;
  vehicleModel: string;
}

interface AuthContextValue {
  authUser: AuthUser | null;
  setAuthUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  userRole: 'customer' | 'admin';
  staffRole: UserRole;
  currentUserName: string;
  currentUserEmail: string;
  currentUserPhone: string;
  chassisScope: ChassisScope | null;
  baleConnected: boolean;
  setBaleConnected: React.Dispatch<React.SetStateAction<boolean>>;
  isAuthenticated: boolean;
  isInitializing: boolean;
  authStatus: AuthStatus;
  pendingAdminScreen: ScreenId | null;
  setPendingAdminScreen: React.Dispatch<React.SetStateAction<ScreenId | null>>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  refreshAuthStatus: () => Promise<void>;
  loginWithCredentials: (
    email: string,
    password: string,
    portal?: 'customer' | 'admin'
  ) => Promise<void>;
  loginByChassis: (chassis: string) => Promise<{ ok: boolean; error?: string }>;
  acceptInvite: (
    payload: {
      email: string;
      inviteCode: string;
      newPassword: string;
    },
    portal?: 'customer' | 'admin'
  ) => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  claimOrLoginAdmin: (password: string) => Promise<void>;
  changePassword: (newPassword: string) => Promise<boolean>;
  logout: () => Promise<void>;
  onWorkspaceHydrateRef: React.MutableRefObject<((isAdmin: boolean) => Promise<void>) | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const {
    initialRoute,
    selectedOrderId,
    setCurrentScreen,
    showToast,
  } = useNavigationState();

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [chassisScope, setChassisScope] = useState<ChassisScope | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    adminClaimed: false,
    hasEnvAdminCode: false,
  });
  const [pendingAdminScreen, setPendingAdminScreen] = useState<ScreenId | null>(null);
  const [baleConnected, setBaleConnected] = useState<boolean>(true);
  const onWorkspaceHydrateRef = React.useRef<((isAdmin: boolean) => Promise<void>) | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('app_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('app_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await apiFetch<AuthStatus>('/api/auth/status');
      setAuthStatus(status);
    } catch {
      // Ignore transient status error
    }
  }, []);

  const applyAuthenticatedUser = useCallback(
    async (token: string | null, user: AuthUser, scope: ChassisScope | null = null) => {
      if (token) setMemoryAuthToken(token);
      setAuthUser(user);
      setChassisScope(scope);
      setBaleConnected(user.baleConnected);
      setIsAuthenticated(true);
      const isAdmin = user.role !== 'customer';
      if (onWorkspaceHydrateRef.current) {
        await onWorkspaceHydrateRef.current(isAdmin);
      }
    },
    []
  );

  // Bootstrap session: respect separated entry paths (portal-select, login, admin-login) without auto-login
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refreshAuthStatus();
        if (!active) return;

        // 1) Try existing HttpOnly session cookie
        try {
          const me = await apiFetch<{ user: AuthUser; chassisScope?: ChassisScope | null }>('/api/auth/me');
          if (!active) return;
          await applyAuthenticatedUser(null, me.user, me.chassisScope ?? null);
          const isAdmin = me.user.role !== 'customer';

          if (isAdmin) {
            if (
              initialRoute.screen === 'portal-select' ||
              initialRoute.screen === 'login' ||
              initialRoute.screen === 'admin-login' ||
              isCustomerProtectedScreen(initialRoute.screen)
            ) {
              setCurrentScreen('admin-dashboard');
              window.location.hash = '#/admin';
            }
          } else {
            if (isAdminProtectedScreen(initialRoute.screen)) {
              setPendingAdminScreen(initialRoute.screen);
              setCurrentScreen('admin-login');
              window.location.hash = '#/admin/login';
            } else if (
              initialRoute.screen === 'portal-select' ||
              initialRoute.screen === 'login'
            ) {
              setCurrentScreen('dashboard');
              window.location.hash = '#/dashboard';
            }
          }
          return;
        } catch {
          // No active session cookie
        }

        if (!active) return;

        // 2) Unauthenticated routing strictly respects separated portal entry screens
        if (isAdminProtectedScreen(initialRoute.screen)) {
          setPendingAdminScreen(initialRoute.screen);
          setCurrentScreen('admin-login');
          window.location.hash = '#/admin/login';
          return;
        }

        if (isCustomerProtectedScreen(initialRoute.screen)) {
          setCurrentScreen('login');
          window.location.hash = '#/login';
          return;
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [applyAuthenticatedUser, initialRoute.screen, refreshAuthStatus, setCurrentScreen]);

  /** ورود مشتری فقط با ۶ رقم شمارهٔ شاسی */
  const loginByChassis = async (chassis: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await apiFetch<{
        token: string;
        user: AuthUser;
        chassisScope?: ChassisScope | null;
      }>('/api/auth/chassis', {
        method: 'POST',
        body: JSON.stringify({ chassis }),
      });
      await applyAuthenticatedUser(res.token, res.user, res.chassisScope ?? null);
      setPendingAdminScreen(null);
      setCurrentScreen('dashboard');
      window.location.hash = '#/dashboard';
      showToast(t.toasts.welcome(res.user.name));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : t.toasts.loginError };
    }
  };

  const loginWithCredentials = async (
    email: string,
    password: string,
    portal?: 'customer' | 'admin'
  ) => {
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, portal }),
      });
      await applyAuthenticatedUser(res.token, res.user);
      const isAdmin = res.user.role !== 'customer';
      const target: ScreenId = isAdmin ? (pendingAdminScreen ?? 'admin-dashboard') : 'dashboard';
      if (isAdmin) {
        setPendingAdminScreen(null);
      }
      setCurrentScreen(target);
      window.location.hash = screenToHash(target, selectedOrderId);
      showToast(isAdmin ? t.toasts.adminLoginSuccess : t.toasts.welcome(res.user.name));
    } catch (err) {
      if (err instanceof ApiError && err.needsAdminClaim) {
        setPendingAdminScreen('admin-dashboard');
        setCurrentScreen('admin-login');
        window.location.hash = '#/admin/login';
      }
      showToast(err instanceof Error ? err.message : t.toasts.loginError, 'danger');
    }
  };

  const acceptInvite = async (
    payload: {
      email: string;
      inviteCode: string;
      newPassword: string;
    },
    portal?: 'customer' | 'admin'
  ): Promise<boolean> => {
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify({ ...payload, portal }),
      });
      await applyAuthenticatedUser(res.token, res.user);
      const isAdmin = res.user.role !== 'customer';
      const target: ScreenId = isAdmin ? (pendingAdminScreen ?? 'admin-dashboard') : 'dashboard';
      if (isAdmin) {
        setPendingAdminScreen(null);
      }
      setCurrentScreen(target);
      window.location.hash = screenToHash(target, selectedOrderId);
      showToast(t.toasts.inviteActivated(res.user.name));
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.inviteError, 'danger');
      return false;
    }
  };

  const requestPasswordReset = async (email: string): Promise<boolean> => {
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      showToast(res.message);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.resetError, 'danger');
      return false;
    }
  };

  const claimOrLoginAdmin = async (password: string) => {
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/admin-claim', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      await refreshAuthStatus();
      await applyAuthenticatedUser(res.token, res.user);
      const target = pendingAdminScreen ?? 'admin-dashboard';
      setPendingAdminScreen(null);
      setCurrentScreen(target);
      window.location.hash = screenToHash(target, selectedOrderId);
      showToast(t.toasts.adminLoginSuccess);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.adminAuthError, 'danger');
      throw err;
    }
  };

  const changePassword = async (newPassword: string): Promise<boolean> => {
    try {
      await apiFetch<{ ok: boolean }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      showToast(t.toasts.passwordChanged);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.passwordChangeError, 'danger');
      return false;
    }
  };

  const logout = async () => {
    const wasAdmin = Boolean(authUser && authUser.role !== 'customer');
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    if (getMemoryAuthToken()) {
      setMemoryAuthToken(null);
    }
    setAuthUser(null);
    setChassisScope(null);
    setIsAuthenticated(false);
    setPendingAdminScreen(null);
    const target: ScreenId = wasAdmin ? 'admin-login' : 'login';
    setCurrentScreen(target);
    window.location.hash = screenToHash(target);
  };

  const userRole: 'customer' | 'admin' =
    authUser && authUser.role !== 'customer' ? 'admin' : 'customer';

  return (
    <AuthContext.Provider
      value={{
        authUser,
        setAuthUser,
        userRole,
        staffRole: authUser?.role ?? 'customer',
        currentUserName: authUser?.name ?? t.common.systemUser,
        currentUserEmail: authUser?.email ?? '',
        currentUserPhone: authUser?.phone ?? '',
        chassisScope,
        baleConnected,
        setBaleConnected,
        isAuthenticated,
        isInitializing,
        authStatus,
        pendingAdminScreen,
        setPendingAdminScreen,
        theme,
        toggleTheme,
        refreshAuthStatus,
        loginWithCredentials,
        loginByChassis,
        acceptInvite,
        requestPasswordReset,
        claimOrLoginAdmin,
        changePassword,
        logout,
        onWorkspaceHydrateRef,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthState() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthState must be used inside AuthProvider');
  return ctx;
}
