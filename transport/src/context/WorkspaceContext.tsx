import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, downloadAuthenticatedBlob } from '../api/client';
import type {
  AdminDashboardStats,
  AppNotification,
  AuditActivity,
  CustomsStatus,
  ReportSummary,
  ShipmentItem,
  SupportTicket,
  SystemSettings,
  SystemUser,
  UserRole,
  VehicleOrder,
  VehicleTechnicalSpecs,
} from '../types';
import { useAuthState } from './AuthContext';
import { useLanguage } from './LanguageContext';
import {
  isAdminProtectedScreen,
  isCustomerProtectedScreen,
  parseHash,
  screenToHash,
  useNavigationState,
} from './NavigationContext';

const DEFAULT_SETTINGS: SystemSettings = {
  customsTemplate: 'سفارش {order_code} وارد مرحله ترخیص گمرکی شد.',
  baleTemplate: 'مشتری گرامی، وضعیت سفارش {order_code} به «{stage_name}» تغییر یافت.',
  smsTemplate: 'رهگیری واردات خودرو: سفارش {order_code} در مرحله {stage_name} قرار گرفت.',
  eplAutoSync: true,
  baleBotConnected: true,
  smsCountSent: 0,
};

const EMPTY_STATS: AdminDashboardStats = {
  totalOrders: 0,
  activeOrders: 0,
  customsPending: 0,
  delayedAlerts: 0,
  deliveredOrders: 0,
  stageCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
  customsCounts: { green: 0, yellow: 0, red: 0, greenPct: 0, yellowPct: 0, redPct: 0 },
  shipmentCounts: { total: 0, customs: 0, inTransit: 0, delivered: 0 },
  userCounts: { total: 0, customers: 0, staff: 0 },
  onTimeRatePct: 100,
};

interface WorkspaceContextValue {
  isLoadingData: boolean;
  isMutating: boolean;
  orders: VehicleOrder[];
  notifications: AppNotification[];
  tickets: SupportTicket[];
  shipments: ShipmentItem[];
  users: SystemUser[];
  settings: SystemSettings;
  activities: AuditActivity[];
  adminStats: AdminDashboardStats;
  reportSummary: ReportSummary | null;
  lastInviteCode: { email: string; code: string } | null;
  clearLastInviteCode: () => void;
  navigate: (
    screen: import('../types').ScreenId,
    options?: {
      orderId?: string;
      prefillSupport?: string;
      editOrderId?: string | null;
      stageFilter?: number | 'all';
    }
  ) => void;
  goBack: () => void;
  trackOrderByQuery: (query: string) => Promise<void>;
  updateOrderStage: (orderId: string, newStage: number, note: string) => Promise<void>;
  revertOrderStage: (orderId: string) => Promise<void>;
  updateOrderCustoms: (orderId: string, customsStatus: CustomsStatus, customsCode?: string) => Promise<void>;
  updateOrderDetails: (
    orderId: string,
    payload: {
      customerName: string;
      customerEmail: string;
      vehicleModel: string;
      vin: string;
      invoiceAmount: string;
      imageUrl?: string;
      vehicleSpecs?: VehicleTechnicalSpecs;
    }
  ) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;
  addOrderDocument: (
    orderId: string,
    payload: { title: string; type: string; fileSize: string; fileBase64?: string; mimeType?: string }
  ) => Promise<void>;
  deleteOrderDocument: (orderId: string, docId: string) => Promise<void>;
  downloadOrderDocument: (orderId: string, docId: string, docTitle: string) => Promise<void>;
  togglePaymentStatus: (orderId: string, paymentId: string) => Promise<void>;
  createOrder: (payload: {
    customerName: string;
    customerEmail: string;
    vehicleModel: string;
    vin: string;
    invoiceAmount: string;
    orderCode: string;
    imageUrl?: string;
    vehicleSpecs?: VehicleTechnicalSpecs;
  }) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  createTicket: (payload: { subject: string; category: string; description: string }) => Promise<void>;
  replyToTicket: (ticketId: string, response: string) => Promise<void>;
  createShipment: (payload: {
    trackingCode: string;
    type: 'sea' | 'domestic';
    route: string;
    orderId: string;
    status: 'customs' | 'in_transit' | 'delivered';
  }) => Promise<void>;
  cycleShipmentStatus: (shipmentId: string) => Promise<void>;
  deleteShipment: (shipmentId: string) => Promise<void>;
  createUser: (payload: {
    name: string;
    email: string;
    phone: string;
    role: UserRole;
    roleLabel: string;
    subtitle: string;
    password?: string;
    avatarUrl?: string;
  }) => Promise<void>;
  updateUserRole: (userId: string, role: UserRole, roleLabel: string) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
  updateSettings: (partial: Partial<SystemSettings>) => Promise<void>;
  toggleBaleConnection: () => Promise<void>;
  updateProfileAvatar: (avatarUrl: string) => Promise<void>;
  loadReportSummary: (fromDate?: string, toDate?: string) => Promise<void>;
  exportReportCsv: (fromDate?: string, toDate?: string) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { t, stageTitle } = useLanguage();
  const {
    currentScreen,
    setCurrentScreen,
    history,
    setHistory,
    selectedOrderId,
    setSelectedOrderId,
    setEditingOrderId,
    setAdminOrderStageFilter,
    setSupportPrefillOrder,
    showToast,
    requestConfirm,
    setMobileDrawerOpen,
  } = useNavigationState();

  const {
    userRole,
    isAuthenticated,
    setAuthUser,
    setBaleConnected,
    setPendingAdminScreen,
    refreshAuthStatus,
    onWorkspaceHydrateRef,
  } = useAuthState();

  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [orders, setOrders] = useState<VehicleOrder[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [shipments, setShipments] = useState<ShipmentItem[]>([]);
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [activities, setActivities] = useState<AuditActivity[]>([]);
  const [adminStats, setAdminStats] = useState<AdminDashboardStats>(EMPTY_STATS);
  const [reportSummary, setReportSummary] = useState<ReportSummary | null>(null);
  const [lastInviteCode, setLastInviteCode] = useState<{ email: string; code: string } | null>(null);

  const loadCustomerWorkspace = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const [ordersRes, notifsRes, ticketsRes, profileRes] = await Promise.all([
        apiFetch<{ orders: VehicleOrder[] }>('/api/orders'),
        apiFetch<{ notifications: AppNotification[] }>('/api/notifications'),
        apiFetch<{ tickets: SupportTicket[] }>('/api/tickets'),
        apiFetch<{ baleConnected: boolean }>('/api/profile/summary'),
      ]);
      setOrders(ordersRes.orders);
      setNotifications(notifsRes.notifications);
      setTickets(ticketsRes.tickets);
      setBaleConnected(profileRes.baleConnected);
    } finally {
      setIsLoadingData(false);
    }
  }, [setBaleConnected]);

  const loadAdminWorkspace = useCallback(async () => {
    setIsLoadingData(true);
    try {
      const [dashRes, notifsRes, ticketsRes, settingsRes] = await Promise.all([
        apiFetch<{
          orders: VehicleOrder[];
          activities: AuditActivity[];
          shipments: ShipmentItem[];
          stats: AdminDashboardStats;
        }>('/api/admin/dashboard'),
        apiFetch<{ notifications: AppNotification[] }>('/api/notifications'),
        apiFetch<{ tickets: SupportTicket[] }>('/api/tickets'),
        apiFetch<{ settings: SystemSettings }>('/api/admin/settings'),
      ]);
      setOrders(dashRes.orders);
      setActivities(dashRes.activities);
      setShipments(dashRes.shipments);
      setAdminStats(dashRes.stats);
      setNotifications(notifsRes.notifications);
      setTickets(ticketsRes.tickets);
      setSettings(settingsRes.settings);

      // Users list requires admin or sales role — load gracefully if permitted
      try {
        const usersRes = await apiFetch<{ users: SystemUser[] }>('/api/admin/users');
        setUsers(usersRes.users);
      } catch {
        setUsers([]);
      }
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    onWorkspaceHydrateRef.current = async (isAdmin: boolean) => {
      if (isAdmin) {
        await loadAdminWorkspace();
      } else {
        await loadCustomerWorkspace();
      }
    };
  }, [loadAdminWorkspace, loadCustomerWorkspace, onWorkspaceHydrateRef]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash(window.location.hash);
      if (isAdminProtectedScreen(parsed.screen) && (!isAuthenticated || userRole !== 'admin')) {
        setPendingAdminScreen(parsed.screen);
        setCurrentScreen('admin-login');
        window.location.hash = '#/admin/login';
        return;
      }
      if (isCustomerProtectedScreen(parsed.screen)) {
        if (!isAuthenticated) {
          setCurrentScreen('login');
          window.location.hash = '#/login';
          return;
        }
        if (userRole === 'admin') {
          setCurrentScreen('admin-dashboard');
          window.location.hash = '#/admin';
          return;
        }
      }
      setCurrentScreen(parsed.screen);
      if (parsed.orderId) setSelectedOrderId(parsed.orderId);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [isAuthenticated, setCurrentScreen, setPendingAdminScreen, setSelectedOrderId, userRole]);

  const navigate = useCallback(
    (
      screen: import('../types').ScreenId,
      options?: {
        orderId?: string;
        prefillSupport?: string;
        editOrderId?: string | null;
        stageFilter?: number | 'all';
      }
    ) => {
      setMobileDrawerOpen(false);
      if (isAdminProtectedScreen(screen) && (!isAuthenticated || userRole !== 'admin')) {
        if (options?.orderId) setSelectedOrderId(options.orderId);
        if (options?.editOrderId !== undefined) setEditingOrderId(options.editOrderId);
        if (options?.stageFilter !== undefined) setAdminOrderStageFilter(options.stageFilter);
        setPendingAdminScreen(screen);
        setCurrentScreen('admin-login');
        window.location.hash = '#/admin/login';
        return;
      }

      if (isCustomerProtectedScreen(screen)) {
        if (!isAuthenticated) {
          setCurrentScreen('login');
          window.location.hash = '#/login';
          return;
        }
        if (userRole === 'admin') {
          setCurrentScreen('admin-dashboard');
          window.location.hash = '#/admin';
          return;
        }
      }

      const nextOrderId = options?.orderId ?? selectedOrderId;
      if (options?.orderId) setSelectedOrderId(options.orderId);
      if (options?.prefillSupport !== undefined) setSupportPrefillOrder(options.prefillSupport);
      if (options?.editOrderId !== undefined) {
        setEditingOrderId(options.editOrderId);
      } else if (screen !== 'admin-order-new') {
        setEditingOrderId(null);
      }
      if (options?.stageFilter !== undefined) setAdminOrderStageFilter(options.stageFilter);

      setHistory((prev) => [...prev.slice(-15), currentScreen]);
      setCurrentScreen(screen);

      const nextHash = screenToHash(screen, nextOrderId);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [
      currentScreen,
      isAuthenticated,
      selectedOrderId,
      setAdminOrderStageFilter,
      setCurrentScreen,
      setEditingOrderId,
      setHistory,
      setMobileDrawerOpen,
      setPendingAdminScreen,
      setSelectedOrderId,
      setSupportPrefillOrder,
      userRole,
    ]
  );

  const goBack = useCallback(() => {
    if (history.length > 0) {
      const prev = history[history.length - 1];
      setHistory((h) => h.slice(0, -1));
      setCurrentScreen(prev);
      window.location.hash = screenToHash(prev, selectedOrderId);
    } else if (!isAuthenticated) {
      navigate('portal-select');
    } else {
      navigate(userRole === 'admin' ? 'admin-dashboard' : 'dashboard');
    }
  }, [history, isAuthenticated, navigate, selectedOrderId, setCurrentScreen, setHistory, userRole]);

  const trackOrderByQuery = async (query: string) => {
    const clean = query.trim();
    if (!clean) {
      navigate('order-tracking', { orderId: orders[0]?.id ?? 'ORD-1403-0042' });
      return;
    }
    try {
      const res = await apiFetch<{ order: VehicleOrder | null }>(
        `/api/orders/lookup?q=${encodeURIComponent(clean)}`
      );
      if (res.order) {
        navigate('order-tracking', { orderId: res.order.id });
      } else {
        navigate('not-found');
      }
    } catch {
      navigate('not-found');
    }
  };

  const updateOrderStage = async (orderId: string, newStage: number, note: string) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ order: VehicleOrder }>(
        `/api/admin/orders/${encodeURIComponent(orderId)}/stage`,
        { method: 'POST', body: JSON.stringify({ stage: newStage, note }) }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      await loadAdminWorkspace();
      const stageName = stageTitle(newStage);
      showToast(t.toasts.stageUpdated(orderId, stageName));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.stageUpdateError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const revertOrderStage = async (orderId: string) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ order: VehicleOrder }>(
        `/api/admin/orders/${encodeURIComponent(orderId)}/revert-stage`,
        { method: 'POST' }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      await loadAdminWorkspace();
      showToast(t.toasts.stageReverted, 'warning');
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.stageRevertError, 'warning');
    } finally {
      setIsMutating(false);
    }
  };

  const updateOrderCustoms = async (
    orderId: string,
    customsStatus: CustomsStatus,
    customsCode?: string
  ) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ order: VehicleOrder }>(
        `/api/admin/orders/${encodeURIComponent(orderId)}/customs`,
        { method: 'PATCH', body: JSON.stringify({ customsStatus, customsCode }) }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      await loadAdminWorkspace();
      showToast(t.toasts.customsUpdated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.customsUpdateError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const updateOrderDetails = async (
    orderId: string,
    payload: {
      customerName: string;
      customerEmail: string;
      vehicleModel: string;
      vin: string;
      invoiceAmount: string;
      imageUrl?: string;
      vehicleSpecs?: VehicleTechnicalSpecs;
    }
  ) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ order: VehicleOrder }>(
        `/api/admin/orders/${encodeURIComponent(orderId)}`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      await loadAdminWorkspace();
      showToast(t.toasts.orderUpdated(orderId));
      navigate('admin-order-detail', { orderId, editOrderId: null });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.orderUpdateError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const deleteOrder = async (orderId: string) => {
    requestConfirm({
      title: t.toasts.deleteOrderTitle(orderId),
      message: t.toasts.deleteOrderMessage,
      confirmLabel: t.toasts.deleteOrderConfirm,
      tone: 'danger',
      onConfirm: async () => {
        setIsMutating(true);
        try {
          await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' });
          await loadAdminWorkspace();
          showToast(t.toasts.orderDeleted(orderId), 'warning');
          navigate('admin-orders', { stageFilter: 'all' });
        } catch (err) {
          showToast(err instanceof Error ? err.message : t.toasts.orderDeleteError, 'danger');
        } finally {
          setIsMutating(false);
        }
      },
    });
  };

  const addOrderDocument = async (
    orderId: string,
    payload: { title: string; type: string; fileSize: string; fileBase64?: string; mimeType?: string }
  ) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ order: VehicleOrder }>(
        `/api/admin/orders/${encodeURIComponent(orderId)}/documents`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      showToast(t.toasts.docAdded(payload.title));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.docAddError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const deleteOrderDocument = async (orderId: string, docId: string) => {
    requestConfirm({
      title: t.toasts.deleteDocTitle,
      message: t.toasts.deleteDocMessage,
      confirmLabel: t.toasts.deleteDocConfirm,
      tone: 'danger',
      onConfirm: async () => {
        setIsMutating(true);
        try {
          const res = await apiFetch<{ order: VehicleOrder }>(
            `/api/admin/orders/${encodeURIComponent(orderId)}/documents/${encodeURIComponent(docId)}`,
            { method: 'DELETE' }
          );
          setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
          showToast(t.toasts.docDeleted, 'warning');
        } catch (err) {
          showToast(err instanceof Error ? err.message : t.toasts.docDeleteError, 'danger');
        } finally {
          setIsMutating(false);
        }
      },
    });
  };

  const downloadOrderDocument = async (orderId: string, docId: string, docTitle: string) => {
    try {
      await downloadAuthenticatedBlob(
        `/api/orders/${encodeURIComponent(orderId)}/documents/${encodeURIComponent(docId)}/download`,
        `${orderId}-${docTitle}`
      );
      showToast(t.toasts.docDownloaded(docTitle));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.docDownloadError, 'danger');
    }
  };

  const togglePaymentStatus = async (orderId: string, paymentId: string) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ order: VehicleOrder }>(
        `/api/admin/orders/${encodeURIComponent(orderId)}/payments/${encodeURIComponent(paymentId)}`,
        { method: 'PATCH' }
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      showToast(t.toasts.paymentUpdated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.paymentError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const createOrder = async (payload: {
    customerName: string;
    customerEmail: string;
    vehicleModel: string;
    vin: string;
    invoiceAmount: string;
    orderCode: string;
    imageUrl?: string;
    vehicleSpecs?: VehicleTechnicalSpecs;
  }) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ order: VehicleOrder }>('/api/admin/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await loadAdminWorkspace();
      showToast(t.toasts.orderCreated(res.order.id));
      navigate('admin-orders', { stageFilter: 'all' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.orderCreateError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const markNotificationRead = async (id: string) => {
    try {
      await apiFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch {
      // Ignore error
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      showToast(t.toasts.allNotifsRead);
    } catch {
      // Ignore error
    }
  };

  const createTicket = async (payload: {
    subject: string;
    category: string;
    description: string;
  }) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ ticket: SupportTicket }>('/api/tickets', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setTickets((prev) => [res.ticket, ...prev]);
      showToast(t.toasts.ticketCreated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.ticketCreateError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const replyToTicket = async (ticketId: string, response: string) => {
    if (!response.trim()) return;
    setIsMutating(true);
    try {
      const res = await apiFetch<{ tickets: SupportTicket[] }>(
        `/api/admin/tickets/${encodeURIComponent(ticketId)}/reply`,
        { method: 'POST', body: JSON.stringify({ response }) }
      );
      setTickets(res.tickets);
      showToast(t.toasts.ticketReplied);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.ticketReplyError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const createShipment = async (payload: {
    trackingCode: string;
    type: 'sea' | 'domestic';
    route: string;
    orderId: string;
    status: 'customs' | 'in_transit' | 'delivered';
  }) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ shipment: ShipmentItem }>('/api/admin/shipments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setShipments((prev) => [res.shipment, ...prev]);
      await loadAdminWorkspace();
      showToast(t.toasts.shipmentCreated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.shipmentCreateError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const cycleShipmentStatus = async (shipmentId: string) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ shipments: ShipmentItem[] }>(
        `/api/admin/shipments/${encodeURIComponent(shipmentId)}/cycle`,
        { method: 'PATCH' }
      );
      setShipments(res.shipments);
      await loadAdminWorkspace();
      showToast(t.toasts.shipmentStatusChanged);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.shipmentStatusError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const deleteShipment = async (shipmentId: string) => {
    requestConfirm({
      title: t.toasts.deleteShipmentTitle,
      message: t.toasts.deleteShipmentMessage,
      confirmLabel: t.toasts.deleteShipmentConfirm,
      tone: 'danger',
      onConfirm: async () => {
        setIsMutating(true);
        try {
          const res = await apiFetch<{ shipments: ShipmentItem[] }>(
            `/api/admin/shipments/${encodeURIComponent(shipmentId)}`,
            { method: 'DELETE' }
          );
          setShipments(res.shipments);
          await loadAdminWorkspace();
          showToast(t.toasts.shipmentDeleted, 'warning');
        } catch (err) {
          showToast(err instanceof Error ? err.message : t.toasts.shipmentDeleteError, 'danger');
        } finally {
          setIsMutating(false);
        }
      },
    });
  };

  const createUser = async (payload: {
    name: string;
    email: string;
    phone: string;
    role: UserRole;
    roleLabel: string;
    subtitle: string;
    password?: string;
    avatarUrl?: string;
  }) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ users: SystemUser[]; inviteCode?: string | null }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setUsers(res.users);
      if (res.inviteCode) {
        setLastInviteCode({ email: payload.email, code: res.inviteCode });
      }
      await loadAdminWorkspace();
      showToast(t.toasts.userCreated(payload.name, payload.roleLabel));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.userCreateError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const updateUserRole = async (userId: string, role: UserRole, roleLabel: string) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ users: SystemUser[] }>(
        `/api/admin/users/${encodeURIComponent(userId)}/role`,
        { method: 'PATCH', body: JSON.stringify({ role, roleLabel }) }
      );
      setUsers(res.users);
      showToast(t.toasts.userRoleChanged(roleLabel));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.userRoleError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const deleteUser = async (userId: string) => {
    requestConfirm({
      title: t.toasts.deleteUserTitle,
      message: t.toasts.deleteUserMessage,
      confirmLabel: t.toasts.deleteUserConfirm,
      tone: 'danger',
      onConfirm: async () => {
        setIsMutating(true);
        try {
          const res = await apiFetch<{ users: SystemUser[] }>(
            `/api/admin/users/${encodeURIComponent(userId)}`,
            { method: 'DELETE' }
          );
          setUsers(res.users);
          await loadAdminWorkspace();
          showToast(t.toasts.userDeleted, 'warning');
        } catch (err) {
          showToast(err instanceof Error ? err.message : t.toasts.userDeleteError, 'danger');
        } finally {
          setIsMutating(false);
        }
      },
    });
  };

  const updateSettings = async (partial: Partial<SystemSettings>) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ settings: SystemSettings }>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(partial),
      });
      setSettings(res.settings);
      showToast(t.toasts.settingsSaved);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.settingsError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const toggleBaleConnection = async () => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ baleConnected: boolean }>('/api/profile/bale', { method: 'PATCH' });
      setBaleConnected(res.baleConnected);
      showToast(
        res.baleConnected ? t.toasts.baleEnabled : t.toasts.baleDisabled,
        res.baleConnected ? 'success' : 'warning'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.baleError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const updateProfileAvatar = async (avatarUrl: string) => {
    setIsMutating(true);
    try {
      const res = await apiFetch<{ avatarUrl?: string }>('/api/profile/avatar', {
        method: 'PATCH',
        body: JSON.stringify({ avatarUrl }),
      });
      setAuthUser((prev) => (prev ? { ...prev, avatarUrl: res.avatarUrl } : prev));
      await refreshAuthStatus();
      showToast(t.toasts.avatarUpdated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.avatarError, 'danger');
    } finally {
      setIsMutating(false);
    }
  };

  const loadReportSummary = useCallback(async (fromDate?: string, toDate?: string) => {
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const res = await apiFetch<{ report: ReportSummary }>(`/api/admin/reports?${params.toString()}`);
      setReportSummary(res.report);
    } catch {
      // Ignore unauthorized or network error
    }
  }, []);

  const exportReportCsv = async (fromDate?: string, toDate?: string) => {
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      await downloadAuthenticatedBlob(
        `/api/admin/reports/export?${params.toString()}`,
        'vehicle-import-report.csv'
      );
      showToast(t.toasts.csvDownloaded);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.toasts.csvError, 'danger');
    }
  };

  const resetDemoData = async () => {
    requestConfirm({
      title: t.toasts.resetDemoTitle,
      message: t.toasts.resetDemoMessage,
      confirmLabel: t.toasts.resetDemoConfirm,
      tone: 'warning',
      onConfirm: async () => {
        setIsMutating(true);
        try {
          const res = await apiFetch<{
            orders: VehicleOrder[];
            notifications: AppNotification[];
            tickets: SupportTicket[];
            shipments: ShipmentItem[];
            users: SystemUser[];
            settings: SystemSettings;
            activities: AuditActivity[];
            stats: AdminDashboardStats;
          }>('/api/admin/reset-demo', { method: 'POST' });
          setOrders(res.orders);
          setNotifications(res.notifications);
          setTickets(res.tickets);
          setShipments(res.shipments);
          setUsers(res.users);
          setSettings(res.settings);
          setActivities(res.activities);
          setAdminStats(res.stats);
          setAdminOrderStageFilter('all');
          showToast(t.toasts.resetDemoSuccess);
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : t.toasts.resetDemoError,
            'warning'
          );
        } finally {
          setIsMutating(false);
        }
      },
    });
  };

  return (
    <WorkspaceContext.Provider
      value={{
        isLoadingData,
        isMutating,
        orders,
        notifications,
        tickets,
        shipments,
        users,
        settings,
        activities,
        adminStats,
        reportSummary,
        lastInviteCode,
        clearLastInviteCode: () => setLastInviteCode(null),
        navigate,
        goBack,
        trackOrderByQuery,
        updateOrderStage,
        revertOrderStage,
        updateOrderCustoms,
        updateOrderDetails,
        deleteOrder,
        addOrderDocument,
        deleteOrderDocument,
        downloadOrderDocument,
        togglePaymentStatus,
        createOrder,
        markNotificationRead,
        markAllNotificationsRead,
        createTicket,
        replyToTicket,
        createShipment,
        cycleShipmentStatus,
        deleteShipment,
        createUser,
        updateUserRole,
        deleteUser,
        updateSettings,
        toggleBaleConnection,
        updateProfileAvatar,
        loadReportSummary,
        exportReportCsv,
        resetDemoData,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspaceState() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspaceState must be used inside WorkspaceProvider');
  return ctx;
}
