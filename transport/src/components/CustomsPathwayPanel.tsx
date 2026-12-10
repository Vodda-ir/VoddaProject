import React from 'react';
import { useApp } from '../context/AppContext';
import type { CustomsStatus } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface CustomsPathwayPanelProps {
  orderId: string;
  customsStatus: CustomsStatus;
  customsCode: string;
  documentsCount: number;
  isMutating: boolean;
  onSelectCustoms: (status: CustomsStatus) => void;
}

export function CustomsPathwayPanel({
  orderId,
  customsStatus,
  customsCode,
  documentsCount,
  isMutating,
  onSelectCustoms,
}: CustomsPathwayPanelProps) {
  const { t, formatNumber } = useApp();

  const lanes: {
    key: CustomsStatus;
    icon: string;
    title: string;
    code: string;
    sla: string;
    scope: string;
    activeBorder: string;
    activeSurface: string;
    accentText: string;
    physicalReq: string;
    docReq: string;
  }[] = [
    {
      key: 'green',
      icon: 'verified_user',
      title: t.customsCorridor.channels.green.title,
      code: t.customsCorridor.channels.green.code,
      sla: t.customsCorridor.channels.green.sla,
      scope: t.customsCorridor.channels.green.scope,
      activeBorder: 'border-success',
      activeSurface: 'bg-success/8',
      accentText: 'text-success',
      physicalReq: t.customsCorridor.requiredNo,
      docReq: t.customsCorridor.requiredConditional,
    },
    {
      key: 'yellow',
      icon: 'fact_check',
      title: t.customsCorridor.channels.yellow.title,
      code: t.customsCorridor.channels.yellow.code,
      sla: t.customsCorridor.channels.yellow.sla,
      scope: t.customsCorridor.channels.yellow.scope,
      activeBorder: 'border-warning',
      activeSurface: 'bg-warning/8',
      accentText: 'text-warning',
      physicalReq: t.customsCorridor.requiredNo,
      docReq: t.customsCorridor.requiredYes,
    },
    {
      key: 'red',
      icon: 'policy',
      title: t.customsCorridor.channels.red.title,
      code: t.customsCorridor.channels.red.code,
      sla: t.customsCorridor.channels.red.sla,
      scope: t.customsCorridor.channels.red.scope,
      activeBorder: 'border-danger',
      activeSurface: 'bg-danger/8',
      accentText: 'text-danger',
      physicalReq: t.customsCorridor.requiredYes,
      docReq: t.customsCorridor.requiredYes,
    },
  ];

  const activeLane = lanes.find((l) => l.key === customsStatus) ?? lanes[0];
  const hasCoreDocs = documentsCount >= 2;

  return (
    <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
      {/* Header */}
      <div className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-line">
        <div className="flex flex-col gap-gutter-xs min-w-0">
          <div className="flex items-center gap-gutter-xs">
            <MaterialIcon name="alt_route" className="text-title-md text-brand shrink-0" />
            <h2 className="font-title text-title-md text-ink">
              {t.adminOrderDetail.customsControlTitle}
            </h2>
          </div>
          <p className="font-label text-label-sm text-ink-muted">
            {t.customsCorridor.pathwaySubtitle}
          </p>
        </div>
        <span className="bidi-ltr font-label text-label-sm text-ink-muted tabular-nums shrink-0">
          {customsCode}
        </span>
      </div>

      {/* 3 Customs Lane Cards */}
      <div className="flex flex-col gap-gutter-sm" role="radiogroup" aria-label={`${t.adminOrderDetail.customsControlTitle} ${orderId}`}>
        {lanes.map((lane) => {
          const isSelected = customsStatus === lane.key;
          return (
            <button
              key={lane.key}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={isMutating}
              onClick={() => onSelectCustoms(lane.key)}
              className={`w-full text-start rounded-md border p-gutter-md flex flex-col gap-gutter-xs transition-all duration-state-change disabled:opacity-60 cursor-pointer ${
                isSelected
                  ? `${lane.activeBorder} ${lane.activeSurface}`
                  : 'border-line bg-surface-subtle hover:border-accent/60'
              }`}
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span
                    className={`w-9 h-9 rounded-md border inline-flex items-center justify-center shrink-0 ${
                      isSelected
                        ? `${lane.activeBorder} bg-surface-card ${lane.accentText}`
                        : 'border-line bg-surface-card text-ink-muted'
                    }`}
                  >
                    <MaterialIcon name={lane.icon} className="text-title-md" />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span
                      className={`font-title text-label-lg truncate ${
                        isSelected ? lane.accentText : 'text-ink'
                      }`}
                    >
                      {lane.title}
                    </span>
                    <span className="bidi-ltr font-label text-label-sm text-ink-muted text-start">
                      {lane.code}
                    </span>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 font-label text-label-sm shrink-0 whitespace-nowrap ${
                    isSelected ? lane.accentText : 'text-ink-muted'
                  }`}
                >
                  <MaterialIcon
                    name={isSelected ? 'check_circle' : 'radio_button_unchecked'}
                    className="text-body-md"
                  />
                  <span>
                    {isSelected
                      ? t.customsCorridor.selectedChannel
                      : t.customsCorridor.clickToSelect}
                  </span>
                </span>
              </div>

              <p className="font-body text-body-md text-ink-muted leading-relaxed pt-gutter-xs">
                {lane.scope}
              </p>

              <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-line/70 font-label text-label-sm tabular-nums">
                <span className="text-ink-muted">{t.customsCorridor.slaLabel}</span>
                <span className={isSelected ? lane.accentText : 'text-ink'}>{lane.sla}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Operational Protocol & Readiness Footer */}
      <div className="pt-gutter-sm border-t border-line flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-ink-muted">
          {t.customsCorridor.checklistTitle}
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-xs pt-gutter-xs font-label text-label-sm">
          <div className="rounded-md bg-surface-subtle border border-line px-gutter-sm py-gutter-xs flex flex-col gap-0.5">
            <span className="text-ink-muted">{t.customsCorridor.physicalCheckLabel}</span>
            <span className={activeLane.key === 'red' ? 'text-danger' : 'text-success'}>
              {activeLane.physicalReq}
            </span>
          </div>
          <div className="rounded-md bg-surface-subtle border border-line px-gutter-sm py-gutter-xs flex flex-col gap-0.5">
            <span className="text-ink-muted">{t.customsCorridor.docAuditLabel}</span>
            <span className={activeLane.key === 'green' ? 'text-brand' : 'text-warning'}>
              {activeLane.docReq}
            </span>
          </div>
          <div className="rounded-md bg-surface-subtle border border-line px-gutter-sm py-gutter-xs flex flex-col gap-0.5">
            <span className="text-ink-muted">
              {t.customsCorridor.eplDocsCountLabel(formatNumber(documentsCount))}
            </span>
            <span className={hasCoreDocs ? 'text-success' : 'text-warning'}>
              {hasCoreDocs ? t.customsCorridor.readyDocsOk : t.customsCorridor.readyDocsMissing}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
