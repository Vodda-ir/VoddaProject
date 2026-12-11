import React, { useState } from 'react';
import { CorridorRouteMap } from '../components/CorridorRouteMap';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { UserAvatar } from '../components/UserAvatar';
import { VehicleSpecsCard } from '../components/VehicleSpecsCard';
import { useApp } from '../context/AppContext';

export function OrderTrackingScreen() {
  const {
    orders,
    selectedOrderId,
    chassisScope,
    navigate,
    goBack,
    downloadOrderDocument,
    t,
    formatNumber,
    localizeText,
    stageTitle,
    customsLabel,
  } = useApp();
  const [showOrderSelector, setShowOrderSelector] = useState(false);

  const order = orders.find((o) => o.id === selectedOrderId) ?? orders[0];

  if (!order) {
    return (
      <div className="min-h-screen w-full bg-canvas flex flex-col pb-24 lg:pb-10">
        <PageHeader title={t.tracking.title} onBack={goBack} />
        <main className="px-page-margin lg:px-0 flex-1 flex items-center justify-center">
          <div className="w-full max-w-lg">
            <EmptyState
              icon="timeline"
              title={t.tracking.emptyTitle}
              description={t.tracking.emptyDesc}
              actionLabel={t.common.backToDashboard}
              onAction={() => navigate('dashboard')}
            />
          </div>
        </main>
      </div>
    );
  }

  const allStages = [1, 2, 3, 4, 5, 6];

  const handleDownloadDoc = (docId: string, docTitle: string) => {
    void downloadOrderDocument(order.id, docId, docTitle);
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.tracking.title}
        kicker={t.tracking.kicker}
        onBack={goBack}
        backLabel={t.common.backToDashboard}
        actions={
          orders.length > 1 ? (
            <button
              type="button"
              onClick={() => setShowOrderSelector((v) => !v)}
              aria-label={t.tracking.changeOrderAria}
              className={`inline-flex items-center justify-center w-10 h-10 lg:w-auto lg:px-gutter-lg lg:gap-gutter-xs rounded-full border transition-colors duration-state-change whitespace-nowrap ${
                showOrderSelector
                  ? 'bg-cta text-on-cta border-cta'
                  : 'bg-surface-card border-line text-ink hover:border-accent'
              }`}
            >
              <MaterialIcon name="tune" className="text-title-md" />
              <span className="hidden lg:inline font-label text-label-sm">
                {t.tracking.changeOrder}
              </span>
            </button>
          ) : undefined
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {/* Quick Order Switcher */}
        {showOrderSelector && (
          <section className="rounded-lg bg-surface-card border border-accent card-elevated p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-brand">
              {t.tracking.selectOrderPrompt}
            </span>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-xs">
              {orders.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    navigate('order-tracking', { orderId: o.id });
                    setShowOrderSelector(false);
                  }}
                  className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md font-label text-label-sm transition-colors ${
                    o.id === order.id
                      ? 'bg-cta text-on-cta'
                      : 'bg-surface-subtle text-ink hover:bg-surface-elevated'
                  }`}
                >
                  <span className="truncate">{localizeText(o.vehicleModel)}</span>
                  <span className="bidi-ltr tabular-nums shrink-0">{o.id}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Vehicle & Customer Hero Card */}
        <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <h2 className="font-title text-title-lg lg:text-headline-md text-ink">
              {localizeText(order.vehicleModel)}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 font-label text-label-sm text-ink-muted tabular-nums">
              <span>{t.tracking.colorLabel(localizeText(order.vehicleColor))}</span>
              <span aria-hidden="true">·</span>
              <span className="bidi-ltr">{order.id}</span>
              <span aria-hidden="true">·</span>
              {order.customerName ? (
                <span className="bidi-ltr">VIN: {order.vin}</span>
              ) : (
                <span className="text-brand font-semibold">
                  {t.tracking.chassisBadge(formatNumber(order.chassisCode ?? chassisScope?.chassisCode ?? ''))}
                </span>
              )}
            </div>
            {order.customerName ? (
              <div className="pt-gutter-xs flex items-center gap-gutter-sm text-success font-label text-label-sm">
                <UserAvatar src={order.customerAvatarUrl} name={order.customerName} size="sm" />
                <div className="flex items-center gap-1.5 min-w-0">
                  <MaterialIcon name="verified" className="text-title-md shrink-0" />
                  <span className="truncate">{t.tracking.verifiedBuyer(order.customerName)}</span>
                </div>
              </div>
            ) : (
              <div className="pt-gutter-xs flex items-center gap-gutter-sm text-success font-label text-label-sm">
                <MaterialIcon name="verified" className="text-title-md shrink-0" />
                <span>{t.tracking.verifiedChassis}</span>
              </div>
            )}
          </div>
          <SafeImage
            src={order.imageUrl}
            alt={`${localizeText(order.vehicleModel)} ${localizeText(order.vehicleColor)}`}
            className="w-full sm:w-56 md:w-64 h-44 sm:h-36 md:h-40 object-cover rounded-md shrink-0 border border-line"
          />
        </section>

        {/* Live Dubai → Iran Corridor Schematic */}
        <CorridorRouteMap
          currentStage={order.currentStage}
          customsStatus={order.customsStatus}
          billOfLading={order.billOfLading}
          customsCode={order.customsCode}
        />

        {/* Desktop 2-Column Content Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* 6-Stage Vertical Timeline Stepper + Quick Attributes */}
          <section className="lg:col-span-7 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
            <ol className="flex flex-col gap-gutter-md">
              {allStages.map((stageNum) => {
                const log = order.stageLogs.find((l) => l.stage === stageNum);
                const isCompleted =
                  stageNum < order.currentStage || (order.currentStage === 6 && stageNum === 6);
                const isCurrent = stageNum === order.currentStage && order.currentStage < 6;
                const isLast = stageNum === 6;

                if (isCurrent) {
                  return (
                    <li
                      key={stageNum}
                      className="flex items-start gap-gutter-md rounded-md bg-surface-subtle border border-accent p-gutter-md"
                    >
                      <span className="w-6 h-6 rounded-full bg-warning text-on-warning inline-flex items-center justify-center shrink-0 mt-0.5">
                        <MaterialIcon name="sync" className="text-label-sm" />
                      </span>
                      <div className="flex-1 flex flex-col gap-gutter-xs">
                        <div className="flex items-center justify-between gap-gutter-sm">
                          <span className="font-title text-label-lg text-brand">
                            {formatNumber(stageNum)}. {stageTitle(stageNum)} —{' '}
                            {t.tracking.currentStageSuffix}
                          </span>
                          <span className="font-label text-label-sm text-brand tabular-nums shrink-0">
                            {formatNumber(log?.date ?? order.updatedAt)}
                          </span>
                        </div>
                        <span className="font-label text-label-sm text-ink-muted">
                          {log?.note
                            ? localizeText(log.note)
                            : t.tracking.defaultCurrentNote(customsLabel(order.customsStatus))}
                        </span>
                      </div>
                    </li>
                  );
                }

                if (isCompleted) {
                  return (
                    <li key={stageNum} className="flex items-start gap-gutter-md">
                      <div className="flex flex-col items-center pt-1">
                        <span className="w-6 h-6 rounded-full bg-accent text-on-cta inline-flex items-center justify-center">
                          <MaterialIcon name="check" className="text-label-sm" />
                        </span>
                        {!isLast && (
                          <span className="w-px h-6 border-s border-dashed border-line mt-1" />
                        )}
                      </div>
                      <div className="flex-1 flex items-center justify-between gap-gutter-sm">
                        <div className="flex flex-col">
                          <span className="font-title text-label-lg text-ink">
                            {formatNumber(stageNum)}. {stageTitle(stageNum)}
                          </span>
                          <span className="font-label text-label-sm text-ink-muted">
                            {log?.actor ? localizeText(log.actor) : t.tracking.confirmedInSystem}
                          </span>
                        </div>
                        <span className="font-label text-label-sm text-ink-muted tabular-nums shrink-0">
                          {formatNumber(log?.date ?? order.updatedAt)}
                        </span>
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={stageNum} className="flex items-start gap-gutter-md">
                    <div className="flex flex-col items-center pt-1">
                      <span className="w-6 h-6 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center font-label text-label-sm text-ink-muted tabular-nums">
                        {formatNumber(stageNum)}
                      </span>
                      {!isLast && (
                        <span className="w-px h-5 border-s border-dashed border-line mt-1" />
                      )}
                    </div>
                    <div className="flex-1 flex items-center justify-between gap-gutter-sm pt-0.5">
                      <span className="font-label text-label-lg text-ink-muted">
                        {formatNumber(stageNum)}. {stageTitle(stageNum)}
                      </span>
                      <span className="font-label text-label-sm text-ink-muted">
                        {t.tracking.waiting}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* 4 Key Attributes Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm pt-gutter-md border-t border-line text-center">
              <div className="flex flex-col items-center gap-gutter-xs">
                <span className="w-10 h-10 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center text-ink">
                  <MaterialIcon name="receipt_long" className="text-title-md" />
                </span>
                <span className="bidi-ltr font-label text-label-sm text-ink-muted tabular-nums truncate max-w-full">
                  {order.billOfLading}
                </span>
              </div>
              <div className="flex flex-col items-center gap-gutter-xs">
                <span className="w-10 h-10 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center text-ink">
                  <MaterialIcon name="qr_code_2" className="text-title-md" />
                </span>
                <span className="bidi-ltr font-label text-label-sm text-ink-muted tabular-nums truncate max-w-full">
                  {order.customsCode}
                </span>
              </div>
              <div className="flex flex-col items-center gap-gutter-xs">
                <span
                  className={`w-10 h-10 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center ${
                    order.customsStatus === 'green'
                      ? 'text-success'
                      : order.customsStatus === 'red'
                        ? 'text-danger'
                        : 'text-warning'
                  }`}
                >
                  <MaterialIcon name="shield" className="text-title-md" />
                </span>
                <span className="font-label text-label-sm text-brand">
                  {customsLabel(order.customsStatus)}
                </span>
              </div>
              <div className="flex flex-col items-center gap-gutter-xs">
                <span className="w-10 h-10 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center text-ink">
                  <MaterialIcon name="event" className="text-title-md" />
                </span>
                <span className="font-label text-label-sm text-ink-muted tabular-nums">
                  {formatNumber(order.updatedAt)}
                </span>
              </div>
            </div>
          </section>

          {/* Documents & Support Column */}
          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            {/* Documents Summary Card */}
            <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between pb-gutter-sm border-b border-line">
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-ink">
                    {t.tracking.documentsTitle}
                  </span>
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.tracking.documentsSubtitle}
                  </span>
                </div>
                <span className="font-label text-label-sm text-brand tabular-nums">
                  {t.tracking.filesCount(formatNumber(order.documents.length))}
                </span>
              </div>
              {order.documents.length === 0 ? (
                <p className="font-body text-body-md text-ink-muted">{t.tracking.noDocuments}</p>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {order.documents.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <MaterialIcon
                          name={doc.type === 'PDF' ? 'picture_as_pdf' : 'image'}
                          className="text-title-md text-brand shrink-0"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="font-body text-body-md text-ink truncate">
                            {localizeText(doc.title)}
                          </span>
                          <span className="font-label text-label-sm text-ink-muted tabular-nums">
                            {localizeText(doc.fileSize)} · {formatNumber(doc.uploadedAt)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadDoc(doc.id, doc.title)}
                        className="font-label text-label-sm text-brand hover:underline shrink-0 whitespace-nowrap"
                      >
                        {t.tracking.downloadType(doc.type)}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Payments Summary Card */}
            <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between pb-gutter-sm border-b border-line">
                <span className="font-title text-title-md text-ink">
                  {t.tracking.financialTitle}
                </span>
                <span className="font-label text-label-sm text-brand tabular-nums">
                  {localizeText(order.invoiceAmount)}
                </span>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                {order.payments.map((pay) => (
                  <div key={pay.id} className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex flex-col min-w-0">
                      <span className="font-body text-body-md text-ink truncate">
                        {localizeText(pay.title)}
                      </span>
                      <span className="font-label text-label-sm text-ink-muted tabular-nums">
                        {localizeText(pay.amount)} · {formatNumber(pay.date)}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-label text-label-sm shrink-0 whitespace-nowrap ${
                        pay.status === 'paid' ? 'text-success' : 'text-warning'
                      }`}
                    >
                      <MaterialIcon
                        name={pay.status === 'paid' ? 'check_circle' : 'schedule'}
                        className="text-body-md"
                      />
                      <span>{pay.status === 'paid' ? t.common.paid : t.common.pending}</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <button
              type="button"
              onClick={() =>
                navigate('support', {
                  prefillSupport: t.tracking.supportPrefill(order.id),
                })
              }
              className="w-full inline-flex items-center justify-center rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg transition-opacity duration-state-change hover:opacity-90"
            >
              <span>{t.tracking.requestSupportBtn}</span>
            </button>
          </div>
        </div>

        {/* Technical Specifications Card */}
        {order.vehicleSpecs && <VehicleSpecsCard specs={order.vehicleSpecs} />}
      </main>
    </div>
  );
}

