import React from 'react';
import { useApp } from '../context/AppContext';
import { MaterialIcon } from './MaterialIcon';

interface PageHeaderProps {
  title: string;
  kicker?: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  kicker,
  onBack,
  backLabel,
  actions,
}: PageHeaderProps) {
  const { isRtl, t } = useApp();
  const resolvedBackLabel = backLabel ?? t.common.back;

  return (
    <header className="flex items-center justify-between gap-gutter-md px-page-margin lg:px-0 pt-gutter-xl pb-gutter-md">
      <div className="flex items-center gap-gutter-sm min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={resolvedBackLabel}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-card border border-line text-ink hover:border-accent transition-colors shrink-0"
          >
            <MaterialIcon name={isRtl ? 'arrow_forward' : 'arrow_back'} className="text-title-md" />
          </button>
        )}
        <div className="flex flex-col min-w-0">
          {kicker && (
            <span className="font-label text-label-sm text-brand truncate">{kicker}</span>
          )}
          <h1 className="font-headline text-title-lg lg:text-headline-md text-ink truncate text-balance">
            {title}
          </h1>
        </div>
      </div>

      {actions && (
        <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}

