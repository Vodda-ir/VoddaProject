import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { getCurrentPersianDate } from '../utils/persian';

export function AdminReportsScreen() {
  const {
    orders,
    adminStats,
    reportSummary,
    loadReportSummary,
    goBack,
    navigate,
    exportReportCsv,
    t,
    formatNumber,
    localizeText,
    stageShort,
    customsLabel,
    isRtl,
  } = useApp();

  const [fromDate, setFromDate] = useState('1403/07/01');
  const [toDate, setToDate] = useState(() => getCurrentPersianDate());
  const [filtering, setFiltering] = useState(false);

  const pctSymbol = isRtl ? '٪' : '%';

  useEffect(() => {
    void loadReportSummary(fromDate, toDate);
  }, [loadReportSummary, orders.length]);

  const applyRange = async (start: string, end: string) => {
    setFromDate(start);
    setToDate(end);
    setFiltering(true);
    try {
      await loadReportSummary(start, end);
    } finally {
      setFiltering(false);
    }
  };

  const handleApplyFilter = async () => {
    await applyRange(fromDate, toDate);
  };

  const handleResetRange = async () => {
    await applyRange('1403/07/01', getCurrentPersianDate());
  };

  const handleExportCsv = () => {
    void exportReportCsv(fromDate, toDate);
  };

  const totalCount = reportSummary?.totalOrders ?? orders.length;
  const customsDelayCount = reportSummary?.customsDelayCount ?? 0;
  const avgCustomsDays = reportSummary?.avgCustomsDays ?? 0;
  const onTimeRatePct = reportSummary?.onTimeRatePct ?? 100;
  const dubaiPct = reportSummary?.dubaiStageCompletionPct ?? 0;
  const customsPct = reportSummary?.customsClearancePct ?? 0;
  const domesticPct = reportSummary?.domesticTransitPct ?? 0;

  const { green, yellow, red, greenPct, yellowPct, redPct } = adminStats.customsCounts;

  const presets = [
    { id: '7d', label: t.adminReports.preset7d, from: '1403/08/15' },
    { id: '30d', label: t.adminReports.preset30d, from: '1403/08/01' },
    { id: 'q', label: t.adminReports.presetQuarter, from: '1403/07/01' },
    { id: 'all', label: t.adminReports.presetAll, from: '1403/01/01' },
  ];

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.adminReports.title}
        kicker={t.adminReports.kicker}
        onBack={goBack}
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-gutter-xs rounded-full bg-cta text-on-cta px-gutter-lg py-gutter-sm font-label text-label-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MaterialIcon name="download" className="text-body-md" />
            <span>{t.adminReports.exportCsv}</span>
          </button>
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {/* Top 4 Executive Metrics */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm lg:gap-gutter-md">
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminReports.periodOrders}
            </span>
            <span className="font-headline text-title-lg lg:text-headline-md text-ink tabular-nums">
              {t.adminReports.vehiclesUnit(formatNumber(totalCount))}
            </span>
          </div>
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminReports.needsCustomsDocs}
            </span>
            <span className="font-headline text-title-lg lg:text-headline-md text-warning tabular-nums">
              {t.adminReports.casesUnit(formatNumber(customsDelayCount))}
            </span>
          </div>
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminReports.avgCustomsTime}
            </span>
            <span className="font-headline text-title-lg lg:text-headline-md text-brand tabular-nums">
              {t.adminReports.daysUnit(formatNumber(avgCustomsDays))}
            </span>
          </div>
          <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.adminReports.customsHealthLabel}
            </span>
            <span className="font-headline text-title-lg lg:text-headline-md text-success tabular-nums">
              {formatNumber(onTimeRatePct)}
              {pctSymbol}
            </span>
          </div>
        </section>

        {/* Date Filter Studio + Corridor Stage Velocity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          <section className="lg:col-span-5 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between pb-gutter-sm border-b border-line">
                <h2 className="font-title text-title-md text-ink">
                  {t.adminReports.dateRangeTitle}
                </h2>
                <MaterialIcon name="date_range" className="text-title-md text-brand" />
              </div>

              {/* Quick Date Range Presets */}
              <div className="flex flex-wrap items-center gap-gutter-xs">
                {presets.map((p) => {
                  const active = fromDate === p.from;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={filtering}
                      onClick={() => void applyRange(p.from, getCurrentPersianDate())}
                      className={`rounded-full px-gutter-md py-1 font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-cta text-on-cta'
                          : 'bg-surface-subtle border border-line text-ink-muted hover:border-accent hover:text-ink'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="rounded-md bg-surface-subtle border border-line p-gutter-md flex flex-col gap-gutter-xs focus-within:border-accent transition-colors">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminReports.fromDate}
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="bidi-ltr w-full bg-transparent border-0 p-0 font-title text-label-lg text-ink text-left tabular-nums focus:ring-0 focus:outline-none"
                  />
                </label>
                <label className="rounded-md bg-surface-subtle border border-line p-gutter-md flex flex-col gap-gutter-xs focus-within:border-accent transition-colors">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminReports.toDate}
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="bidi-ltr w-full bg-transparent border-0 p-0 font-title text-label-lg text-ink text-left tabular-nums focus:ring-0 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                disabled={filtering}
                onClick={() => void handleApplyFilter()}
                className="w-full rounded-full bg-surface-elevated border border-line text-ink py-gutter-md px-gutter-lg font-label text-label-sm hover:border-accent transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {filtering ? t.common.calculating : t.adminReports.applyFilter}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="w-full inline-flex items-center justify-center gap-gutter-xs rounded-full bg-cta text-on-cta py-gutter-md px-gutter-lg font-label text-label-sm hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <MaterialIcon name="download" className="text-body-md" />
                <span>{t.adminReports.exportCsv}</span>
              </button>
            </div>
          </section>

          <section className="lg:col-span-7 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-line">
              <h2 className="font-title text-title-md text-ink">
                {t.adminReports.stageProgressTitle}
              </h2>
              <span className="font-label text-label-sm text-success tabular-nums">
                {t.adminReports.noRedRate(formatNumber(onTimeRatePct))}
              </span>
            </div>

            {totalCount === 0 ? (
              <EmptyState
                icon="bar_chart"
                title={t.adminReports.emptyTitle}
                description={t.adminReports.emptyDesc}
                actionLabel={t.adminReports.emptyAction}
                onAction={() => void handleResetRange()}
              />
            ) : (
              <div className="flex flex-col gap-gutter-lg">
                {/* 3 Corridor Velocity Progress Bars */}
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between font-label text-label-sm">
                      <span className="text-ink">{t.adminReports.dubaiCompletion}</span>
                      <span className="text-success tabular-nums font-semibold">
                        {formatNumber(dubaiPct)}
                        {pctSymbol}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full bg-success transition-all"
                        style={{ width: `${dubaiPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between font-label text-label-sm">
                      <span className="text-ink">{t.adminReports.customsClearance}</span>
                      <span className="text-warning tabular-nums font-semibold">
                        {formatNumber(customsPct)}
                        {pctSymbol}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full bg-warning transition-all"
                        style={{ width: `${customsPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between font-label text-label-sm">
                      <span className="text-ink">{t.adminReports.domesticTransit}</span>
                      <span className="text-brand tabular-nums font-semibold">
                        {formatNumber(domesticPct)}
                        {pctSymbol}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${domesticPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Customs EPL Stacked Channel Proportion Strip */}
                <div className="pt-gutter-md border-t border-line flex flex-col gap-gutter-sm">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminReports.channelPerformanceTitle}
                  </span>
                  <div className="w-full h-3 rounded-full bg-surface-elevated overflow-hidden flex">
                    {greenPct > 0 && (
                      <div
                        className="h-full bg-success"
                        style={{ width: `${greenPct}%` }}
                        title={t.adminDashboard.greenPct(formatNumber(greenPct))}
                      />
                    )}
                    {yellowPct > 0 && (
                      <div
                        className="h-full bg-warning"
                        style={{ width: `${yellowPct}%` }}
                        title={t.adminDashboard.yellowPct(formatNumber(yellowPct))}
                      />
                    )}
                    {redPct > 0 && (
                      <div
                        className="h-full bg-danger"
                        style={{ width: `${redPct}%` }}
                        title={t.adminDashboard.redPct(formatNumber(redPct))}
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm font-label text-label-sm tabular-nums">
                    <span className="text-success">
                      {t.adminDashboard.greenPct(formatNumber(greenPct))} ·{' '}
                      {t.adminDashboard.clearedCount(formatNumber(green))}
                    </span>
                    <span className="text-warning">
                      {t.adminDashboard.yellowPct(formatNumber(yellowPct))} ·{' '}
                      {t.adminDashboard.evaluatingCount(formatNumber(yellow))}
                    </span>
                    <span className="text-danger">
                      {t.adminDashboard.redPct(formatNumber(redPct))} ·{' '}
                      {t.adminDashboard.needsDocCount(formatNumber(red))}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* High-Density Financial & Customs Ledger Table */}
        <section className="rounded-lg bg-surface-card border border-line card-elevated overflow-hidden">
          <div className="p-gutter-lg border-b border-line flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-md text-ink">
              {t.adminReports.ledgerTitle}
            </h2>
            <span className="font-label text-label-sm text-brand tabular-nums">
              {t.adminReports.vehiclesUnit(formatNumber(orders.length))}
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="p-gutter-xl">
              <EmptyState
                icon="receipt_long"
                title={t.adminReports.emptyTitle}
                description={t.adminReports.emptyDesc}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-line bg-surface-subtle text-ink-muted font-label text-label-sm">
                    <th className="py-gutter-sm px-gutter-lg font-medium">{t.adminOrders.colOrderId}</th>
                    <th className="py-gutter-sm px-gutter-lg font-medium">{t.adminOrders.colCustomer}</th>
                    <th className="py-gutter-sm px-gutter-lg font-medium">{t.adminOrders.colVehicleVin}</th>
                    <th className="py-gutter-sm px-gutter-lg font-medium">{t.adminReports.colInvoice}</th>
                    <th className="py-gutter-sm px-gutter-lg font-medium">{t.adminReports.colPaymentStatus}</th>
                    <th className="py-gutter-sm px-gutter-lg font-medium">{t.adminOrders.colCustoms}</th>
                    <th className="py-gutter-sm px-gutter-lg font-medium">{t.adminOrders.colCurrentStage}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {orders.map((ord) => {
                    const paidCount = ord.payments.filter((p) => p.status === 'paid').length;
                    const totalPayCount = ord.payments.length;
                    const allPaid = totalPayCount > 0 && paidCount === totalPayCount;
                    const customsCls =
                      ord.customsStatus === 'green'
                        ? 'text-success'
                        : ord.customsStatus === 'red'
                          ? 'text-danger'
                          : 'text-warning';

                    return (
                      <tr
                        key={ord.id}
                        onClick={() => navigate('admin-order-detail', { orderId: ord.id })}
                        className="cursor-pointer hover:bg-surface-subtle transition-colors"
                      >
                        <td className="py-gutter-sm px-gutter-lg font-title text-label-lg text-ink tabular-nums whitespace-nowrap">
                          <span className="bidi-ltr">{ord.id}</span>
                        </td>
                        <td className="py-gutter-sm px-gutter-lg font-body text-body-md text-ink whitespace-nowrap">
                          {localizeText(ord.customerName)}
                        </td>
                        <td className="py-gutter-sm px-gutter-lg font-body text-body-md text-ink-muted truncate max-w-xs">
                          {localizeText(ord.vehicleModel)}
                        </td>
                        <td className="py-gutter-sm px-gutter-lg font-label text-label-sm text-brand tabular-nums whitespace-nowrap">
                          {localizeText(ord.invoiceAmount)}
                        </td>
                        <td
                          className={`py-gutter-sm px-gutter-lg font-label text-label-sm tabular-nums whitespace-nowrap ${
                            allPaid ? 'text-success' : 'text-warning'
                          }`}
                        >
                          {t.adminReports.paidSummary(
                            formatNumber(paidCount),
                            formatNumber(totalPayCount)
                          )}
                        </td>
                        <td
                          className={`py-gutter-sm px-gutter-lg font-label text-label-sm whitespace-nowrap ${customsCls}`}
                        >
                          {customsLabel(ord.customsStatus)}
                        </td>
                        <td className="py-gutter-sm px-gutter-lg font-label text-label-sm text-ink tabular-nums whitespace-nowrap">
                          {formatNumber(ord.currentStage)} · {stageShort(ord.currentStage)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
