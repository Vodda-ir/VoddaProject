import React from 'react';
import { useApp } from '../context/AppContext';
import type { ScreenId } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: string;
  matchScreens?: ScreenId[];
}

export function BottomNav() {
  const { currentScreen, navigate, userRole, notifications, setMobileDrawerOpen, t, formatNumber } =
    useApp();
  const unreadCount = notifications.filter((n) => !n.read).length;

  if (
    currentScreen === 'portal-select' ||
    currentScreen === 'login' ||
    currentScreen === 'admin-login' ||
    currentScreen === 'not-found'
  ) {
    return null;
  }

  const isAdminDock = userRole === 'admin' || currentScreen.startsWith('admin-');

  const customerItems: NavItem[] = [
    { id: 'dashboard', label: t.nav.dashboardShort, icon: 'home' },
    { id: 'orders', label: t.nav.ordersShort, icon: 'directions_car' },
    {
      id:
        currentScreen === 'notifications'
          ? 'notifications'
          : currentScreen === 'support'
            ? 'support'
            : 'order-tracking',
      label:
        currentScreen === 'notifications'
          ? t.nav.notifications
          : currentScreen === 'support'
            ? t.nav.supportShort
            : t.nav.trackingShort,
      icon:
        currentScreen === 'notifications'
          ? 'notifications'
          : currentScreen === 'support'
            ? 'support_agent'
            : 'timeline',
      matchScreens: ['order-tracking', 'notifications', 'support'],
    },
    { id: 'profile', label: t.nav.profileShort, icon: 'person' },
  ];

  const adminItems: NavItem[] = [
    { id: 'admin-dashboard', label: t.nav.dashboardShort, icon: 'dashboard' },
    {
      id: 'admin-orders',
      label: t.nav.adminOrdersShort,
      icon: 'list_alt',
      matchScreens: ['admin-orders', 'admin-order-detail', 'admin-order-new'],
    },
    { id: 'admin-shipments', label: t.nav.adminShipmentsShort, icon: 'local_shipping' },
    {
      id: 'admin-settings',
      label: t.nav.adminSettingsShort,
      icon: 'settings',
      matchScreens: ['admin-settings', 'admin-users', 'admin-reports'],
    },
  ];

  const items = isAdminDock ? adminItems : customerItems;
  const formattedUnread = formatNumber(unreadCount);

  return (
    <nav
      aria-label={isAdminDock ? t.nav.adminNav : t.nav.mainNav}
      className="lg:hidden fixed bottom-3 inset-x-0 z-30 flex justify-center px-page-margin pointer-events-none"
    >
      <div className="pointer-events-auto flex items-center gap-gutter-xs p-1.5 rounded-full bg-surface-card border border-line shadow-xl">
        {items.map((item) => {
          const isActive =
            currentScreen === item.id ||
            (item.matchScreens ? item.matchScreens.includes(currentScreen) : false);

          if (isActive) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                aria-current="page"
                className="inline-flex items-center gap-gutter-xs rounded-full bg-cta text-on-cta px-gutter-md py-2 min-h-[42px] font-label text-label-sm whitespace-nowrap shrink-0 transition-all duration-state-change"
              >
                <MaterialIcon name={item.icon} className="text-title-md" />
                <span>{item.label}</span>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              aria-label={item.label}
              className="relative inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-subtle text-ink-muted hover:text-ink transition-colors duration-state-change shrink-0"
            >
              <MaterialIcon name={item.icon} className="text-title-md" />
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label={unreadCount > 0 ? t.nav.unreadCountLabel(formattedUnread) : t.nav.fullMenu}
          className="relative inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-subtle text-brand border border-line hover:border-accent transition-colors duration-state-change shrink-0"
        >
          <MaterialIcon name="menu" className="text-title-md" />
          {unreadCount > 0 && (
            <span className="sr-only">{t.nav.unreadSrOnly(formattedUnread)}</span>
          )}
        </button>
      </div>
    </nav>
  );
}

