import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatDigits, localizeSeedText } from '../i18n/seedLocalizer';
import { TRANSLATIONS, type Language, type TranslationDict } from '../i18n/translations';
import type { CustomsStatus, UserRole } from '../types';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  isRtl: boolean;
  t: TranslationDict;
  formatNumber: (input: string | number) => string;
  localizeText: (text: string | undefined | null) => string;
  stageTitle: (stage: number) => string;
  stageShort: (stage: number) => string;
  customsLabel: (status: CustomsStatus) => string;
  roleLabel: (role: UserRole) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = 'app_language';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'fa' || saved === 'en' || saved === 'ar') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'fa';
  });

  const isRtl = language !== 'en';
  const t = TRANSLATIONS[language];

  useEffect(() => {
    const html = document.documentElement;
    html.lang = language;
    html.dir = isRtl ? 'rtl' : 'ltr';
    document.title = t.appName;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage errors
    }
  }, [isRtl, language, t.appName]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
  }, []);

  const formatNumber = useCallback(
    (input: string | number) => formatDigits(input, language),
    [language]
  );

  const localizeText = useCallback(
    (text: string | undefined | null) => localizeSeedText(text, language),
    [language]
  );

  const stageTitle = useCallback(
    (stage: number) => t.stages[stage] ?? `${formatDigits(stage, language)}`,
    [language, t.stages]
  );

  const stageShort = useCallback(
    (stage: number) => t.stageShort[stage] ?? `${formatDigits(stage, language)}`,
    [language, t.stageShort]
  );

  const customsLabel = useCallback(
    (status: CustomsStatus) => t.customs[status] ?? status,
    [t.customs]
  );

  const roleLabel = useCallback(
    (role: UserRole) => t.roles[role] ?? role,
    [t.roles]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      isRtl,
      t,
      formatNumber,
      localizeText,
      stageTitle,
      stageShort,
      customsLabel,
      roleLabel,
    }),
    [
      customsLabel,
      formatNumber,
      isRtl,
      language,
      localizeText,
      roleLabel,
      setLanguage,
      stageShort,
      stageTitle,
      t,
    ]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
