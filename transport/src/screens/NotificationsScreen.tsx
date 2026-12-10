import React, { useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';

export function NotificationsScreen() {
  const {
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    navigate,
    goBack,
    t,
    formatNumber,
    localizeText,
  } = useApp();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const unreadCount = notifications.filter((n) => !n.read).length;
  const smsCount = notifications.filter((n) => n.channel === 'sms').length;
  const baleCount = notifications.filter((n) => n.channel === 'bale').length;
  const emailCount = notifications.filter((n) => n.channel === 'email').length;

  const visibleList =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const channelLabel: Record<string, string> = {
    sms: t.notifications.sms,
    bale: t.notifications.bale,
    email: t.notifications.email,
  };

  const channelIcon: Record<string, string> = {
    sms: 'sms',
    bale: 'chat',
    email: 'mail',
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.notifications.title}
        kicker={t.notifications.kicker}
        onBack={goBack}
        actions={
          unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex items-center justify-center px-gutter-md py-gutter-xs rounded-full bg-warning text-on-warning font-label text-label-sm tabular-nums whitespace-nowrap hover:opacity-90 transition-opacity"
            >
              {t.notifications.markAllRead(formatNumber(unreadCount))}
            </button>
          ) : undefined
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {/* Channel Stats Row */}
        <section className="grid grid-cols-3 gap-gutter-sm lg:gap-gutter-md text-center">
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-sm lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-headline text-title-lg lg:text-headline-md text-warning tabular-nums">
              {formatNumber(smsCount)}
            </span>
            <span className="font-label text-label-sm text-ink-muted">{t.notifications.sms}</span>
          </div>
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-sm lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-headline text-title-lg lg:text-headline-md text-brand tabular-nums">
              {formatNumber(baleCount)}
            </span>
            <span className="font-label text-label-sm text-ink-muted">{t.notifications.bale}</span>
          </div>
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-sm lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-headline text-title-lg lg:text-headline-md text-success tabular-nums">
              {formatNumber(emailCount)}
            </span>
            <span className="font-label text-label-sm text-ink-muted">{t.notifications.email}</span>
          </div>
        </section>

        {/* Filter Pills */}
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-full px-gutter-lg py-gutter-sm font-label text-label-sm transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-cta text-on-cta'
                  : 'bg-surface-card border border-line text-ink-muted hover:border-accent'
              }`}
            >
              {t.notifications.allCount(formatNumber(notifications.length))}
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`rounded-full px-gutter-lg py-gutter-sm font-label text-label-sm transition-colors whitespace-nowrap ${
                filter === 'unread'
                  ? 'bg-cta text-on-cta'
                  : 'bg-surface-card border border-line text-ink-muted hover:border-accent'
              }`}
            >
              {t.notifications.unreadCount(formatNumber(unreadCount))}
            </button>
          </div>
        </div>

        {/* Notifications List */}
        <section>
          {visibleList.length === 0 ? (
            <EmptyState
              icon="notifications_off"
              title={
                filter === 'unread'
                  ? t.notifications.emptyUnreadTitle
                  : t.notifications.emptyAllTitle
              }
              description={
                filter === 'unread'
                  ? t.notifications.emptyUnreadDesc
                  : t.notifications.emptyAllDesc
              }
              actionLabel={filter === 'unread' ? t.notifications.showAllBtn : undefined}
              onAction={filter === 'unread' ? () => setFilter('all') : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
              {visibleList.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(notif.id);
                    if (notif.orderId) {
                      navigate('order-tracking', { orderId: notif.orderId });
                    }
                  }}
                  className={`text-start rounded-lg bg-surface-card card-elevated p-gutter-lg flex items-start gap-gutter-md transition-colors ${
                    !notif.read
                      ? 'border border-accent'
                      : 'border border-line hover:border-line-strong'
                  }`}
                >
                  <span
                    className={`w-10 h-10 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center shrink-0 ${
                      !notif.read
                        ? notif.channel === 'sms'
                          ? 'text-warning'
                          : 'text-brand'
                        : 'text-ink-muted'
                    }`}
                  >
                    <MaterialIcon
                      name={channelIcon[notif.channel] ?? 'notifications'}
                      className="text-title-md"
                    />
                  </span>
                  <div className="flex-1 flex flex-col gap-gutter-xs min-w-0">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-title text-label-lg text-ink truncate">
                        {localizeText(notif.title)}
                      </h2>
                      {!notif.read && (
                        <span className="font-label text-label-sm text-warning shrink-0 whitespace-nowrap">
                          {t.notifications.newBadge}
                        </span>
                      )}
                    </div>
                    <p className="font-body text-body-md text-ink-muted">
                      {localizeText(notif.message)}
                    </p>
                    <div className="flex items-center gap-1.5 font-label text-label-sm text-ink-muted tabular-nums">
                      <span>{channelLabel[notif.channel] ?? notif.channel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatNumber(notif.timestamp)}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

