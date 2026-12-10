import React from 'react';
import { useApp } from '../context/AppContext';
import type { VehicleTechnicalSpecs } from '../types';
import { MaterialIcon } from './MaterialIcon';

interface VehicleSpecsCardProps {
  specs: VehicleTechnicalSpecs;
  compact?: boolean;
}

interface SpecItem {
  icon: string;
  label: string;
  value: string;
  ltr?: boolean;
}

export function VehicleSpecsCard({ specs, compact = false }: VehicleSpecsCardProps) {
  const { t, formatNumber } = useApp();
  const vs = t.vehicleSpecs;

  const sourceLabel =
    specs.source === 'nhtsa'
      ? vs.sourceVin
      : specs.source === 'fueleconomy'
        ? vs.sourceEpa
        : vs.sourceManual;

  const headline = [specs.year, specs.make, specs.model].filter(Boolean).join(' ');

  const economyText =
    specs.combinedMpg || specs.cityMpg || specs.highwayMpg
      ? `${specs.combinedMpg ?? '—'} / ${specs.cityMpg ?? '—'} / ${specs.highwayMpg ?? '—'} ${vs.mpgUnit}`
      : undefined;

  const items: SpecItem[] = [
    ...(specs.trim ? [{ icon: 'tune', label: vs.trim, value: specs.trim, ltr: true }] : []),
    ...(specs.bodyClass
      ? [{ icon: 'directions_car', label: vs.bodyClass, value: specs.bodyClass, ltr: true }]
      : []),
    ...(specs.engine ? [{ icon: 'engineering', label: vs.engine, value: specs.engine, ltr: true }] : []),
    ...(specs.displacementL
      ? [
          {
            icon: 'speed',
            label: vs.displacement,
            value: `${formatNumber(specs.displacementL)} ${vs.literUnit}`,
          },
        ]
      : []),
    ...(specs.cylinders
      ? [{ icon: 'settings', label: vs.cylinders, value: formatNumber(specs.cylinders) }]
      : []),
    ...(specs.horsepower
      ? [
          {
            icon: 'bolt',
            label: vs.horsepower,
            value: `${formatNumber(specs.horsepower)} ${vs.hpUnit}`,
          },
        ]
      : []),
    ...(specs.transmission
      ? [{ icon: 'commit', label: vs.transmission, value: specs.transmission, ltr: true }]
      : []),
    ...(specs.driveType
      ? [{ icon: 'all_inclusive', label: vs.driveType, value: specs.driveType, ltr: true }]
      : []),
    ...(specs.fuelType
      ? [{ icon: 'local_gas_station', label: vs.fuelType, value: specs.fuelType, ltr: true }]
      : []),
    ...(specs.forcedInduction
      ? [{ icon: 'air', label: vs.forcedInduction, value: specs.forcedInduction, ltr: true }]
      : []),
    ...(economyText
      ? [{ icon: 'eco', label: vs.fuelEconomy, value: economyText, ltr: true }]
      : []),
    ...(specs.co2Gpm
      ? [
          {
            icon: 'co2',
            label: vs.co2,
            value: `${formatNumber(specs.co2Gpm)} ${vs.gpmUnit}`,
          },
        ]
      : []),
    ...(specs.doors
      ? [{ icon: 'sensor_door', label: vs.doors, value: formatNumber(specs.doors) }]
      : []),
    ...(specs.plantCountry
      ? [{ icon: 'public', label: vs.plantCountry, value: specs.plantCountry, ltr: true }]
      : []),
    ...(specs.manufacturer
      ? [{ icon: 'factory', label: vs.manufacturer, value: specs.manufacturer, ltr: true }]
      : []),
  ];

  return (
    <section
      className={`rounded-lg bg-surface-card border border-line ${
        compact ? 'p-gutter-md' : 'card-elevated p-gutter-lg'
      } flex flex-col gap-gutter-md`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs pb-gutter-sm border-b border-line">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span className="w-9 h-9 rounded-md bg-surface-subtle border border-line inline-flex items-center justify-center text-brand shrink-0">
            <MaterialIcon name="precision_manufacturing" className="text-title-md" />
          </span>
          <div className="flex flex-col min-w-0">
            <h3 className="font-title text-title-md text-ink truncate">{vs.sheetTitle}</h3>
            <span className="font-label text-label-sm text-ink-muted truncate">
              <span className="bidi-ltr font-title text-ink">{headline}</span> · {sourceLabel}
            </span>
          </div>
        </div>
        {specs.vehicleId && (
          <span className="font-label text-label-sm text-brand tabular-nums shrink-0 bidi-ltr">
            ID #{specs.vehicleId}
          </span>
        )}
      </div>

      {items.length > 0 && (
        <div
          className={`grid gap-gutter-sm ${
            compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {items.map((item) => (
            <div
              key={item.label}
              className="rounded-md bg-surface-subtle border border-line/70 px-gutter-md py-gutter-sm flex items-start gap-gutter-sm min-w-0"
            >
              <MaterialIcon
                name={item.icon}
                className="text-body-md text-brand shrink-0 mt-0.5"
              />
              <div className="flex flex-col min-w-0 flex-1">
                <span className="font-label text-label-sm text-ink-muted truncate">
                  {item.label}
                </span>
                <span
                  className={`font-title text-label-lg text-ink tabular-nums break-words ${
                    item.ltr ? 'bidi-ltr text-start' : ''
                  }`}
                >
                  {item.value}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
