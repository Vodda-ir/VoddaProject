import React, { useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';

export function AdminShipmentsScreen() {
  const {
    orders,
    shipments,
    createShipment,
    cycleShipmentStatus,
    deleteShipment,
    isMutating,
    staffRole,
    navigate,
    t,
    formatNumber,
    localizeText,
    customsLabel,
  } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState<'all' | 'customs' | 'in_transit' | 'delivered'>('all');

  const [trackingCode, setTrackingCode] = useState('MSCU1239800');
  const [type, setType] = useState<'sea' | 'domestic'>('sea');
  const [route, setRoute] = useState(t.adminShipments.defaultSeaRoute);
  const [orderId, setOrderId] = useState(() => orders[0]?.id ?? 'ORD-1403-0042');
  const [status, setStatus] = useState<'customs' | 'in_transit' | 'delivered'>('customs');
  const [formError, setFormError] = useState('');

  const totalCount = shipments.length;
  const customsCount = shipments.filter((s) => s.status === 'customs').length;
  const seaActiveCount = shipments.filter((s) => s.type === 'sea' && s.status !== 'delivered').length;
  const domesticActiveCount = shipments.filter(
    (s) => s.type === 'domestic' && s.status !== 'delivered'
  ).length;
  const deliveredCount = shipments.filter((s) => s.status === 'delivered').length;

  const visibleShipments =
    filter === 'all' ? shipments : shipments.filter((s) => s.status === filter);

  const statusConfig: Record<string, { label: string; icon: string; cls: string }> = {
    customs: {
      label: t.adminShipments.inCustoms,
      icon: 'gavel',
      cls: 'bg-warning/12 border border-warning/30 text-warning hover:bg-warning/20',
    },
    in_transit: {
      label: t.adminShipments.filterInTransit,
      icon: 'local_shipping',
      cls: 'bg-surface-elevated border border-line text-brand hover:border-accent',
    },
    delivered: {
      label: t.adminShipments.delivered,
      icon: 'verified',
      cls: 'bg-success text-on-success border border-success',
    },
  };

  const corridorPresets = [
    { label: t.adminShipments.presetSeaBandar, type: 'sea' as const },
    { label: t.adminShipments.presetSeaBushehr, type: 'sea' as const },
    { label: t.adminShipments.presetDomBandar, type: 'domestic' as const },
    { label: t.adminShipments.presetDomBushehr, type: 'domestic' as const },
  ];

  const openModal = () => {
    setFormError('');
    setRoute(
      type === 'sea' ? t.adminShipments.defaultSeaRoute : t.adminShipments.defaultDomesticRoute
    );
    if (!orderId && orders[0]?.id) {
      setOrderId(orders[0].id);
    }
    setShowModal(true);
  };

  const closeModal = () => {
    setFormError('');
    setShowModal(false);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!trackingCode.trim() || !orderId.trim() || !route.trim()) {
      setFormError(t.adminShipments.errRequired);
      return;
    }
    await createShipment({
      trackingCode: trackingCode.trim(),
      type,
      route: route.trim(),
      orderId: orderId.trim(),
      status,
    });
    setShowModal(false);
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.adminShipments.title}
        kicker={t.adminShipments.kicker}
        actions={
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center gap-gutter-xs rounded-full bg-cta text-on-cta px-gutter-lg py-gutter-sm font-label text-label-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MaterialIcon name="add" className="text-title-md" />
            <span>{t.adminShipments.newShipmentBtn}</span>
          </button>
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {/* Live Maritime-to-Tehran Corridor Hub Overview */}
        <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-line">
            <div className="flex items-center gap-gutter-xs">
              <MaterialIcon name="hub" className="text-title-md text-brand shrink-0" />
              <h2 className="font-title text-title-md text-ink">
                {t.adminShipments.corridorSummaryTitle}
              </h2>
            </div>
            <span className="font-label text-label-sm text-brand tabular-nums">
              {t.adminShipments.totalShipments}: {formatNumber(totalCount)}
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm lg:gap-gutter-md">
            <div className="rounded-md bg-surface-subtle border border-line p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-label text-label-sm text-ink-muted truncate">
                  {t.adminShipments.hubSeaLeg}
                </span>
                <span className="font-headline text-headline-md text-brand tabular-nums">
                  {formatNumber(seaActiveCount)}
                </span>
              </div>
              <span className="w-10 h-10 rounded-lg bg-surface-card border border-line inline-flex items-center justify-center text-brand shrink-0">
                <MaterialIcon name="directions_boat" className="text-title-md" />
              </span>
            </div>

            <div className="rounded-md bg-surface-subtle border border-line p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-label text-label-sm text-ink-muted truncate">
                  {t.adminShipments.hubCustomsGate}
                </span>
                <span className="font-headline text-headline-md text-warning tabular-nums">
                  {formatNumber(customsCount)}
                </span>
              </div>
              <span className="w-10 h-10 rounded-lg bg-warning/10 border border-warning/30 inline-flex items-center justify-center text-warning shrink-0">
                <MaterialIcon name="gavel" className="text-title-md" />
              </span>
            </div>

            <div className="rounded-md bg-surface-subtle border border-line p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-label text-label-sm text-ink-muted truncate">
                  {t.adminShipments.hubDomesticFleet}
                </span>
                <span className="font-headline text-headline-md text-ink tabular-nums">
                  {formatNumber(domesticActiveCount)}
                </span>
              </div>
              <span className="w-10 h-10 rounded-lg bg-surface-card border border-line inline-flex items-center justify-center text-ink shrink-0">
                <MaterialIcon name="local_shipping" className="text-title-md" />
              </span>
            </div>

            <div className="rounded-md bg-surface-subtle border border-line p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-label text-label-sm text-ink-muted truncate">
                  {t.adminShipments.hubCompleted}
                </span>
                <span className="font-headline text-headline-md text-success tabular-nums">
                  {formatNumber(deliveredCount)}
                </span>
              </div>
              <span className="w-10 h-10 rounded-lg bg-success/10 border border-success/30 inline-flex items-center justify-center text-success shrink-0">
                <MaterialIcon name="verified" className="text-title-md" />
              </span>
            </div>
          </div>
        </section>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-gutter-xs overflow-x-auto pb-gutter-xs">
          {[
            { key: 'all' as const, label: t.adminShipments.filterAll, count: totalCount },
            { key: 'customs' as const, label: t.adminShipments.filterCustoms, count: customsCount },
            {
              key: 'in_transit' as const,
              label: t.adminShipments.filterInTransit,
              count: shipments.filter((s) => s.status === 'in_transit').length,
            },
            {
              key: 'delivered' as const,
              label: t.adminShipments.filterDelivered,
              count: deliveredCount,
            },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-gutter-md py-gutter-xs font-label text-label-sm shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                filter === f.key
                  ? 'bg-cta text-on-cta'
                  : 'bg-surface-card border border-line text-ink-muted hover:border-accent'
              }`}
            >
              <span>{f.label}</span>
              <span className="tabular-nums opacity-80">({formatNumber(f.count)})</span>
            </button>
          ))}
        </div>

        {visibleShipments.length === 0 ? (
          <EmptyState
            icon="local_shipping"
            title={
              filter === 'all'
                ? t.adminShipments.emptyAllTitle
                : t.adminShipments.emptyFilteredTitle
            }
            description={
              filter === 'all'
                ? t.adminShipments.emptyAllDesc
                : t.adminShipments.emptyFilteredDesc
            }
            actionLabel={
              filter === 'all'
                ? t.adminShipments.emptyAllAction
                : t.adminShipments.emptyFilteredAction
            }
            onAction={() => (filter === 'all' ? openModal() : setFilter('all'))}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
            {visibleShipments.map((shp) => {
              const badge = statusConfig[shp.status] ?? statusConfig.customs;
              const linkedOrder = orders.find((o) => o.id === shp.orderId);

              return (
                <article
                  key={shp.id}
                  className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-accent transition-colors"
                >
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className="w-10 h-10 rounded-lg bg-surface-subtle border border-line inline-flex items-center justify-center text-brand shrink-0">
                        <MaterialIcon
                          name={shp.type === 'sea' ? 'directions_boat' : 'local_shipping'}
                          className="text-title-md"
                        />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-sm text-ink-muted truncate">
                          {shp.type === 'sea'
                            ? t.adminShipments.typeSea
                            : t.adminShipments.typeDomestic}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate('admin-order-detail', { orderId: shp.orderId })}
                          className="bidi-ltr font-title text-title-md text-ink tabular-nums hover:text-brand transition-colors text-start truncate cursor-pointer"
                        >
                          {shp.trackingCode}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-gutter-xs shrink-0">
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => void cycleShipmentStatus(shp.id)}
                        title={t.adminShipments.cycleTooltip}
                        className={`inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-full font-label text-label-sm transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer ${badge.cls}`}
                      >
                        <MaterialIcon name={badge.icon} className="text-body-md" />
                        <span>{badge.label}</span>
                      </button>
                      {(staffRole === 'admin' || staffRole === 'transport_operator') && (
                        <button
                          type="button"
                          disabled={isMutating}
                          aria-label={t.adminShipments.deleteAria(shp.trackingCode)}
                          onClick={() => void deleteShipment(shp.id)}
                          className="w-9 h-9 rounded-full bg-danger/12 text-danger hover:bg-danger hover:text-on-danger inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <MaterialIcon name="delete" className="text-body-md" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Visual Route Strip */}
                  <div className="rounded-md bg-surface-subtle border border-line p-gutter-sm flex items-center gap-gutter-sm">
                    <MaterialIcon name="route" className="text-title-md text-brand shrink-0" />
                    <p className="font-body text-body-md text-ink leading-snug">
                      {localizeText(shp.route)}
                    </p>
                  </div>

                  {/* Linked Vehicle & Order Preview */}
                  {linkedOrder && (
                    <button
                      type="button"
                      onClick={() => navigate('admin-order-detail', { orderId: linkedOrder.id })}
                      className="flex items-center justify-between gap-gutter-sm text-start hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <SafeImage
                          src={linkedOrder.imageUrl}
                          alt={localizeText(linkedOrder.vehicleModel)}
                          className="w-12 h-9 rounded-sm object-cover border border-line shrink-0"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="font-label text-label-sm text-ink truncate">
                            {localizeText(linkedOrder.vehicleModel)}
                          </span>
                          <span className="font-label text-label-sm text-ink-muted truncate">
                            {localizeText(linkedOrder.customerName)}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`font-label text-label-sm shrink-0 whitespace-nowrap ${
                          linkedOrder.customsStatus === 'green'
                            ? 'text-success'
                            : linkedOrder.customsStatus === 'red'
                              ? 'text-danger'
                              : 'text-warning'
                        }`}
                      >
                        {customsLabel(linkedOrder.customsStatus)}
                      </span>
                    </button>
                  )}

                  {/* Footer Metadata */}
                  <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-line font-label text-label-sm text-ink-muted tabular-nums">
                    <button
                      type="button"
                      onClick={() => navigate('admin-order-detail', { orderId: shp.orderId })}
                      className="inline-flex items-center gap-gutter-xs hover:text-brand transition-colors min-w-0 truncate cursor-pointer"
                    >
                      <span>{t.adminShipments.linkedOrder}</span>
                      <span className="bidi-ltr text-ink">{shp.orderId}</span>
                    </button>
                    <span className="shrink-0">{formatNumber(shp.date)}</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <Modal
        open={showModal}
        onClose={closeModal}
        title={t.adminShipments.modalTitle}
        subtitle={t.adminShipments.modalSubtitle}
        icon="local_shipping"
      >
        <form onSubmit={handleAdd} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminShipments.trackingCodeLabel} <span className="text-danger">*</span>
            </span>
            <input
              type="text"
              dir="ltr"
              value={trackingCode}
              onChange={(e) => {
                setTrackingCode(e.target.value);
                setFormError('');
              }}
              placeholder="MSCU1239800"
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left tabular-nums focus:border-accent focus:outline-none"
            />
          </label>

          {/* Corridor Quick Presets */}
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminShipments.presetRoutesLabel}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
              {corridorPresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setType(preset.type);
                    setRoute(preset.label);
                    setFormError('');
                  }}
                  className={`rounded-md border px-gutter-sm py-gutter-xs text-start font-label text-label-sm transition-colors cursor-pointer ${
                    route === preset.label
                      ? 'border-accent bg-surface-elevated text-ink'
                      : 'border-line bg-surface-subtle text-ink-muted hover:border-accent/60'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminShipments.typeLabel}
            </span>
            <select
              value={type}
              onChange={(e) => {
                const nextType = e.target.value as 'sea' | 'domestic';
                setType(nextType);
                setRoute(
                  nextType === 'sea'
                    ? t.adminShipments.defaultSeaRoute
                    : t.adminShipments.defaultDomesticRoute
                );
              }}
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none"
            >
              <option value="sea">{t.adminShipments.typeSea}</option>
              <option value="domestic">{t.adminShipments.typeDomestic}</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminShipments.routeLabel} <span className="text-danger">*</span>
            </span>
            <input
              type="text"
              value={route}
              onChange={(e) => {
                setRoute(e.target.value);
                setFormError('');
              }}
              placeholder={t.adminShipments.routePlaceholder}
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-ink-muted">
                {t.adminShipments.linkedOrderLabel} <span className="text-danger">*</span>
              </span>
              {orders.length > 0 ? (
                <select
                  value={orderId}
                  onChange={(e) => {
                    setOrderId(e.target.value);
                    setFormError('');
                  }}
                  className="w-full rounded-md bg-surface-subtle border border-line px-gutter-md py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none"
                >
                  {orders.map((ord) => (
                    <option key={ord.id} value={ord.id}>
                      {ord.id} · {localizeText(ord.vehicleModel)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  dir="ltr"
                  value={orderId}
                  onChange={(e) => {
                    setOrderId(e.target.value);
                    setFormError('');
                  }}
                  placeholder="ORD-1403-0042"
                  className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left tabular-nums focus:border-accent focus:outline-none"
                />
              )}
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-ink-muted">
                {t.adminShipments.initialStatusLabel}
              </span>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'customs' | 'in_transit' | 'delivered')
                }
                className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none"
              >
                <option value="customs">{t.adminShipments.filterCustoms}</option>
                <option value="in_transit">{t.adminShipments.filterInTransit}</option>
                <option value="delivered">{t.adminShipments.filterDelivered}</option>
              </select>
            </label>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-md bg-danger/10 border border-danger/30 px-gutter-md py-gutter-xs font-label text-label-sm text-danger"
            >
              {formError}
            </div>
          )}

          <div className="flex items-center gap-gutter-sm pt-gutter-xs">
            <button
              type="submit"
              disabled={isMutating}
              className="flex-1 rounded-full bg-cta text-on-cta py-gutter-sm px-gutter-lg font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {isMutating ? t.common.submitting : t.adminShipments.submitBtn}
            </button>
            <button
              type="button"
              onClick={closeModal}
              className="rounded-full bg-surface-elevated border border-line text-ink py-gutter-sm px-gutter-lg font-label text-label-sm hover:border-accent transition-colors"
            >
              {t.common.cancel}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
