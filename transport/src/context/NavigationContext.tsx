import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ScreenId } from '../types';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'warning' | 'danger';
}

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  onConfirm: () => Promise<void> | void;
}

export function isAdminProtectedScreen(screen: ScreenId): boolean {
  return screen.startsWith('admin-') && screen !== 'admin-login';
}

export function isCustomerProtectedScreen(screen: ScreenId): boolean {
  return (
    screen === 'dashboard' ||
    screen === 'orders' ||
    screen === 'order-tracking' ||
    screen === 'notifications' ||
    screen === 'support' ||
    screen === 'profile'
  );
}

export function screenToHash(screen: ScreenId, orderId?: string): string {
  switch (screen) {
    case 'portal-select':
      return '#/welcome';
    case 'login':
      return '#/login';
    case 'admin-login':
      return '#/admin/login';
    case 'dashboard':
      return '#/dashboard';
    case 'orders':
      return '#/orders';
    case 'order-tracking':
      return `#/orders/${encodeURIComponent(orderId ?? 'ORD-1403-0042')}`;
    case 'notifications':
      return '#/notifications';
    case 'support':
      return '#/support';
    case 'profile':
      return '#/profile';
    case 'not-found':
      return '#/404';
    case 'admin-dashboard':
      return '#/admin';
    case 'admin-orders':
      return '#/admin/orders';
    case 'admin-order-detail':
      return `#/admin/orders/${encodeURIComponent(orderId ?? 'ORD-1403-0042')}`;
    case 'admin-order-new':
      return '#/admin/orders/new';
    case 'admin-shipments':
      return '#/admin/shipments';
    case 'admin-users':
      return '#/admin/users';
    case 'admin-reports':
      return '#/admin/reports';
    case 'admin-settings':
      return '#/admin/settings';
  }
}

export function parseHash(hash: string): { screen: ScreenId; orderId?: string } {
  const clean = hash.replace(/^#\/?/, '').trim();
  if (!clean) return { screen: 'portal-select' };
  const parts = clean.split('/').map(decodeURIComponent);

  if (parts[0] === 'welcome' || parts[0] === 'portal') return { screen: 'portal-select' };
  if (parts[0] === 'login') return { screen: 'login' };
  if (parts[0] === 'dashboard') return { screen: 'dashboard' };
  if (parts[0] === 'orders' && parts.length === 1) return { screen: 'orders' };
  if (parts[0] === 'orders' && parts[1]) return { screen: 'order-tracking', orderId: parts[1] };
  if (parts[0] === 'notifications') return { screen: 'notifications' };
  if (parts[0] === 'support') return { screen: 'support' };
  if (parts[0] === 'profile') return { screen: 'profile' };
  if (parts[0] === '404') return { screen: 'not-found' };

  if (parts[0] === 'admin') {
    if (parts.length === 1) return { screen: 'admin-dashboard' };
    if (parts[1] === 'login') return { screen: 'admin-login' };
    if (parts[1] === 'orders' && parts.length === 2) return { screen: 'admin-orders' };
    if (parts[1] === 'orders' && parts[2] === 'new') return { screen: 'admin-order-new' };
    if (parts[1] === 'orders' && parts[2]) {
      return { screen: 'admin-order-detail', orderId: parts[2] };
    }
    if (parts[1] === 'shipments') return { screen: 'admin-shipments' };
    if (parts[1] === 'users') return { screen: 'admin-users' };
    if (parts[1] === 'reports') return { screen: 'admin-reports' };
    if (parts[1] === 'settings') return { screen: 'admin-settings' };
  }

  return { screen: 'not-found' };
}

interface NavigationContextValue {
  initialRoute: { screen: ScreenId; orderId?: string };
  currentScreen: ScreenId;
  setCurrentScreen: React.Dispatch<React.SetStateAction<ScreenId>>;
  history: ScreenId[];
  setHistory: React.Dispatch<React.SetStateAction<ScreenId[]>>;
  selectedOrderId: string;
  setSelectedOrderId: React.Dispatch<React.SetStateAction<string>>;
  editingOrderId: string | null;
  setEditingOrderId: React.Dispatch<React.SetStateAction<string | null>>;
  adminOrderStageFilter: number | 'all';
  setAdminOrderStageFilter: React.Dispatch<React.SetStateAction<number | 'all'>>;
  supportPrefillOrder: string;
  setSupportPrefillOrder: React.Dispatch<React.SetStateAction<string>>;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'success' | 'warning' | 'danger') => void;
  confirmDialog: ConfirmDialogState | null;
  requestConfirm: (dialog: ConfirmDialogState) => void;
  closeConfirm: () => void;
  mobileDrawerOpen: boolean;
  setMobileDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function NavigationProvider({ children }: { children: React.ReactNode }) {
  const initialRoute = useMemo(() => parseHash(window.location.hash), []);
  const [currentScreen, setCurrentScreen] = useState<ScreenId>(initialRoute.screen);
  const [history, setHistory] = useState<ScreenId[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    initialRoute.orderId ?? 'ORD-1403-0042'
  );
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [adminOrderStageFilter, setAdminOrderStageFilter] = useState<number | 'all'>('all');
  const [supportPrefillOrder, setSupportPrefillOrder] = useState<string>('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);

  const showToast = useCallback((text: string, tone: 'success' | 'warning' | 'danger' = 'success') => {
    const id = String(Date.now());
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  }, []);

  const requestConfirm = useCallback((dialog: ConfirmDialogState) => {
    setConfirmDialog(dialog);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  return (
    <NavigationContext.Provider
      value={{
        initialRoute,
        currentScreen,
        setCurrentScreen,
        history,
        setHistory,
        selectedOrderId,
        setSelectedOrderId,
        editingOrderId,
        setEditingOrderId,
        adminOrderStageFilter,
        setAdminOrderStageFilter,
        supportPrefillOrder,
        setSupportPrefillOrder,
        toast,
        showToast,
        confirmDialog,
        requestConfirm,
        closeConfirm,
        mobileDrawerOpen,
        setMobileDrawerOpen,
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigationState() {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigationState must be used inside NavigationProvider');
  return ctx;
}
