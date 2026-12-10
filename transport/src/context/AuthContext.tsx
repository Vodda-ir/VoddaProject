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

export interface DemoCustomerAccount {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  ordersCount: number;
}

interface AuthContextValue {
  authUser: AuthUser | null;
  setAuthUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  userRole: 'customer' | 'admin';
  staffRole: UserRole;
  currentUserName: string;
  currentUserEmail: string;
  currentUserPhone: string;
  baleConnected: boolean;
  setBaleConnected: React.Dispatch<React.SetStateAction<boolean>>;
  isAuthenticated: boolean;
  isInitializing: boolean;
  authStatus: AuthStatus;
  demoAccounts: DemoCustomerAccount[];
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
  loginDemoCustomer: (email?: string) => Promise<void>;
  registerCustomer: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<void>;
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
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    adminClaimed: false,
    hasEnvAdminCode: false,
  });
  const [demoAccounts, setDemoAccounts] = useState<DemoCustomerAccount[]>([]);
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
      const [status, accountsRes] = await Promise.all([
        apiFetch<AuthStatus>('/api/auth/status'),
        apiFetch<{ accounts: DemoCustomerAccount[] }>('/api/auth/demo-accounts').catch(() => ({
          accounts: [],
        })),
      ]);
      setAuthStatus(status);
      setDemoAccounts(accountsRes.accounts);
    } catch {
      // Ignore transient status error
    }
  }, []);

  const applyAuthenticatedUser = useCallback(
    async (token: string | null, user: AuthUser) => {
      if (token) setMemoryAuthToken(token);
      setAuthUser(user);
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
          const me = await apiFetch<{ user: AuthUser }>('/api/auth/me');
          if (!active) return;
          await applyAuthenticatedUser(null, me.user);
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

  const loginDemoCustomer = async (email?: string) => {
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/demo-customer', {
        method: 'POST',
        body: JSON.stringify(email ? { email } : {}),
      });
      await applyAuthenticatedUser(res.token, res.user);
      setPendingAdminScreen(null);
      setCurrentScreen('dashboard');
      window.location.hash = '#/dashboard';
      showToast(t.toasts.welcome(res.user.name));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.loginError, 'danger');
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

  const registerCustomer = async (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) => {
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await applyAuthenticatedUser(res.token, res.user);
      setCurrentScreen('dashboard');
      window.location.hash = '#/dashboard';
      showToast(t.toasts.registerSuccess(res.user.name));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.registerError, 'danger');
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
        baleConnected,
        setBaleConnected,
        isAuthenticated,
        isInitializing,
        authStatus,
        demoAccounts,
        pendingAdminScreen,
        setPendingAdminScreen,
        theme,
        toggleTheme,
        refreshAuthStatus,
        loginWithCredentials,
        loginDemoCustomer,
        registerCustomer,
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
