import React, { useMemo, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { toEnglishDigits } from '../shared/persian';

export function OrdersOverviewScreen() {
  const {
    orders,
    navigate,
    goBack,
    t,
    formatNumber,
    localizeText,
    stageShort,
    customsLabel,
  } = useApp();
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [stageFilter, setStageFilter] = useState<string>('all');

  const dayChips = useMemo(() => {
    const uniqueDates = Array.from(new Set(orders.map((o) => o.updatedAt).filter(Boolean))).slice(0, 8);
    const items = uniqueDates.map((d) => {
      const parts = d.split('/');
      const monthKey = toEnglishDigits(parts[1] ?? '');
      const monthName = t.months[monthKey] ?? t.ordersOverview.dateLabelFallback;
      const dayLabel = formatNumber(parts[2] ?? d);
      return { key: d, top: monthName, bottom: dayLabel };
    });
    return [{ key: 'all', top: t.common.all, bottom: formatNumber(orders.length) }, ...items];
  }, [orders, t.months, t.ordersOverview.dateLabelFallback, t.common.all, formatNumber]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (selectedDate !== 'all' && order.updatedAt !== selectedDate) {
        return false;
      }
      if (stageFilter === 'active' && order.currentStage >= 6) return false;
      if (stageFilter === 'customs' && order.currentStage !== 4) return false;
      if (stageFilter === 'delivered' && order.currentStage !== 6) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          order.id.toLowerCase().includes(q) ||
          order.vin.toLowerCase().includes(q) ||
          order.vehicleModel.toLowerCase().includes(q) ||
          localizeText(order.vehicleModel).toLowerCase().includes(q) ||
          order.vehicleColor.toLowerCase().includes(q) ||
          localizeText(order.vehicleColor).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, selectedDate, stageFilter, searchQuery, localizeText]);

  const resetAllFilters = () => {
    setSelectedDate('all');
    setStageFilter('all');
    setSearchQuery('');
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.ordersOverview.title}
        kicker={t.ordersOverview.kicker}
        onBack={goBack}
        backLabel={t.common.backToDashboard}
        actions={
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-label={t.ordersOverview.filterOrdersAria}
            className={`inline-flex items-center justify-center w-10 h-10 lg:w-auto lg:px-gutter-lg lg:gap-gutter-xs rounded-full border transition-colors duration-state-change whitespace-nowrap ${
              showFilters
                ? 'bg-cta text-on-cta border-cta'
                : 'bg-surface-card border-line text-ink hover:border-accent'
            }`}
          >
            <MaterialIcon name="tune" className="text-title-md" />
            <span className="hidden lg:inline font-label text-label-sm">
              {t.ordersOverview.statusFilter}
            </span>
          </button>
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {/* Controls Toolbar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-end">
          {/* Scrollable Date Pill Strip */}
          <section className="lg:col-span-6 flex flex-col gap-gutter-sm min-w-0">
            <span className="font-label text-label-sm text-ink-muted">
              {t.ordersOverview.dateFilterLabel}
            </span>
            <div className="flex items-center gap-gutter-sm overflow-x-auto pb-gutter-xs">
              {dayChips.map((chip) => {
                const active = selectedDate === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setSelectedDate(chip.key)}
                    className={`min-w-[68px] shrink-0 rounded-lg py-gutter-sm px-gutter-md flex flex-col items-center gap-0.5 transition-colors ${
                      active
                        ? 'bg-cta text-on-cta'
                        : 'bg-surface-card border border-line card-elevated text-ink hover:border-accent'
                    }`}
                  >
                    <span
                      className={`font-label text-label-sm whitespace-nowrap ${
                        active ? 'text-on-cta-muted' : 'text-ink-muted'
                      }`}
                    >
                      {chip.top}
                    </span>
                    <span className="font-title text-title-md tabular-nums whitespace-nowrap">
                      {chip.bottom}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Search Input */}
          <section className="lg:col-span-6">
            <label className="w-full flex flex-col gap-gutter-xs">
              <span className="hidden lg:block font-label text-label-sm text-ink-muted">
                {t.ordersOverview.quickSearch}
              </span>
              <div className="relative flex items-center">
                <MaterialIcon
                  name="search"
                  className="absolute start-3.5 text-ink-muted text-title-md"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.ordersOverview.searchPlaceholder}
                  className="w-full rounded-full bg-surface-card border border-line card-elevated px-10 py-gutter-md font-body text-body-md text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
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
            </label>
          </section>
        </div>

        {/* Stage Filter Drawer */}
        <section
          className={`${
            showFilters ? 'flex' : 'hidden lg:flex'
          } items-center gap-gutter-xs overflow-x-auto pb-gutter-xs`}
        >
          {[
            { key: 'all', label: t.ordersOverview.filterAll },
            { key: 'active', label: t.ordersOverview.filterActive },
            { key: 'customs', label: t.ordersOverview.filterCustoms },
            { key: 'delivered', label: t.ordersOverview.filterDelivered },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setStageFilter(item.key)}
              className={`rounded-full px-gutter-md py-gutter-xs font-label text-label-sm shrink-0 whitespace-nowrap transition-colors ${
                stageFilter === item.key
                  ? 'bg-cta text-on-cta'
                  : 'bg-surface-card border border-line text-ink-muted hover:border-accent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </section>

        {/* Count Header */}
        <div className="flex items-center justify-between">
          <span className="font-title text-title-md text-ink tabular-nums">
            {t.ordersOverview.ordersCount(formatNumber(filteredOrders.length))}
          </span>
          <span className="font-label text-label-sm text-ink-muted">
            {t.ordersOverview.linkedToAccount}
          </span>
        </div>

        {/* Orders Grid */}
        <section>
          {filteredOrders.length === 0 ? (
            <EmptyState
              icon="search_off"
              title={t.ordersOverview.emptyTitle}
              description={t.ordersOverview.emptyDesc}
              actionLabel={t.ordersOverview.emptyAction}
              onAction={resetAllFilters}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
              {filteredOrders.map((order) => {
                const isDelivered = order.currentStage === 6;
                const isCustoms = order.currentStage === 4;
                const stageIcon = isDelivered
                  ? 'verified'
                  : order.currentStage === 5
                    ? 'local_shipping'
                    : isCustoms
                      ? 'gavel'
                      : 'directions_car';

                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => navigate('order-tracking', { orderId: order.id })}
                    className="text-start rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors duration-state-change hover:border-accent"
                  >
                    <div className="flex items-center justify-between gap-gutter-sm w-full">
                      <div className="flex items-center gap-gutter-md min-w-0">
                        <SafeImage
                          src={order.imageUrl}
                          alt={localizeText(order.vehicleModel)}
                          className="w-24 h-16 rounded-md object-cover shrink-0 border border-line"
                        />
                        <div className="flex flex-col min-w-0">
                          <h2 className="font-title text-title-md text-ink truncate">
                            {localizeText(order.vehicleModel)}
                          </h2>
                          <div className="flex items-center gap-1.5 font-label text-label-sm text-ink-muted tabular-nums truncate">
                            <span className="bidi-ltr">{order.id}</span>
                            {order.vehicleColor && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{localizeText(order.vehicleColor)}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 font-label text-label-sm shrink-0 whitespace-nowrap ${
                          isDelivered
                            ? 'text-success'
                            : isCustoms
                              ? 'text-warning'
                              : 'text-brand'
                        }`}
                      >
                        <MaterialIcon name={stageIcon} className="text-body-md" />
                        <span>
                          {isCustoms
                            ? customsLabel(order.customsStatus)
                            : stageShort(order.currentStage)}
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-gutter-md pt-gutter-xs border-t border-line w-full">
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-ink">
                          {localizeText(order.origin)}
                        </span>
                        <span className="font-label text-label-sm text-ink-muted tabular-nums">
                          {formatNumber(order.createdAt)}
                        </span>
                      </div>
                      <div className="flex-1 flex flex-col items-center gap-gutter-xs">
                        <MaterialIcon
                          name={stageIcon}
                          className={`text-title-md ${isDelivered ? 'text-success' : 'text-brand'}`}
                        />
                        <div className="w-full h-px border-t border-dashed border-line" />
                        <span className="font-label text-label-sm text-ink-muted tabular-nums">
                          {t.ordersOverview.stageOfSix(formatNumber(order.currentStage))}
                        </span>
                      </div>
                      <div className="flex flex-col items-end">
                        <span className="font-title text-title-md text-ink">
                          {localizeText(order.destination)}
                        </span>
                        <span className="font-label text-label-sm text-ink-muted tabular-nums">
                          {formatNumber(order.updatedAt)}
                        </span>
                      </div>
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

