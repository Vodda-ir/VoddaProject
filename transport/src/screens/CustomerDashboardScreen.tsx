import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { UserAvatar } from '../components/UserAvatar';
import { HERO_CAR_IMAGE } from '../constants/assets';
import { useApp } from '../context/AppContext';
import { getCurrentPersianDate, getStagePercentage } from '../utils/persian';

export function CustomerDashboardScreen() {
  const {
    authUser,
    orders,
    notifications,
    navigate,
    trackOrderByQuery,
    currentUserName,
    chassisScope,
    t,
    isRtl,
    formatNumber,
    localizeText,
    stageShort,
  } = useApp();

  const [quickQuery, setQuickQuery] = useState(orders[0]?.id ?? '');
  useEffect(() => {
    if (orders.length > 0 && !quickQuery) {
      setQuickQuery(orders[0].id);
    }
  }, [orders, quickQuery]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeOrders = orders.filter((o) => o.currentStage < 6);
  const inCustomsCount = orders.filter((o) => o.currentStage === 4).length;
  const inTransitCount = orders.filter((o) => o.currentStage === 5).length;
  const deliveredCount = orders.filter((o) => o.currentStage === 6).length;

  const avgProgress = orders.length
    ? Math.round(
        orders.reduce((acc, o) => acc + getStagePercentage(o.currentStage), 0) / orders.length
      )
    : 0;

  const latestNotif = notifications[0];

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10 relative overflow-x-hidden">
      {/* Top Hero & Header */}
      <div className="relative">
        <div className="absolute inset-x-0 top-0 h-56 lg:h-64 overflow-hidden pointer-events-none">
          <SafeImage
            src={HERO_CAR_IMAGE}
            alt={t.dashboard.heroAlt}
            className="w-full h-full object-cover opacity-20 dark:opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-canvas/45 via-canvas/85 to-canvas" />
        </div>

        <header className="relative z-10 flex items-center justify-between gap-gutter-sm px-page-margin lg:px-0 pt-gutter-xl pb-gutter-md">
          <span className="font-headline text-title-lg lg:text-headline-md text-ink truncate">
            {t.appShortName}
          </span>
          <button
            type="button"
            onClick={() => navigate('notifications')}
            aria-label={t.nav.notifications}
            className="relative inline-flex items-center justify-center w-10 h-10 lg:w-auto lg:px-gutter-lg lg:gap-gutter-xs rounded-full bg-surface-card border border-line card-elevated text-ink transition-colors duration-state-change hover:border-accent whitespace-nowrap shrink-0"
          >
            <MaterialIcon name="notifications" className="text-title-md" />
            <span className="hidden lg:inline font-label text-label-sm">
              {t.nav.notifications}
            </span>
            {unreadCount > 0 && (
              <span className="font-label text-label-sm text-warning tabular-nums">
                {formatNumber(unreadCount)}
              </span>
            )}
          </button>
        </header>

        {/* Greeting Banner */}
        <section className="relative z-10 px-page-margin lg:px-0 pt-gutter-sm pb-gutter-lg flex items-center gap-gutter-md">
          {chassisScope ? (
            <span className="w-12 h-12 rounded-full bg-surface-card border border-accent card-elevated inline-flex items-center justify-center text-brand shrink-0">
              <MaterialIcon name="directions_car" className="text-title-lg" />
            </span>
          ) : (
            <UserAvatar src={authUser?.avatarUrl} name={currentUserName} size="lg" />
          )}
          <div className="flex flex-col min-w-0">
            <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-ink mb-gutter-xs text-balance">
              {t.dashboard.greeting(currentUserName)}
            </h1>
            <p className="font-body text-body-md lg:text-body-lg text-ink-muted tabular-nums">
              {orders.length > 0
                ? t.dashboard.registeredOrdersSummary(formatNumber(orders.length))
                : t.dashboard.noOrdersSummary}
            </p>
          </div>
        </section>
      </div>

      {/* Main Content */}
      <main className="relative z-10 px-page-margin lg:px-0 flex flex-col gap-gutter-xl flex-1">
        {/* Desktop Split: Quick Tracking Card + Fleet Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-stretch">
          {/* Dominant High-Contrast Quick Tracking Card */}
          <section className="lg:col-span-5 rounded-xl bg-cta text-on-cta p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md shadow-xl">
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-md pb-gutter-sm border-b border-on-cta-border">
                <div className="flex items-center gap-gutter-md">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-on-cta/12 text-on-cta-accent shrink-0">
                    <MaterialIcon name="directions_boat" className="text-title-md" />
                  </span>
                  <div className="flex flex-col">
                    <span className="font-label text-label-sm text-on-cta-muted">
                      {t.dashboard.originLabel}
                    </span>
                    <span className="font-title text-title-md text-on-cta">
                      {t.dashboard.originValue}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-gutter-md pt-gutter-xs">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-on-cta/12 text-on-cta shrink-0">
                  <MaterialIcon name="pin" className="text-title-md" />
                </span>
                <div className="flex flex-col flex-1 min-w-0">
                  <label
                    htmlFor="quick-vin-input"
                    className="font-label text-label-sm text-on-cta-muted"
                  >
                    {t.dashboard.vinOrOrderLabel}
                  </label>
                  <div className="flex items-center gap-gutter-xs">
                    <input
                      id="quick-vin-input"
                      type="text"
                      dir="ltr"
                      value={quickQuery}
                      onChange={(e) => setQuickQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') trackOrderByQuery(quickQuery);
                      }}
                      placeholder="ORD-1403-0042"
                      className="w-full bg-transparent border-0 p-0 font-title text-title-md text-on-cta text-left tabular-nums placeholder:text-on-cta-muted focus:ring-0 focus:outline-none"
                    />
                    {quickQuery && (
                      <button
                        type="button"
                        onClick={() => setQuickQuery('')}
                        aria-label={t.common.clearText}
                        className="text-on-cta-muted hover:text-on-cta transition-colors shrink-0"
                      >
                        <MaterialIcon name="close" className="text-body-md" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-gutter-md pt-gutter-xs border-t border-on-cta-border">
              <div className="flex items-center gap-gutter-xs">
                <MaterialIcon name="calendar_today" className="text-title-md text-on-cta-muted" />
                <span className="font-label text-label-sm text-on-cta tabular-nums">
                  {formatNumber(getCurrentPersianDate())}
                </span>
              </div>
              <div className="flex items-center gap-gutter-xs">
                <MaterialIcon name="directions_car" className="text-title-md text-on-cta-muted" />
                <span className="font-label text-label-sm text-on-cta tabular-nums">
                  {t.dashboard.registeredCars(formatNumber(orders.length))}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => trackOrderByQuery(quickQuery)}
              className="w-full inline-flex items-center justify-center rounded-full bg-on-cta text-cta py-gutter-md px-gutter-xl font-label text-label-lg transition-opacity duration-state-change hover:opacity-90"
            >
              <span>{t.dashboard.trackOrderBtn}</span>
            </button>
          </section>

          {/* Fleet Summary & Quick Shortcuts */}
          <section className="lg:col-span-7 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-md lg:text-title-lg text-ink">
                {t.dashboard.fleetSummaryTitle}
              </h2>
              <span className="font-label text-label-sm text-success tabular-nums">
                {t.dashboard.totalProgress(formatNumber(avgProgress))}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-gutter-sm lg:gap-gutter-md text-center">
              <div className="rounded-md bg-surface-subtle border border-line p-gutter-sm lg:p-gutter-lg flex flex-col gap-gutter-xs">
                <span className="font-headline text-title-lg lg:text-headline-md text-warning tabular-nums">
                  {formatNumber(inCustomsCount)}
                </span>
                <span className="font-label text-label-sm text-ink-muted">
                  {t.dashboard.inCustoms}
                </span>
              </div>
              <div className="rounded-md bg-surface-subtle border border-line p-gutter-sm lg:p-gutter-lg flex flex-col gap-gutter-xs">
                <span className="font-headline text-title-lg lg:text-headline-md text-brand tabular-nums">
                  {formatNumber(inTransitCount)}
                </span>
                <span className="font-label text-label-sm text-ink-muted">
                  {t.dashboard.inTransit}
                </span>
              </div>
              <div className="rounded-md bg-surface-subtle border border-line p-gutter-sm lg:p-gutter-lg flex flex-col gap-gutter-xs">
                <span className="font-headline text-title-lg lg:text-headline-md text-success tabular-nums">
                  {formatNumber(deliveredCount)}
                </span>
                <span className="font-label text-label-sm text-ink-muted">
                  {t.dashboard.delivered}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-line">
              {latestNotif && (
                <button
                  type="button"
                  onClick={() => navigate('notifications')}
                  className="flex items-center justify-between gap-gutter-sm text-start hover:opacity-85 transition-opacity"
                >
                  <span className="font-label text-label-sm text-ink truncate">
                    {t.dashboard.latestNotif(localizeText(latestNotif.title))}
                  </span>
                  <span className="font-label text-label-sm text-warning tabular-nums shrink-0">
                    {formatNumber(latestNotif.timestamp)}
                  </span>
                </button>
              )}
              <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => navigate('support')}
                  className="rounded-full bg-surface-subtle border border-line px-gutter-lg py-gutter-xs font-label text-label-sm text-ink hover:border-accent transition-colors whitespace-nowrap"
                >
                  {t.dashboard.sendSupportTicket}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('profile')}
                  className="rounded-full bg-surface-subtle border border-line px-gutter-lg py-gutter-xs font-label text-label-sm text-brand hover:border-accent transition-colors whitespace-nowrap"
                >
                  {t.dashboard.baleSettings}
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Active Orders Section */}
        <section className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-lg text-ink">
              {t.dashboard.activeOrdersTitle}
            </h2>
            {orders.length > 0 && (
              <button
                type="button"
                onClick={() => navigate('orders')}
                className="font-label text-label-sm text-ink-muted hover:text-brand transition-colors duration-state-change"
              >
                {t.dashboard.viewAll}
              </button>
            )}
          </div>

          {orders.length === 0 ? (
            <EmptyState
              icon="directions_car"
              title={t.dashboard.emptyTitle}
              description={t.dashboard.emptyDesc}
              actionLabel={t.dashboard.emptyAction}
              onAction={() => navigate('support')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
              {(activeOrders.length > 0 ? activeOrders : orders).slice(0, 6).map((order) => {
                const pct = getStagePercentage(order.currentStage);
                const stageLabel = stageShort(order.currentStage) || t.dashboard.inProgressFallback;
                const statusColor =
                  order.currentStage === 6
                    ? 'text-success'
                    : order.currentStage === 4
                      ? 'text-warning'
                      : 'text-brand';

                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => navigate('order-tracking', { orderId: order.id })}
                    className="text-start rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors duration-state-change hover:border-accent"
                  >
                    <SafeImage
                      src={order.imageUrl}
                      alt={localizeText(order.vehicleModel)}
                      className="w-full h-36 object-cover rounded-md border border-line"
                    />
                    <div className="flex items-start justify-between gap-gutter-sm w-full">
                      <div className="flex flex-col gap-gutter-xs min-w-0">
                        <h3 className="font-title text-title-md text-ink truncate">
                          {localizeText(order.vehicleModel)}
                        </h3>
                        <div className="flex items-center gap-1.5 font-label text-label-sm text-ink-muted tabular-nums truncate">
                          <span>{localizeText(order.vehicleColor)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="bidi-ltr">{order.id}</span>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 font-label text-label-sm shrink-0 whitespace-nowrap ${statusColor}`}
                      >
                        <MaterialIcon
                          name={
                            order.currentStage === 6
                              ? 'verified'
                              : order.currentStage === 4
                                ? 'gavel'
                                : 'local_shipping'
                          }
                          className="text-body-md"
                        />
                        <span>{stageLabel}</span>
                      </span>
                    </div>

                    {/* 6-Point Progress Bar */}
                    <div className="flex flex-col gap-gutter-xs w-full">
                      <div className="flex items-center justify-between text-label-sm font-label">
                        <span className="text-ink-muted tabular-nums">
                          {t.dashboard.stageOfSix(formatNumber(order.currentStage))}
                        </span>
                        <span className="text-brand tabular-nums">
                          {formatNumber(pct)}{isRtl ? '٪' : '%'}
                        </span>
                      </div>
                      <div className="grid grid-cols-6 gap-gutter-xs items-center">
                        {[1, 2, 3, 4, 5, 6].map((step) => {
                          const isDone = step < order.currentStage;
                          const isCurrent = step === order.currentStage;
                          return (
                            <span
                              key={step}
                              className={`h-1.5 rounded-full ${
                                isDone
                                  ? 'bg-accent'
                                  : isCurrent
                                    ? order.currentStage === 6
                                      ? 'bg-success'
                                      : 'bg-warning'
                                    : 'bg-surface-elevated'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-gutter-xs border-t border-line w-full">
                      <span className="font-label text-label-sm text-ink-muted tabular-nums">
                        {t.dashboard.updatedPrefix(formatNumber(order.updatedAt))}
                      </span>
                      <span className="font-label text-label-sm text-ink flex items-center gap-gutter-xs whitespace-nowrap">
                        {t.dashboard.viewDetails}
                        <MaterialIcon
                          name={isRtl ? 'arrow_back' : 'arrow_forward'}
                          className="text-body-md"
                        />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

