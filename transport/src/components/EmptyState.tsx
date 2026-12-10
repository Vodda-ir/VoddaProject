import React from 'react';
import { MaterialIcon } from './MaterialIcon';

interface EmptyStateProps {
  icon: string;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-xl text-center flex flex-col items-center justify-center gap-gutter-sm">
      <span className="w-12 h-12 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center text-brand">
        <MaterialIcon name={icon} className="text-headline-md" />
      </span>
      <h3 className="font-title text-title-md text-ink text-balance">{title}</h3>
      {description && (
        <p className="font-body text-body-md text-ink-muted max-w-md">{description}</p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-gutter-xs inline-flex items-center justify-center rounded-full bg-cta text-on-cta px-gutter-lg py-gutter-sm font-label text-label-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
