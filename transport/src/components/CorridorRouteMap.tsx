import React from 'react';
import { useApp } from '../context/AppContext';
import type { CustomsStatus } from '../types';
import { getStagePercentage } from '../utils/persian';
import { MaterialIcon } from './MaterialIcon';

interface CorridorRouteMapProps {
  currentStage: number;
  customsStatus: CustomsStatus;
  billOfLading?: string;
  customsCode?: string;
  selectedTargetStage?: number;
  onSelectStage?: (stage: number) => void;
}

interface CorridorHub {
  id: number;
  targetStage: number;
  stageRange: [number, number];
  icon: string;
  city: string;
  port: string;
  isCustomsHub?: boolean;
}

export function CorridorRouteMap({
  currentStage,
  customsStatus,
  billOfLading,
  customsCode,
  selectedTargetStage,
  onSelectStage,
}: CorridorRouteMapProps) {
  const { t, isRtl, language, formatNumber, customsLabel } = useApp();

  const pct = getStagePercentage(currentStage);
  const pctSymbol = isRtl ? '٪' : '%';

  const hubs: CorridorHub[] = [
    {
      id: 1,
      targetStage: 2,
      stageRange: [1, 2],
      icon: 'directions_car',
      city: t.customsCorridor.hub1City,
      port: t.customsCorridor.hub1Port,
    },
    {
      id: 2,
      targetStage: 3,
      stageRange: [3, 3],
      icon: 'directions_boat',
      city: t.customsCorridor.hub2City,
      port: t.customsCorridor.hub2Port,
    },
    {
      id: 3,
      targetStage: 4,
      stageRange: [4, 4],
      icon: 'gavel',
      city: t.customsCorridor.hub3City,
      port: t.customsCorridor.hub3Port,
      isCustomsHub: true,
    },
    {
      id: 4,
      targetStage: 5,
      stageRange: [5, 5],
      icon: 'local_shipping',
      city: t.customsCorridor.hub4City,
      port: t.customsCorridor.hub4Port,
    },
    {
      id: 5,
      targetStage: 6,
      stageRange: [6, 6],
      icon: 'verified',
      city: t.customsCorridor.hub5City,
      port: t.customsCorridor.hub5Port,
    },
  ];

  // Progress along 5 hubs (indices 0..4) mapped cleanly from 6-stage lifecycle
  const activeHubIndex =
    currentStage <= 2 ? 0 : currentStage === 3 ? 1 : currentStage === 4 ? 2 : currentStage === 5 ? 3 : 4;
  const progressFraction = currentStage === 6 ? 1 : activeHubIndex / (hubs.length - 1);

  const customsAccentText =
    customsStatus === 'green'
      ? 'text-success'
      : customsStatus === 'red'
        ? 'text-danger'
        : 'text-warning';
  const customsAccentBorder =
    customsStatus === 'green'
      ? 'border-success'
      : customsStatus === 'red'
        ? 'border-danger'
        : 'border-warning';

  return (
    <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg overflow-hidden">
      {/* Header Row with Corridor Progress Metadata */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-sm pb-gutter-md border-b border-line">
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center gap-gutter-xs">
            <MaterialIcon name="route" className="text-title-md text-brand shrink-0" />
            <h2 className="font-title text-title-md lg:text-title-lg text-ink">
              {t.customsCorridor.mapTitle}
            </h2>
          </div>
          <p className="font-label text-label-sm text-ink-muted">
            {t.customsCorridor.mapSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-gutter-md gap-y-1 font-label text-label-sm tabular-nums">
          {billOfLading && (
            <span className="text-ink-muted">
              B/L <span className="bidi-ltr text-ink">{billOfLading}</span>
            </span>
          )}
          {customsCode && (
            <span className="text-ink-muted">
              EPL <span className="bidi-ltr text-ink">{customsCode}</span>
            </span>
          )}
          <span className={`inline-flex items-center gap-1 ${customsAccentText}`}>
            <MaterialIcon
              name={
                customsStatus === 'green'
                  ? 'verified_user'
                  : customsStatus === 'red'
                    ? 'policy'
                    : 'fact_check'
              }
              className="text-body-md"
            />
            <span>{customsLabel(customsStatus)}</span>
          </span>
          <span className="text-brand font-semibold">
            {t.customsCorridor.completedPct(formatNumber(pct))}
          </span>
        </div>
      </div>

      {/* Desktop Architectural Corridor Schematic */}
      <div className="relative pt-2">
        {/* Continuous SVG Track Behind Hubs (visible md+) */}
        <div className="hidden md:block relative h-12 mx-10">
          <svg
            viewBox="0 0 1000 40"
            preserveAspectRatio="none"
            className="w-full h-full overflow-visible"
            aria-hidden="true"
          >
            {/* Base Dashed Maritime Track */}
            <line
              x1="0"
              y1="20"
              x2="1000"
              y2="20"
              stroke="var(--theme-outline-variant)"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />
            {/* Active Illuminated Corridor Progress Segment */}
            {isRtl ? (
              <line
                x1={1000 - progressFraction * 1000}
                y1="20"
                x2="1000"
                y2="20"
                stroke={currentStage === 6 ? 'var(--theme-success)' : 'var(--theme-accent)'}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            ) : (
              <line
                x1="0"
                y1="20"
                x2={progressFraction * 1000}
                y2="20"
                stroke={currentStage === 6 ? 'var(--theme-success)' : 'var(--theme-accent)'}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            )}
          </svg>
        </div>

        {/* 5 Corridor Hubs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-gutter-sm md:gap-gutter-md md:-mt-12 relative z-10">
          {hubs.map((hub, idx) => {
            const isPast = idx < activeHubIndex || (currentStage === 6 && idx === 4);
            const isCurrent = idx === activeHubIndex && currentStage < 6;
            const isTargeted =
              typeof selectedTargetStage === 'number' &&
              selectedTargetStage >= hub.stageRange[0] &&
              selectedTargetStage <= hub.stageRange[1];

            const interactive = Boolean(onSelectStage);
            const Wrapper = interactive ? 'button' : 'div';

            return (
              <Wrapper
                key={hub.id}
                {...(interactive
                  ? {
                      type: 'button' as const,
                      onClick: () => onSelectStage?.(hub.targetStage),
                    }
                  : {})}
                className={`group flex md:flex-col items-center md:text-center gap-gutter-md md:gap-gutter-sm p-gutter-sm md:p-gutter-xs rounded-md transition-colors text-start ${
                  interactive ? 'cursor-pointer hover:bg-surface-subtle/70' : ''
                } ${isTargeted ? 'bg-surface-subtle' : ''}`}
              >
                {/* Hub Node Marker */}
                <span
                  className={`relative w-12 h-12 rounded-2xl border inline-flex items-center justify-center shrink-0 transition-transform ${
                    hub.isCustomsHub && (isCurrent || isPast)
                      ? `bg-surface-card ${customsAccentBorder} ${customsAccentText}`
                      : isCurrent
                        ? 'bg-cta text-on-cta border-cta shadow-md'
                        : isPast
                          ? 'bg-surface-card border-accent text-brand'
                          : 'bg-surface-subtle border-line text-ink-muted'
                  } ${interactive ? 'group-hover:scale-105' : ''}`}
                >
                  <MaterialIcon name={hub.icon} className="text-title-lg" />
                </span>

                {/* Hub Info */}
                <div className="flex flex-col md:items-center min-w-0 flex-1">
                  <span
                    className={`font-title text-label-lg truncate max-w-full ${
                      isCurrent
                        ? 'text-brand'
                        : isPast
                          ? 'text-ink'
                          : 'text-ink-muted'
                    }`}
                  >
                    {hub.city}
                  </span>
                  <span className="font-label text-label-sm text-ink-muted truncate max-w-full">
                    {hub.port}
                  </span>
                  {hub.isCustomsHub && (
                    <span className={`font-label text-label-sm mt-0.5 ${customsAccentText}`}>
                      {customsLabel(customsStatus)}
                    </span>
                  )}
                  {!hub.isCustomsHub && (
                    <span className="font-label text-label-sm text-ink-muted/80 tabular-nums mt-0.5">
                      {isPast
                        ? language === 'fa'
                          ? 'تکمیل مسیر'
                          : language === 'ar'
                            ? 'مكتمل'
                            : 'Cleared'
                        : isCurrent
                          ? t.customsCorridor.activeStageLabel(formatNumber(currentStage))
                          : `${formatNumber(Math.round((idx / 4) * 100))}${pctSymbol}`}
                    </span>
                  )}
                </div>
              </Wrapper>
            );
          })}
        </div>
      </div>
    </section>
  );
}
