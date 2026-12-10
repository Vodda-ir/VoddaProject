/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmModal } from './components/ConfirmModal';
import { DesktopSidebar } from './components/DesktopSidebar';
import { FloatingUtilityDock } from './components/FloatingUtilityDock';
import { LoadingSkeleton } from './components/LoadingSkeleton';
import { MaterialIcon } from './components/MaterialIcon';
import { MobileDrawer } from './components/MobileDrawer';
import { AppProvider, useApp } from './context/AppContext';
import { AdminDashboardScreen } from './screens/AdminDashboardScreen';
import { AdminLoginScreen } from './screens/AdminLoginScreen';
import { AdminOrderDetailScreen } from './screens/AdminOrderDetailScreen';
import { AdminOrderNewScreen } from './screens/AdminOrderNewScreen';
import { AdminOrdersScreen } from './screens/AdminOrdersScreen';
import { AdminReportsScreen } from './screens/AdminReportsScreen';
import { AdminSettingsScreen } from './screens/AdminSettingsScreen';
import { AdminShipmentsScreen } from './screens/AdminShipmentsScreen';
import { AdminUsersScreen } from './screens/AdminUsersScreen';
import { CustomerDashboardScreen } from './screens/CustomerDashboardScreen';
import { LoginScreen } from './screens/LoginScreen';
import { NotFoundScreen } from './screens/NotFoundScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { OrderTrackingScreen } from './screens/OrderTrackingScreen';
import { OrdersOverviewScreen } from './screens/OrdersOverviewScreen';
import { PortalGatewayScreen } from './screens/PortalGatewayScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SupportScreen } from './screens/SupportScreen';

function AppContent() {
  const { currentScreen, toast, isInitializing } = useApp();

  const isAuthScreen =
    currentScreen === 'portal-select' ||
    currentScreen === 'login' ||
    currentScreen === 'admin-login';

  const renderScreen = () => {
    if (isInitializing && !isAuthScreen) {
      return <LoadingSkeleton />;
    }

    switch (currentScreen) {
      case 'portal-select':
        return <PortalGatewayScreen />;
      case 'login':
        return <LoginScreen />;
      case 'admin-login':
        return <AdminLoginScreen />;
      case 'dashboard':
        return <CustomerDashboardScreen />;
      case 'orders':
        return <OrdersOverviewScreen />;
      case 'order-tracking':
        return <OrderTrackingScreen />;
      case 'notifications':
        return <NotificationsScreen />;
      case 'support':
        return <SupportScreen />;
      case 'profile':
        return <ProfileScreen />;
      case 'not-found':
        return <NotFoundScreen />;
      case 'admin-dashboard':
        return <AdminDashboardScreen />;
      case 'admin-orders':
        return <AdminOrdersScreen />;
      case 'admin-order-detail':
        return <AdminOrderDetailScreen />;
      case 'admin-order-new':
        return <AdminOrderNewScreen />;
      case 'admin-shipments':
        return <AdminShipmentsScreen />;
      case 'admin-users':
        return <AdminUsersScreen />;
      case 'admin-reports':
        return <AdminReportsScreen />;
      case 'admin-settings':
        return <AdminSettingsScreen />;
      default:
        return <NotFoundScreen />;
    }
  };

  return (
    <div
      className={`min-h-screen bg-canvas text-ink font-body ${
        isAuthScreen ? '' : 'lg:ps-72'
      }`}
    >
      {!isAuthScreen && <DesktopSidebar />}

      <div className="min-h-screen w-full flex flex-col">
        <div
          className={`w-full min-h-screen bg-canvas mx-auto ${
            isAuthScreen
              ? 'max-w-7xl md:pe-16'
              : 'max-w-7xl md:pe-16 lg:ps-gutter-lg lg:pe-20 xl:ps-section xl:pe-24'
          }`}
        >
          {renderScreen()}
        </div>
      </div>

      <FloatingUtilityDock />
      <BottomNav />
      <MobileDrawer />
      <ConfirmModal />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 inset-x-0 lg:start-72 z-50 flex justify-center px-page-margin pointer-events-none"
        >
          <div
            className={`pointer-events-auto flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full border shadow-xl font-label text-label-sm ${
              toast.tone === 'warning'
                ? 'bg-warning text-on-warning border-warning'
                : toast.tone === 'danger'
                  ? 'bg-danger text-on-danger border-danger'
                  : 'bg-surface-card text-ink border-accent card-elevated'
            }`}
          >
            <MaterialIcon
              name={
                toast.tone === 'warning'
                  ? 'warning'
                  : toast.tone === 'danger'
                    ? 'error'
                    : 'check_circle'
              }
              className="text-title-md shrink-0"
            />
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
