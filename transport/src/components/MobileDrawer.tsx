import React, { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import type { ScreenId } from '../types';
import { LanguageSwitcher } from './LanguageSwitcher';
import { MaterialIcon } from './MaterialIcon';
import { UserAvatar } from './UserAvatar';

export function MobileDrawer() {
  const {
    authUser,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    currentScreen,
    navigate,
    userRole,
    staffRole,
    currentUserName,
    currentUserEmail,
    notifications,
    orders,
    theme,
    toggleTheme,
    resetDemoData,
    logout,
    t,
    formatNumber,
  } = useApp();

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', handleKey);
    };
  }, [mobileDrawerOpen, setMobileDrawerOpen]);

  if (!mobileDrawerOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;
  const canResetDemo = userRole === 'admin' && staffRole === 'admin';

  const customerItems: { id: ScreenId; label: string; icon: string }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: 'home' },
    { id: 'orders', label: t.nav.ordersMobile, icon: 'directions_car' },
    { id: 'order-tracking', label: t.nav.trackingMobile, icon: 'timeline' },
    { id: 'notifications', label: t.nav.notifications, icon: 'notifications' },
    { id: 'support', label: t.nav.support, icon: 'support_agent' },
    { id: 'profile', label: t.nav.profile, icon: 'person' },
  ];

  const adminItems: { id: ScreenId; label: string; icon: string }[] = [
    { id: 'admin-dashboard', label: t.nav.adminDashboard, icon: 'dashboard' },
    { id: 'admin-orders', label: t.nav.adminOrders, icon: 'list_alt' },
    { id: 'admin-order-detail', label: t.nav.adminOrderDetail, icon: 'fact_check' },
    { id: 'admin-order-new', label: t.nav.adminOrderNew, icon: 'add_circle' },
    { id: 'admin-shipments', label: t.nav.adminShipments, icon: 'local_shipping' },
    { id: 'admin-users', label: t.nav.adminUsers, icon: 'group' },
    { id: 'admin-reports', label: t.nav.adminReports, icon: 'bar_chart' },
    { id: 'admin-settings', label: t.nav.adminSettings, icon: 'settings' },
  ];

  const activeItems = userRole === 'admin' ? adminItems : customerItems;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.nav.drawerAria}
      className="lg:hidden fixed inset-0 z-50 flex"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-xs"
        onClick={() => setMobileDrawerOpen(false)}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-80 max-w-[85vw] h-full bg-surface border-e border-line p-gutter-lg flex flex-col justify-between overflow-y-auto shadow-2xl">
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between pb-gutter-md border-b border-line">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <UserAvatar src={authUser?.avatarUrl} name={currentUserName} size="sm" />
              <div className="flex flex-col min-w-0">
                <span className="font-headline text-title-md text-ink truncate">
                  {t.nav.systemMenu}
                </span>
                <span className="font-label text-label-sm text-ink-muted truncate">
                  {currentUserName}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label={t.common.closeMenu}
              className="w-10 h-10 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center text-ink"
            >
              <MaterialIcon name="close" className="text-title-md" />
            </button>
          </div>

          <nav className="flex flex-col gap-gutter-xs" aria-label={t.nav.mobileNavAria}>
            {activeItems.map((item) => {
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
                  className={`w-full flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md font-label text-label-sm text-start transition-colors whitespace-nowrap min-h-[44px] ${
                    active
                      ? 'bg-surface-card border border-accent text-ink card-elevated'
                      : 'text-ink-muted hover:bg-surface-subtle border border-transparent'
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
          </nav>
        </div>

        <div className="pt-gutter-md border-t border-line flex flex-col gap-gutter-sm">
          <LanguageSwitcher fullWidth />
          <span className="bidi-ltr font-label text-label-sm text-ink-muted truncate text-start">
            {currentUserEmail}
          </span>
          <div className={`grid gap-gutter-xs ${canResetDemo ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-full bg-surface-subtle border border-line py-gutter-sm px-gutter-sm inline-flex items-center justify-center gap-1 font-label text-label-sm text-brand whitespace-nowrap min-h-[40px]"
            >
              <MaterialIcon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-body-md" />
              <span>{theme === 'dark' ? t.common.lightShort : t.common.darkShort}</span>
            </button>
            {canResetDemo && (
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  void resetDemoData();
                }}
                className="rounded-full bg-surface-subtle border border-line py-gutter-sm px-gutter-sm inline-flex items-center justify-center gap-1 font-label text-label-sm text-ink whitespace-nowrap min-h-[40px]"
              >
                <MaterialIcon name="restart_alt" className="text-body-md" />
                <span>{t.common.reset}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                void logout();
              }}
              className="rounded-full bg-danger/12 border border-danger/40 py-gutter-sm px-gutter-sm inline-flex items-center justify-center gap-1 font-label text-label-sm text-danger whitespace-nowrap min-h-[40px]"
            >
              <MaterialIcon name="logout" className="text-body-md" />
              <span>{t.common.logoutShort}</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

