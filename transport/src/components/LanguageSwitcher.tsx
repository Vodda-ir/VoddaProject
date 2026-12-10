import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import type { Language } from '../i18n/translations';

interface LanguageSwitcherProps {
  compact?: boolean;
  vertical?: boolean;
  fullWidth?: boolean;
  className?: string;
}

const LANG_OPTIONS: Array<{ code: Language; short: string; label: string }> = [
  { code: 'fa', short: 'فا', label: 'فارسی' },
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'ar', short: 'ع', label: 'العربية' },
];

export function LanguageSwitcher({
  compact = false,
  vertical = false,
  fullWidth = false,
  className = '',
}: LanguageSwitcherProps) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t.common.selectLanguage}
      className={`inline-flex ${
        vertical ? 'flex-col w-full' : 'items-center'
      } rounded-xl bg-surface-muted border border-border-subtle p-0.5 gap-0.5 ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {LANG_OPTIONS.map((opt) => {
        const active = language === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLanguage(opt.code)}
            aria-pressed={active}
            title={opt.label}
            className={`${
              fullWidth || vertical ? 'w-full justify-center' : ''
            } inline-flex items-center gap-1 rounded-lg transition-all cursor-pointer font-label ${
              vertical
                ? 'h-8 px-1 text-[11px]'
                : compact
                  ? 'px-2 py-1 text-[11px]'
                  : 'px-2.5 py-1.5 text-label-sm'
            } ${
              active
                ? 'bg-accent text-on-accent shadow-xs'
                : 'text-ink-muted hover:text-ink hover:bg-surface-card/70'
            }`}
          >
            <span>{compact || vertical ? opt.short : opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
