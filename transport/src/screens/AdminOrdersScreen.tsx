import React, { useMemo, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { UserAvatar } from '../components/UserAvatar';
import { useApp } from '../context/AppContext';

export function AdminOrdersScreen() {
  const {
    orders,
    staffRole,
    deleteOrder,
    navigate,
    adminOrderStageFilter,
    setAdminOrderStageFilter,
    t,
    formatNumber,
    localizeText,
    stageShort,
    customsLabel,
    isRtl,
  } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const canDeleteOrder = staffRole === 'admin';

  const stageTabs: { key: number | 'all'; label: string }[] = [
    { key: 'all', label: t.common.all },
    { key: 1, label: stageShort(1) },
    { key: 2, label: stageShort(2) },
    { key: 3, label: stageShort(3) },
    { key: 4, label: stageShort(4) },
    { key: 5, label: stageShort(5) },
    { key: 6, label: stageShort(6) },
  ];

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (adminOrderStageFilter !== 'all' && o.currentStage !== adminOrderStageFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        o.id.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        localizeText(o.customerName).toLowerCase().includes(q) ||
        o.vehicleModel.toLowerCase().includes(q) ||
        localizeText(o.vehicleModel).toLowerCase().includes(q) ||
        localizeText(o.vehicleColor).toLowerCase().includes(q) ||
        o.vin.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, adminOrderStageFilter, localizeText]);

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.adminOrders.title}
        kicker={t.adminOrders.kicker}
        actions={
          <button
            type="button"
            onClick={() => navigate('admin-order-new', { editOrderId: null })}
            className="inline-flex items-center gap-gutter-xs rounded-full bg-cta text-on-cta px-gutter-lg py-gutter-sm font-label text-label-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <MaterialIcon name="add" className="text-title-md" />
            <span>{t.adminOrders.newOrderBtn}</span>
          </button>
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {/* Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
          <div className="relative flex items-center lg:w-96">
            <MaterialIcon
              name="search"
              className="absolute start-3.5 text-ink-muted text-title-md"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.adminOrders.searchPlaceholder}
              className="w-full rounded-full bg-surface-card border border-line card-elevated px-10 py-gutter-sm font-body text-body-md text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.common.clearSearch}
                className="absolute end-3.5 text-ink-muted hover:text-ink transition-colors"
              >
                <MaterialIcon name="close" className="text-body-md" />
              </button>
            )}
          </div>

          {/* Stage Filter Tabs with Live Counts */}
          <div className="flex items-center gap-gutter-xs overflow-x-auto pb-gutter-xs lg:pb-0">
            {stageTabs.map((tab) => {
              const count =
                tab.key === 'all'
                  ? orders.length
                  : orders.filter((o) => o.currentStage === tab.key).length;
              return (
                <button
                  key={String(tab.key)}
                  type="button"
                  onClick={() => setAdminOrderStageFilter(tab.key)}
                  className={`inline-flex items-center gap-1 rounded-full px-gutter-md py-gutter-xs font-label text-label-sm shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                    adminOrderStageFilter === tab.key
                      ? 'bg-cta text-on-cta'
                      : 'bg-surface-card border border-line text-ink-muted hover:border-accent'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="tabular-nums opacity-75">({formatNumber(count)})</span>
                </button>
              );
            })}
          </div>
        </div>

        <section>
          {filtered.length === 0 ? (
            <EmptyState
              icon="list_alt"
              title={t.adminOrders.emptyTitle}
              description={t.adminOrders.emptyDesc}
              actionLabel={t.adminOrders.emptyAction}
              onAction={() => {
                setAdminOrderStageFilter('all');
                setSearchQuery('');
              }}
            />
          ) : (
            <>
              {/* Mobile Card View with Delete Affordance */}
              <div className="flex flex-col gap-gutter-md md:hidden">
                {filtered.map((order) => {
                  const isDelivered = order.currentStage === 6;
                  return (
                    <div
                      key={order.id}
                      className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-sm hover:border-accent transition-colors"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => navigate('admin-order-detail', { orderId: order.id })}
                          className="bidi-ltr font-title text-title-md text-ink tabular-nums text-start hover:text-brand transition-colors"
                        >
                          {order.id}
                        </button>
                        <div className="flex items-center gap-gutter-xs shrink-0">
                          <span
                            className={`font-label text-label-sm tabular-nums whitespace-nowrap ${
                              isDelivered ? 'text-success' : 'text-brand'
                            }`}
                          >
                            {isDelivered
                              ? t.adminOrders.delivered
                              : t.adminOrders.stageOfSix(formatNumber(order.currentStage))}
                          </span>
                          {canDeleteOrder && (
                            <button
                              type="button"
                              aria-label={t.adminOrders.deleteOrderAria(order.id)}
                              onClick={() => void deleteOrder(order.id)}
                              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-danger/12 text-danger hover:bg-danger hover:text-on-danger transition-colors"
                            >
                              <MaterialIcon name="delete" className="text-body-md" />
                            </button>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('admin-order-detail', { orderId: order.id })}
                        className="text-start flex items-center gap-gutter-sm"
                      >
                        <SafeImage
                          src={order.imageUrl}
                          alt={localizeText(order.vehicleModel)}
                          className="w-16 h-12 rounded-md object-cover border border-line shrink-0"
                        />
                        <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <UserAvatar
                              src={order.customerAvatarUrl}
                              name={localizeText(order.customerName)}
                              size="xs"
                            />
                            <span className="font-body text-body-md text-ink truncate">
                              {localizeText(order.customerName)} · {localizeText(order.vehicleModel)} ({localizeText(order.vehicleColor)})
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-label-sm font-label text-ink-muted tabular-nums w-full">
                            <span>
                              {order.currentStage === 4
                                ? `${customsLabel(order.customsStatus)} · ${order.vin}`
                                : stageShort(order.currentStage)}
                            </span>
                            <span>{formatNumber(order.updatedAt)}</span>
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop & Tablet Full-Width Table View */}
              <div className="hidden md:block rounded-lg bg-surface-card border border-line card-elevated overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-start border-collapse">
                    <thead>
                      <tr className="border-b border-line bg-surface-subtle text-ink-muted font-label text-label-sm">
                        <th className="py-gutter-md px-gutter-lg font-medium">{t.adminOrders.colOrderId}</th>
                        <th className="py-gutter-md px-gutter-lg font-medium">{t.adminOrders.colCustomer}</th>
                        <th className="py-gutter-md px-gutter-lg font-medium">{t.adminOrders.colVehicleVin}</th>
                        <th className="py-gutter-md px-gutter-lg font-medium">{t.adminOrders.colCurrentStage}</th>
                        <th className="py-gutter-md px-gutter-lg font-medium">{t.adminOrders.colCustoms}</th>
                        <th className="py-gutter-md px-gutter-lg font-medium">{t.adminOrders.colUpdated}</th>
                        <th className="py-gutter-md px-gutter-lg font-medium text-end">{t.adminOrders.colActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filtered.map((order) => {
                        const isDelivered = order.currentStage === 6;
                        return (
                          <tr
                            key={order.id}
                            onClick={() => navigate('admin-order-detail', { orderId: order.id })}
                            className="cursor-pointer hover:bg-surface-subtle transition-colors"
                          >
                            <td className="py-gutter-md px-gutter-lg font-title text-label-lg text-ink tabular-nums whitespace-nowrap">
                              <span className="bidi-ltr">{order.id}</span>
                            </td>
                            <td className="py-gutter-md px-gutter-lg">
                              <div className="flex items-center gap-gutter-sm">
                                <UserAvatar
                                  src={order.customerAvatarUrl}
                                  name={localizeText(order.customerName)}
                                  size="sm"
                                />
                                <div className="flex flex-col min-w-0">
                                  <span className="font-body text-body-md text-ink truncate">
                                    {localizeText(order.customerName)}
                                  </span>
                                  <span className="bidi-ltr font-label text-label-sm text-ink-muted text-start truncate">
                                    {order.customerEmail}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="py-gutter-md px-gutter-lg">
                              <div className="flex items-center gap-gutter-sm">
                                <SafeImage
                                  src={order.imageUrl}
                                  alt={localizeText(order.vehicleModel)}
                                  className="w-16 h-12 rounded-md object-cover border border-line shrink-0"
                                />
                                <div className="flex flex-col min-w-0">
                                  <span className="font-body text-body-md text-ink truncate">
                                    {localizeText(order.vehicleModel)} ({localizeText(order.vehicleColor)})
                                  </span>
                                  <span className="bidi-ltr font-label text-label-sm text-ink-muted tabular-nums text-start truncate">
                                    {order.vin}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="py-gutter-md px-gutter-lg whitespace-nowrap">
                              <div className="flex flex-col gap-1">
                                <span
                                  className={`font-label text-label-sm tabular-nums ${
                                    isDelivered ? 'text-success' : 'text-brand'
                                  }`}
                                >
                                  {isDelivered
                                    ? t.adminOrders.delivered
                                    : `${t.adminOrders.stageOfSix(formatNumber(order.currentStage))} · ${stageShort(order.currentStage)}`}
                                </span>
                                <div className="grid grid-cols-6 gap-0.5 w-24">
                                  {[1, 2, 3, 4, 5, 6].map((step) => (
                                    <span
                                      key={step}
                                      className={`h-1 rounded-full ${
                                        step < order.currentStage
                                          ? 'bg-accent'
                                          : step === order.currentStage
                                            ? isDelivered
                                              ? 'bg-success'
                                              : 'bg-warning'
                                            : 'bg-surface-elevated'
                                      }`}
                                    />
                                  ))}
                                </div>
                              </div>
                            </td>
                            <td className="py-gutter-md px-gutter-lg font-label text-label-sm whitespace-nowrap">
                              <span
                                className={
                                  order.customsStatus === 'green'
                                    ? 'text-success'
                                    : order.customsStatus === 'red'
                                      ? 'text-danger'
                                      : 'text-warning'
                                }
                              >
                                {customsLabel(order.customsStatus)}
                              </span>
                            </td>
                            <td className="py-gutter-md px-gutter-lg font-label text-label-sm text-ink-muted tabular-nums whitespace-nowrap">
                              {formatNumber(order.updatedAt)}
                            </td>
                            <td className="py-gutter-md px-gutter-lg text-end whitespace-nowrap">
                              <div className="inline-flex items-center gap-gutter-sm">
                                <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-brand">
                                  {t.common.manage}
                                  <MaterialIcon name={isRtl ? 'arrow_back' : 'arrow_forward'} className="text-body-md" />
                                </span>
                                {canDeleteOrder && (
                                  <button
                                    type="button"
                                    aria-label={t.adminOrders.deleteOrderAria(order.id)}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void deleteOrder(order.id);
                                    }}
                                    className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-danger/12 text-danger hover:bg-danger hover:text-on-danger transition-colors"
                                  >
                                    <MaterialIcon name="delete" className="text-body-md" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
