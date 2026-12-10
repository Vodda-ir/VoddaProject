import React from 'react';
import { useApp } from '../context/AppContext';
import type { ScreenId } from '../types';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MaterialIcon } from './MaterialIcon';
import { UserAvatar } from './UserAvatar';

interface NavGroup {
  title: string;
  items: { id: ScreenId; label: string; icon: string }[];
}

export function DesktopSidebar() {
  const {
    authUser,
    currentScreen,
    navigate,
    userRole,
    staffRole,
    currentUserName,
    currentUserEmail,
    orders,
    notifications,
    theme,
    toggleTheme,
    resetDemoData,
    logout,
    t,
    formatNumber,
  } = useApp();

  const unreadCount = notifications.filter((n) => !n.read).length;
  const canResetDemo = userRole === 'admin' && staffRole === 'admin';

  const customerGroup: NavGroup = {
    title: t.nav.customerPanel,
    items: [
      { id: 'dashboard', label: t.nav.dashboard, icon: 'home' },
      { id: 'orders', label: t.nav.orders, icon: 'directions_car' },
      { id: 'order-tracking', label: t.nav.tracking, icon: 'timeline' },
      { id: 'notifications', label: t.nav.notifications, icon: 'notifications' },
      { id: 'support', label: t.nav.support, icon: 'support_agent' },
      { id: 'profile', label: t.nav.profile, icon: 'person' },
    ],
  };

  const adminGroup: NavGroup = {
    title: t.nav.adminOps,
    items: [
      { id: 'admin-dashboard', label: t.nav.adminDashboard, icon: 'dashboard' },
      { id: 'admin-orders', label: t.nav.adminOrders, icon: 'list_alt' },
      { id: 'admin-order-detail', label: t.nav.adminOrderDetail, icon: 'fact_check' },
      { id: 'admin-order-new', label: t.nav.adminOrderNew, icon: 'add_circle' },
      { id: 'admin-shipments', label: t.nav.adminShipments, icon: 'local_shipping' },
      { id: 'admin-users', label: t.nav.adminUsers, icon: 'group' },
      { id: 'admin-reports', label: t.nav.adminReports, icon: 'bar_chart' },
      { id: 'admin-settings', label: t.nav.adminSettings, icon: 'settings' },
    ],
  };

  const visibleGroups: NavGroup[] = userRole === 'admin' ? [adminGroup] : [customerGroup];

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 lg:start-0 bg-surface border-e border-line p-gutter-lg justify-between overflow-y-auto z-40">
      <div className="flex flex-col gap-gutter-lg">
        {/* Brand Wordmark */}
        <div className="flex items-center gap-gutter-md pb-gutter-md border-b border-line">
          <span className="w-10 h-10 rounded-full bg-surface-subtle border border-accent inline-flex items-center justify-center text-brand shrink-0">
            <MaterialIcon name="directions_car" className="text-title-lg" />
          </span>
          <div className="flex flex-col min-w-0">
            <span className="font-headline text-title-md text-ink truncate">
              {t.appShortName}
            </span>
            <span className="font-label text-label-sm text-ink-muted truncate">
              {t.corridorShort}
            </span>
          </div>
        </div>

        {/* Role-Scoped Navigation */}
        <nav aria-label={t.nav.navAria} className="flex flex-col gap-gutter-lg">
          {visibleGroups.map((group) => (
            <div key={group.title} className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-brand px-gutter-sm pb-gutter-xs">
                {group.title}
              </span>
              {group.items.map((item) => {
                const active = currentScreen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      navigate(item.id, {
                        editOrderId: item.id === 'admin-order-new' ? null : undefined,
                      })
                    }
                    className={`w-full flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md font-label text-label-sm text-start transition-colors duration-state-change whitespace-nowrap ${
                      active
                        ? 'bg-surface-card border border-accent text-ink card-elevated'
                        : 'text-ink-muted hover:bg-surface-subtle hover:text-ink border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-gutter-sm min-w-0">
                      <MaterialIcon
                        name={item.icon}
                        className={`text-title-md shrink-0 ${active ? 'text-brand' : ''}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'notifications' && unreadCount > 0 && (
                      <span className="font-label text-label-sm text-warning tabular-nums shrink-0">
                        {formatNumber(unreadCount)}
                      </span>
                    )}
                    {(item.id === 'orders' || item.id === 'admin-orders') && orders.length > 0 && (
                      <span className="font-label text-label-sm text-ink-muted tabular-nums shrink-0">
                        {formatNumber(orders.length)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Active User & Actions Footer */}
      <div className="pt-gutter-md border-t border-line flex flex-col gap-gutter-sm mt-gutter-lg">
        <LanguageSwitcher fullWidth />
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <UserAvatar src={authUser?.avatarUrl} name={currentUserName} size="sm" />
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-sm text-ink truncate">
                {currentUserName}
              </span>
              <span className="bidi-ltr font-label text-label-sm text-ink-muted truncate text-start">
                {currentUserEmail}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? t.common.lightMode : t.common.darkMode}
              aria-label={theme === 'dark' ? t.common.switchToLight : t.common.switchToDark}
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-subtle border border-line text-brand hover:border-accent transition-colors"
            >
              <MaterialIcon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-title-md" />
            </button>
            {canResetDemo && (
              <button
                type="button"
                onClick={resetDemoData}
                title={t.common.resetDemoTitle}
                aria-label={t.common.resetDemoTitle}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-subtle border border-line text-ink-muted hover:border-accent hover:text-brand transition-colors"
              >
                <MaterialIcon name="restart_alt" className="text-title-md" />
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              title={t.common.logout}
              aria-label={t.common.logout}
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-subtle border border-line text-ink-muted hover:border-danger hover:text-danger transition-colors"
            >
              <MaterialIcon name="logout" className="text-title-md" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

