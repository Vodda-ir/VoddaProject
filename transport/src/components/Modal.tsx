import React, { useEffect, useId } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { MaterialIcon } from './MaterialIcon';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: string;
  iconTone?: 'brand' | 'danger' | 'warning';
  accentBorder?: boolean;
  disableClose?: boolean;
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  iconTone = 'brand',
  accentBorder = false,
  disableClose = false,
  children,
}: ModalProps) {
  const titleId = useId();
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableClose) {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, disableClose]);

  if (!open) return null;

  const iconCls =
    iconTone === 'danger'
      ? 'bg-danger/12 text-danger border-danger/30'
      : iconTone === 'warning'
        ? 'bg-warning/12 text-warning border-warning/30'
        : 'bg-surface-elevated text-brand border-line';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !disableClose) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-page-margin"
    >
      <div
        className={`w-full max-w-md rounded-lg bg-surface-card border p-gutter-xl flex flex-col gap-gutter-md shadow-2xl ${
          accentBorder ? 'border-accent' : 'border-line'
        }`}
      >
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            {icon && (
              <span
                className={`w-10 h-10 rounded-full border inline-flex items-center justify-center shrink-0 ${iconCls}`}
              >
                <MaterialIcon name={icon} className="text-title-md" />
              </span>
            )}
            <div className="flex flex-col min-w-0">
              <h2 id={titleId} className="font-title text-title-md text-ink">
                {title}
              </h2>
              {subtitle && (
                <p className="font-label text-label-sm text-ink-muted">{subtitle}</p>
              )}
            </div>
          </div>

          {!disableClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.closeModal}
              className="w-9 h-9 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center text-ink-muted hover:text-ink hover:border-accent transition-colors shrink-0"
            >
              <MaterialIcon name="close" className="text-title-md" />
            </button>
          )}
        </div>

        {children}
      </div>
    </div>
  );
}
