import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MaterialIcon } from './MaterialIcon';

export function FloatingUtilityDock() {
  const {
    currentScreen,
    userRole,
    navigate,
    notifications,
    theme,
    toggleTheme,
    t,
    isRtl,
    formatNumber,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);

  const isAuthScreen =
    currentScreen === 'portal-select' ||
    currentScreen === 'login' ||
    currentScreen === 'admin-login';
  const isAdminMode = userRole === 'admin' || currentScreen.startsWith('admin-');
  const unreadCount = notifications.filter((n) => !n.read).length;

  if (collapsed) {
    return (
      <div className="fixed end-2.5 sm:end-4 top-1/2 -translate-y-1/2 z-40">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label={t.common.expandDock}
          title={t.common.expandDock}
          className="relative inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-surface-card/95 backdrop-blur-md border border-line shadow-lg text-brand hover:border-accent transition-colors cursor-pointer"
        >
          <MaterialIcon name="tune" className="text-title-md" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={t.common.utilityDockAria}
      className="fixed end-2.5 sm:end-4 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center gap-1.5 w-12 p-1.5 rounded-2xl bg-surface-card/95 backdrop-blur-md border border-line shadow-lg"
    >
      {/* Collapse Button */}
      <button
        type="button"
        onClick={() => setCollapsed(true)}
        aria-label={t.common.collapseDock}
        title={t.common.collapseDock}
        className="inline-flex items-center justify-center w-9 h-7 rounded-xl text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
      >
        <MaterialIcon
          name={isRtl ? 'chevron_left' : 'chevron_right'}
          className="text-title-md"
        />
      </button>

      {/* Vertical Language Switcher */}
      <LanguageSwitcher vertical />

      {/* Theme Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? t.common.switchToLight : t.common.switchToDark}
        title={theme === 'dark' ? t.common.lightMode : t.common.darkMode}
        className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-surface-subtle border border-line text-brand hover:border-accent transition-colors cursor-pointer"
      >
        <MaterialIcon
          name={theme === 'dark' ? 'light_mode' : 'dark_mode'}
          className="text-title-md"
        />
      </button>

      {/* Quick Utility Shortcuts (when authenticated) */}
      {!isAuthScreen && (
        <>
          <span aria-hidden="true" className="w-6 h-px bg-line my-0.5" />

          {isAdminMode ? (
            <>
              <button
                type="button"
                onClick={() => navigate('admin-order-new', { editOrderId: null })}
                aria-label={t.adminDashboard.newOrder}
                title={t.adminDashboard.newOrder}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer ${
                  currentScreen === 'admin-order-new'
                    ? 'bg-cta text-on-cta border-cta'
                    : 'bg-surface-subtle border-line text-ink hover:border-accent'
                }`}
              >
                <MaterialIcon name="add_circle" className="text-title-md" />
              </button>
              <button
                type="button"
                onClick={() => navigate('admin-reports')}
                aria-label={t.nav.adminReports}
                title={t.nav.adminReports}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer ${
                  currentScreen === 'admin-reports'
                    ? 'bg-cta text-on-cta border-cta'
                    : 'bg-surface-subtle border-line text-ink hover:border-accent'
                }`}
              >
                <MaterialIcon name="bar_chart" className="text-title-md" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('orders')}
                aria-label={t.dashboard.searchOrders}
                title={t.dashboard.searchOrders}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer ${
                  currentScreen === 'orders'
                    ? 'bg-cta text-on-cta border-cta'
                    : 'bg-surface-subtle border-line text-ink hover:border-accent'
                }`}
              >
                <MaterialIcon name="search" className="text-title-md" />
              </button>
              <button
                type="button"
                onClick={() => navigate('notifications')}
                aria-label={t.nav.notifications}
                title={t.nav.notifications}
                className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer ${
                  currentScreen === 'notifications'
                    ? 'bg-cta text-on-cta border-cta'
                    : 'bg-surface-subtle border-line text-ink hover:border-accent'
                }`}
              >
                <MaterialIcon name="notifications" className="text-title-md" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -end-1 min-w-4 h-4 px-1 rounded-full bg-warning text-on-warning font-label text-[10px] leading-4 text-center tabular-nums">
                    {formatNumber(unreadCount)}
                  </span>
                )}
              </button>
            </>
          )}
        </>
      )}
    </aside>
  );
}
