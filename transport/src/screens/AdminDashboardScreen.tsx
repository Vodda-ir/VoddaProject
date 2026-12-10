import React, { useMemo, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { UserAvatar } from '../components/UserAvatar';
import { useApp } from '../context/AppContext';
import { getStagePercentage } from '../utils/persian';

export function AdminDashboardScreen() {
  const {
    orders,
    activities,
    adminStats,
    navigate,
    t,
    formatNumber,
    localizeText,
    stageShort,
    customsLabel,
    isRtl,
  } = useApp();

  const [hoveredStage, setHoveredStage] = useState<number | null>(null);
  const pctSymbol = isRtl ? '٪' : '%';

  // Ordered right-to-left (x descending) in RTL and left-to-right (x ascending) in LTR
  const xCoords = isRtl ? [326, 266, 206, 146, 86, 26] : [26, 86, 146, 206, 266, 326];
  const stageMeta = [
    { stage: 1, label: t.stageChart[1], fill: '#3B82F6', x: xCoords[0] },
    { stage: 2, label: t.stageChart[2], fill: '#0EA5E9', x: xCoords[1] },
    { stage: 3, label: t.stageChart[3], fill: 'var(--theme-accent)', x: xCoords[2] },
    { stage: 4, label: t.stageChart[4], fill: 'var(--theme-warning)', x: xCoords[3] },
    { stage: 5, label: t.stageChart[5], fill: '#8B5CF6', x: xCoords[4] },
    { stage: 6, label: t.stageChart[6], fill: 'var(--theme-success)', x: xCoords[5] },
  ];

  const totalOrdersCount = adminStats.totalOrders || orders.length;
  const activeOrdersCount = adminStats.activeOrders;
  const customsPendingCount = adminStats.customsPending;
  const deliveredOrdersCount = adminStats.deliveredOrders;
  const delayedAlertsCount = adminStats.delayedAlerts;
  const onTimeRatePct = adminStats.onTimeRatePct;

  const computedStages = stageMeta.map((s) => {
    const count =
      adminStats.stageCounts[s.stage] ??
      orders.filter((o) => o.currentStage === s.stage).length;
    const sharePct = totalOrdersCount > 0 ? Math.round((count / totalOrdersCount) * 100) : 0;
    return { ...s, count, sharePct };
  });

  const maxCount = Math.max(1, ...computedStages.map((s) => s.count));
  const activeBarInfo =
    computedStages.find((s) => s.stage === hoveredStage) ?? null;

  // SVG Donut ring math for Customs Channels (Green / Yellow / Red)
  const { green, yellow, red, greenPct, yellowPct, redPct } = adminStats.customsCounts;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const totalCustoms = Math.max(1, green + yellow + red);
  const greenLen = (green / totalCustoms) * ringCircumference;
  const yellowLen = (yellow / totalCustoms) * ringCircumference;
  const redLen = (red / totalCustoms) * ringCircumference;

  // Prioritize orders needing customs attention (Red > Stage 4 > Yellow > active stages)
  const priorityOrders = useMemo(() => {
    const scoreOrder = (o: (typeof orders)[number]) => {
      let score = 0;
      if (o.customsStatus === 'red') score += 40;
      if (o.currentStage === 4) score += 25;
      if (o.customsStatus === 'yellow') score += 15;
      if (o.currentStage < 6) score += 10;
      return score;
    };
    return [...orders].sort((a, b) => scoreOrder(b) - scoreOrder(a)).slice(0, 5);
  }, [orders]);

  const activeRatePct =
    totalOrdersCount > 0 ? Math.round((activeOrdersCount / totalOrdersCount) * 100) : 0;
  const deliveredRatePct =
    totalOrdersCount > 0 ? Math.round((deliveredOrdersCount / totalOrdersCount) * 100) : 0;

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.adminDashboard.title}
        kicker={t.adminDashboard.kicker}
        actions={
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => navigate('admin-shipments')}
              className="hidden sm:inline-flex items-center gap-gutter-xs rounded-full bg-surface-card border border-line px-gutter-md py-gutter-sm font-label text-label-sm text-ink hover:border-accent transition-colors whitespace-nowrap shrink-0"
            >
              <MaterialIcon name="local_shipping" className="text-body-md text-brand" />
              <span>{t.adminDashboard.quickOpsShipments}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('admin-reports')}
              className="hidden md:inline-flex items-center gap-gutter-xs rounded-full bg-surface-card border border-line px-gutter-md py-gutter-sm font-label text-label-sm text-ink hover:border-accent transition-colors whitespace-nowrap shrink-0"
            >
              <MaterialIcon name="bar_chart" className="text-body-md text-brand" />
              <span>{t.adminDashboard.quickOpsReports}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('admin-order-new', { editOrderId: null })}
              aria-label={t.adminDashboard.newOrder}
              className="inline-flex items-center justify-center w-10 h-10 lg:w-auto lg:px-gutter-lg lg:gap-gutter-xs rounded-full bg-cta text-on-cta font-label text-label-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <MaterialIcon name="add" className="text-title-md" />
              <span className="hidden lg:inline">{t.adminDashboard.newOrder}</span>
            </button>
          </div>
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {/* 4 Executive KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('admin-orders', { stageFilter: 'all' })}
            className="text-start rounded-lg bg-cta text-on-cta p-gutter-lg flex flex-col justify-between gap-gutter-sm hover:opacity-95 transition-opacity shadow-lg cursor-pointer"
          >
            <div className="flex items-center justify-between w-full">
              <span className="font-label text-label-sm text-on-cta-muted">
                {t.adminDashboard.totalOrders}
              </span>
              <span className="w-8 h-8 rounded-lg bg-on-cta/12 inline-flex items-center justify-center text-on-cta-accent shrink-0">
                <MaterialIcon name="directions_car" className="text-title-md" />
              </span>
            </div>
            <div className="flex items-baseline justify-between w-full gap-gutter-xs">
              <span className="font-headline text-headline-lg text-on-cta tabular-nums">
                {formatNumber(totalOrdersCount)}
              </span>
              <span className="font-label text-label-sm text-on-cta-accent truncate">
                {t.adminDashboard.registeredInSystem}
              </span>
            </div>
            <div className="w-full h-1 rounded-full bg-on-cta/15 overflow-hidden">
              <div className="h-full rounded-full bg-on-cta-accent" style={{ width: '100%' }} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('admin-orders', { stageFilter: 'all' })}
            className="text-start rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col justify-between gap-gutter-sm hover:border-accent transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between w-full">
              <span className="font-label text-label-sm text-ink-muted">
                {t.adminDashboard.activeOrders}
              </span>
              <span className="w-8 h-8 rounded-lg bg-surface-subtle border border-line inline-flex items-center justify-center text-brand shrink-0">
                <MaterialIcon name="local_shipping" className="text-title-md" />
              </span>
            </div>
            <div className="flex items-baseline justify-between w-full gap-gutter-xs">
              <span className="font-headline text-headline-lg text-brand tabular-nums">
                {formatNumber(activeOrdersCount)}
              </span>
              <span className="font-label text-label-sm text-ink-muted tabular-nums truncate">
                {t.adminDashboard.stageSharePct(formatNumber(activeRatePct))}
              </span>
            </div>
            <div className="w-full h-1 rounded-full bg-surface-elevated overflow-hidden">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${activeRatePct}%` }}
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('admin-orders', { stageFilter: 4 })}
            className="text-start rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col justify-between gap-gutter-sm hover:border-warning transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between w-full">
              <span className="font-label text-label-sm text-ink-muted">
                {t.adminDashboard.awaitingCustoms}
              </span>
              <span className="w-8 h-8 rounded-lg bg-warning/10 border border-warning/30 inline-flex items-center justify-center text-warning shrink-0">
                <MaterialIcon name="gavel" className="text-title-md" />
              </span>
            </div>
            <div className="flex items-baseline justify-between w-full gap-gutter-xs">
              <span className="font-headline text-headline-lg text-warning tabular-nums">
                {formatNumber(customsPendingCount)}
              </span>
              <span className="font-label text-label-sm text-warning tabular-nums truncate">
                {t.adminDashboard.needsFollowup(formatNumber(delayedAlertsCount))}
              </span>
            </div>
            <div className="w-full h-1 rounded-full bg-surface-elevated overflow-hidden">
              <div
                className="h-full rounded-full bg-warning transition-all"
                style={{
                  width: `${
                    totalOrdersCount > 0
                      ? Math.min(100, Math.round((customsPendingCount / totalOrdersCount) * 100))
                      : 0
                  }%`,
                }}
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('admin-orders', { stageFilter: 6 })}
            className="text-start rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col justify-between gap-gutter-sm hover:border-success transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between w-full">
              <span className="font-label text-label-sm text-ink-muted">
                {t.adminDashboard.finalDelivery}
              </span>
              <span className="w-8 h-8 rounded-lg bg-success/10 border border-success/30 inline-flex items-center justify-center text-success shrink-0">
                <MaterialIcon name="verified" className="text-title-md" />
              </span>
            </div>
            <div className="flex items-baseline justify-between w-full gap-gutter-xs">
              <span className="font-headline text-headline-lg text-success tabular-nums">
                {formatNumber(deliveredOrdersCount)}
              </span>
              <span className="font-label text-label-sm text-success tabular-nums truncate">
                {t.adminDashboard.customsHealth(formatNumber(onTimeRatePct))}
              </span>
            </div>
            <div className="w-full h-1 rounded-full bg-surface-elevated overflow-hidden">
              <div
                className="h-full rounded-full bg-success transition-all"
                style={{ width: `${deliveredRatePct}%` }}
              />
            </div>
          </button>
        </section>

        {/* 12-Column Analytics Bento: Stage Funnel + Customs Channel Donut */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
          {/* Left 7 Cols: Interactive 6-Stage Corridor Funnel Chart */}
          <section className="lg:col-span-7 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-line">
              <div className="flex flex-col">
                <h2 className="font-title text-title-md text-ink">
                  {t.adminDashboard.corridorPipelineTitle}
                </h2>
                <span className="font-label text-label-sm text-ink-muted tabular-nums">
                  {activeBarInfo
                    ? `${activeBarInfo.label} · ${t.adminDashboard.vehiclesCount(formatNumber(activeBarInfo.count))} · ${t.adminDashboard.stageSharePct(formatNumber(activeBarInfo.sharePct))}`
                    : t.adminDashboard.ordersPerStage}
                </span>
              </div>
              <span className="font-label text-label-sm text-brand tabular-nums">
                {t.adminDashboard.vehiclesCount(formatNumber(totalOrdersCount))}
              </span>
            </div>

            <svg
              viewBox="0 0 388 156"
              className="w-full h-48 lg:h-56"
              role="img"
              aria-label={t.adminDashboard.barChartAria}
            >
              {/* Subtle Horizontal Reference Lines */}
              <line
                x1="12"
                y1="22"
                x2="376"
                y2="22"
                stroke="var(--theme-outline-variant)"
                strokeDasharray="3 3"
              />
              <line
                x1="12"
                y1="56"
                x2="376"
                y2="56"
                stroke="var(--theme-outline-variant)"
                strokeDasharray="3 3"
              />
              <line
                x1="12"
                y1="90"
                x2="376"
                y2="90"
                stroke="var(--theme-outline-variant)"
                strokeDasharray="3 3"
              />
              <line
                x1="12"
                y1="124"
                x2="376"
                y2="124"
                stroke="var(--theme-outline-variant)"
              />

              {computedStages.map((bar) => {
                const maxBarHeight = 96;
                const barHeight =
                  bar.count === 0
                    ? 6
                    : Math.max(18, Math.round((bar.count / maxCount) * maxBarHeight));
                const y = 124 - barHeight;
                const isHovered = hoveredStage === bar.stage;
                return (
                  <g
                    key={bar.stage}
                    role="button"
                    tabIndex={0}
                    aria-label={t.adminDashboard.stageTooltip(bar.label, formatNumber(bar.count))}
                    className="cursor-pointer focus:outline-none"
                    onMouseEnter={() => setHoveredStage(bar.stage)}
                    onMouseLeave={() => setHoveredStage(null)}
                    onFocus={() => setHoveredStage(bar.stage)}
                    onBlur={() => setHoveredStage(null)}
                    onClick={() => navigate('admin-orders', { stageFilter: bar.stage })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate('admin-orders', { stageFilter: bar.stage });
                      }
                    }}
                  >
                    <title>
                      {t.adminDashboard.stageTooltip(bar.label, formatNumber(bar.count))}
                    </title>
                    {/* Background capacity track */}
                    <rect
                      x={bar.x}
                      y={24}
                      width="36"
                      height={100}
                      rx="8"
                      fill="var(--theme-surface-container)"
                      opacity={isHovered ? 0.9 : 0.45}
                    />
                    {/* Active Volume Bar */}
                    <rect
                      x={bar.x}
                      y={y}
                      width="36"
                      height={barHeight}
                      rx="8"
                      fill={bar.fill}
                      opacity={hoveredStage !== null && !isHovered ? 0.55 : 1}
                    />
                    {/* Value above bar */}
                    <text
                      x={bar.x + 18}
                      y={y - 7}
                      fill="var(--theme-on-surface)"
                      fontSize="11"
                      fontWeight="700"
                      textAnchor="middle"
                    >
                      {formatNumber(bar.count)}
                    </text>
                    {/* X-axis label */}
                    <text
                      x={bar.x + 18}
                      y="144"
                      fill={isHovered ? 'var(--theme-primary)' : 'var(--theme-on-surface-variant)'}
                      fontSize="10.5"
                      fontWeight={isHovered ? '700' : '500'}
                      textAnchor="middle"
                    >
                      {bar.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Quick Clickable Stage Index Footer */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-gutter-xs pt-gutter-xs border-t border-line">
              {computedStages.map((st) => (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => navigate('admin-orders', { stageFilter: st.stage })}
                  className="rounded-md bg-surface-subtle border border-line px-gutter-xs py-1.5 flex items-center justify-between gap-1 hover:border-accent transition-colors text-start cursor-pointer"
                >
                  <span className="font-label text-label-sm text-ink-muted truncate">
                    {stageShort(st.stage)}
                  </span>
                  <span className="font-title text-label-sm text-ink tabular-nums shrink-0">
                    {formatNumber(st.count)}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Right 5 Cols: Customs Pathway Donut Telemetry */}
          <section className="lg:col-span-5 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-line">
              <h2 className="font-title text-title-md text-ink">
                {t.adminDashboard.customsHealthRingTitle}
              </h2>
              <span className="font-label text-label-sm text-success tabular-nums whitespace-nowrap">
                {t.adminDashboard.greenYellowRate(formatNumber(onTimeRatePct))}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-gutter-lg my-auto">
              {/* SVG Multi-Segment Ring */}
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" role="img" aria-label={t.adminDashboard.trendChartAria}>
                  <circle
                    cx="60"
                    cy="60"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--theme-surface-container-high)"
                    strokeWidth="12"
                  />
                  {/* Green arc */}
                  {green > 0 && (
                    <circle
                      cx="60"
                      cy="60"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--theme-success)"
                      strokeWidth="12"
                      strokeDasharray={`${greenLen} ${ringCircumference}`}
                      strokeDashoffset={0}
                      strokeLinecap="butt"
                    />
                  )}
                  {/* Yellow arc */}
                  {yellow > 0 && (
                    <circle
                      cx="60"
                      cy="60"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--theme-warning)"
                      strokeWidth="12"
                      strokeDasharray={`${yellowLen} ${ringCircumference}`}
                      strokeDashoffset={-greenLen}
                      strokeLinecap="butt"
                    />
                  )}
                  {/* Red arc */}
                  {red > 0 && (
                    <circle
                      cx="60"
                      cy="60"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--theme-danger)"
                      strokeWidth="12"
                      strokeDasharray={`${redLen} ${ringCircumference}`}
                      strokeDashoffset={-(greenLen + yellowLen)}
                      strokeLinecap="butt"
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="font-headline text-headline-md text-ink tabular-nums">
                    {formatNumber(onTimeRatePct)}
                    {pctSymbol}
                  </span>
                  <span className="font-label text-label-sm text-ink-muted tabular-nums">
                    {t.adminDashboard.totalCustomsCases(formatNumber(totalOrdersCount))}
                  </span>
                </div>
              </div>

              {/* Channel Breakdown Rows */}
              <div className="flex-1 w-full flex flex-col gap-gutter-sm">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-label text-label-sm tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-success">
                      <MaterialIcon name="verified_user" className="text-body-md" />
                      <span>{t.adminDashboard.clearedCount(formatNumber(green))}</span>
                    </span>
                    <span className="text-ink font-semibold">
                      {formatNumber(greenPct)}
                      {pctSymbol}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-elevated overflow-hidden">
                    <div
                      className="h-full rounded-full bg-success transition-all"
                      style={{ width: `${greenPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-label text-label-sm tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-warning">
                      <MaterialIcon name="fact_check" className="text-body-md" />
                      <span>{t.adminDashboard.evaluatingCount(formatNumber(yellow))}</span>
                    </span>
                    <span className="text-ink font-semibold">
                      {formatNumber(yellowPct)}
                      {pctSymbol}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-elevated overflow-hidden">
                    <div
                      className="h-full rounded-full bg-warning transition-all"
                      style={{ width: `${yellowPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-label text-label-sm tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-danger">
                      <MaterialIcon name="policy" className="text-body-md" />
                      <span>{t.adminDashboard.needsDocCount(formatNumber(red))}</span>
                    </span>
                    <span className="text-ink font-semibold">
                      {formatNumber(redPct)}
                      {pctSymbol}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-elevated overflow-hidden">
                    <div
                      className="h-full rounded-full bg-danger transition-all"
                      style={{ width: `${redPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Operational Navigation Shortcuts */}
            <div className="grid grid-cols-2 gap-gutter-xs pt-gutter-sm border-t border-line">
              <button
                type="button"
                onClick={() => navigate('admin-orders', { stageFilter: 4 })}
                className="rounded-md bg-surface-subtle border border-line px-gutter-sm py-2 font-label text-label-sm text-ink hover:border-accent transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <MaterialIcon name="gavel" className="text-body-md text-warning" />
                <span>{t.adminDashboard.awaitingCustoms}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('admin-users')}
                className="rounded-md bg-surface-subtle border border-line px-gutter-sm py-2 font-label text-label-sm text-ink hover:border-accent transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <MaterialIcon name="group" className="text-body-md text-brand" />
                <span>{t.adminDashboard.quickOpsUsers}</span>
              </button>
            </div>
          </section>
        </div>

        {/* 12-Column Operational Split: Priority Customs Watchlist + Live Audit Stream */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left 7 Cols: Priority Customs & Fleet Watchlist */}
          <section className="lg:col-span-7 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-line">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-md text-ink">
                  {t.adminDashboard.priorityQueueTitle}
                </h2>
                <p className="font-label text-label-sm text-ink-muted">
                  {t.adminDashboard.priorityQueueSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('admin-orders', { stageFilter: 'all' })}
                className="font-label text-label-sm text-brand hover:underline shrink-0 whitespace-nowrap cursor-pointer"
              >
                {t.dashboard.viewAll}
              </button>
            </div>

            {priorityOrders.length === 0 ? (
              <EmptyState
                icon="directions_car"
                title={t.adminOrders.emptyTitle}
                description={t.adminOrders.emptyDesc}
              />
            ) : (
              <div className="divide-y divide-line">
                {priorityOrders.map((ord) => {
                  const pct = getStagePercentage(ord.currentStage);
                  const customsTone =
                    ord.customsStatus === 'green'
                      ? 'text-success'
                      : ord.customsStatus === 'red'
                        ? 'text-danger'
                        : 'text-warning';
                  const customsIcon =
                    ord.customsStatus === 'green'
                      ? 'verified_user'
                      : ord.customsStatus === 'red'
                        ? 'policy'
                        : 'fact_check';

                  return (
                    <div
                      key={ord.id}
                      className="py-gutter-md first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0 flex-1">
                        <SafeImage
                          src={ord.imageUrl}
                          alt={localizeText(ord.vehicleModel)}
                          className="w-16 h-12 rounded-md object-cover border border-line shrink-0"
                        />
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-title text-label-lg text-ink truncate">
                              {localizeText(ord.vehicleModel)}
                            </span>
                            <span aria-hidden="true" className="text-ink-muted">
                              ·
                            </span>
                            <span className="bidi-ltr font-label text-label-sm text-ink-muted tabular-nums shrink-0">
                              {ord.id}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 font-label text-label-sm text-ink-muted min-w-0">
                            <UserAvatar
                              src={ord.customerAvatarUrl}
                              name={localizeText(ord.customerName)}
                              size="xs"
                            />
                            <span className="truncate">{localizeText(ord.customerName)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0 tabular-nums">
                              {stageShort(ord.currentStage)} ({formatNumber(pct)}
                              {pctSymbol})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-gutter-md shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 font-label text-label-sm whitespace-nowrap ${customsTone}`}
                        >
                          <MaterialIcon name={customsIcon} className="text-body-md" />
                          <span>{customsLabel(ord.customsStatus)}</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => navigate('admin-order-detail', { orderId: ord.id })}
                          className="inline-flex items-center gap-1 rounded-full bg-surface-subtle border border-line px-gutter-md py-1.5 font-label text-label-sm text-ink hover:border-accent hover:text-brand transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <MaterialIcon name="alt_route" className="text-body-md text-brand" />
                          <span>{t.adminDashboard.configureCustoms}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right 5 Cols: Delay Alerts & Audit Timeline */}
          <section className="lg:col-span-5 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-line">
              <h2 className="font-title text-title-md text-ink">
                {t.adminDashboard.recentActivitiesTitle}
              </h2>
              <span className="font-label text-label-sm text-warning tabular-nums whitespace-nowrap">
                {t.adminDashboard.customsAlertsCount(formatNumber(delayedAlertsCount))}
              </span>
            </div>

            {activities.length === 0 ? (
              <EmptyState
                icon="history"
                title={t.adminDashboard.emptyActivitiesTitle}
                description={t.adminDashboard.emptyActivitiesDesc}
              />
            ) : (
              <ol className="flex flex-col gap-gutter-sm">
                {activities.slice(0, 6).map((act, idx) => {
                  const toneIcon =
                    act.tone === 'warning'
                      ? 'warning'
                      : act.tone === 'success'
                        ? 'check_circle'
                        : 'sync_alt';
                  const toneColor =
                    act.tone === 'warning'
                      ? 'text-warning'
                      : act.tone === 'success'
                        ? 'text-success'
                        : 'text-brand';
                  const isLast = idx === Math.min(5, activities.length - 1);

                  return (
                    <li key={act.id} className="flex items-start gap-gutter-sm">
                      <div className="flex flex-col items-center pt-1">
                        <span
                          className={`w-7 h-7 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center shrink-0 ${toneColor}`}
                        >
                          <MaterialIcon name={toneIcon} className="text-body-md" />
                        </span>
                        {!isLast && <span className="w-px h-6 bg-line mt-1" />}
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('admin-order-detail', { orderId: act.orderId })}
                        className="flex-1 text-start rounded-md p-gutter-xs hover:bg-surface-subtle transition-colors flex items-start justify-between gap-gutter-sm min-w-0 cursor-pointer"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-label-lg text-ink truncate">
                            {localizeText(act.title)}
                          </span>
                          <span className="font-label text-label-sm text-ink-muted truncate">
                            {localizeText(act.subtitle)}
                          </span>
                        </div>
                        <span className="font-label text-label-sm text-ink-muted tabular-nums shrink-0">
                          {formatNumber(act.date)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
