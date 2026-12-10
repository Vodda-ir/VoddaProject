import React from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { useApp } from '../context/AppContext';

export function NotFoundScreen() {
  const { authUser, userRole, orders, navigate, t, formatNumber, localizeText } = useApp();

  const homeTarget = !authUser
    ? 'portal-select'
    : userRole === 'admin'
      ? 'admin-dashboard'
      : 'dashboard';
  const homeLabel = !authUser ? t.login.backToPortal : t.common.backToDashboard;

  return (
    <div className="min-h-screen w-full max-w-2xl mx-auto bg-canvas flex flex-col justify-between px-page-margin py-gutter-xl">
      <header className="flex items-center justify-center pt-gutter-md">
        <span className="font-headline text-title-md text-brand">{t.appShortName}</span>
      </header>

      <main className="my-auto flex flex-col items-center text-center gap-gutter-lg py-section">
        <span className="w-16 h-16 rounded-full bg-surface-card border border-line card-elevated inline-flex items-center justify-center text-brand">
          <MaterialIcon name="error_outline" className="text-headline-lg" />
        </span>
        <div className="flex flex-col gap-gutter-sm">
          <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-ink tabular-nums">
            {t.notFound.code}
          </h1>
          <h2 className="font-headline text-title-lg lg:text-headline-md text-ink text-balance">
            {t.notFound.title}
          </h2>
          <p className="font-body text-body-md text-ink-muted max-w-md">{t.notFound.desc}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate(homeTarget)}
          className="inline-flex items-center justify-center rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg transition-opacity duration-state-change hover:opacity-90"
        >
          <span>{homeLabel}</span>
        </button>

        {authUser && orders.length > 0 && (
          <section className="w-full rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-sm text-start mt-gutter-md">
            <span className="font-title text-title-md text-ink">{t.notFound.quickAccess}</span>
            {orders.slice(0, 2).map((order, idx) => (
              <button
                key={order.id}
                type="button"
                onClick={() =>
                  navigate(userRole === 'admin' ? 'admin-order-detail' : 'order-tracking', {
                    orderId: order.id,
                  })
                }
                className={`flex items-center justify-between py-gutter-xs text-start ${
                  idx === 0 ? 'border-b border-line' : ''
                }`}
              >
                <span className="font-body text-body-md text-ink">
                  {localizeText(order.vehicleModel)} (<span className="bidi-ltr">{order.id}</span>)
                </span>
                <span className="font-label text-label-sm text-brand tabular-nums">
                  {t.notFound.stageOfSix(formatNumber(order.currentStage))}
                </span>
              </button>
            ))}
          </section>
        )}
      </main>

      <div className="h-4" />
    </div>
  );
}

