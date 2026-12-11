import React, { useRef, useState } from 'react';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { PORSCHE_CAYENNE_IMAGE } from '../constants/assets';
import { useApp } from '../context/AppContext';
import { toEnglishDigits } from '../shared/persian';

const CHASSIS_LENGTH = 6;

export function LoginScreen() {
  const { loginByChassis, navigate, t, isRtl } = useApp();

  const [chassis, setChassis] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const ltrInputWithLeadingIconCls = isRtl ? 'pr-10 pl-gutter-lg' : 'pl-10 pr-gutter-lg';

  const handleChassisChange = (raw: string) => {
    const digits = toEnglishDigits(raw).replace(/\D+/g, '').slice(0, CHASSIS_LENGTH);
    setChassis(digits);
    if (formError) setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (chassis.length !== CHASSIS_LENGTH) {
      setFormError(t.login.errChassisFormat);
      inputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const result = await loginByChassis(chassis);
      if (!result.ok) {
        setFormError(result.error ?? t.login.errChassisNotFound);
        inputRef.current?.focus();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-center px-page-margin md:px-gutter-xl py-gutter-xl relative overflow-hidden">
      <div className="relative z-10 w-full max-w-md lg:max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl lg:gap-12 items-center pt-2 lg:pt-0">
        {/* Desktop Brand Showcase Column / Mobile Compact Brand Header */}
        <header className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-start gap-gutter-md lg:gap-gutter-lg">
          <div className="w-full flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="w-11 h-11 lg:w-12 lg:h-12 rounded-full bg-surface-card border border-accent card-elevated inline-flex items-center justify-center text-brand shrink-0">
                <MaterialIcon name="directions_car" className="text-title-lg" />
              </span>
              <div className="flex flex-col text-start min-w-0">
                <span className="font-headline text-title-md lg:text-title-lg text-brand truncate">
                  {t.appShortName}
                </span>
                <span className="font-label text-label-sm text-ink-muted truncate">
                  {t.login.portalLabel}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('portal-select')}
              className="inline-flex items-center gap-1 rounded-full bg-surface-card border border-line px-gutter-md py-gutter-xs font-label text-label-sm text-ink-muted hover:text-brand hover:border-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MaterialIcon
                name={isRtl ? 'arrow_forward' : 'arrow_back'}
                className="text-body-md"
              />
              <span>{t.login.backToPortal}</span>
            </button>
          </div>

          <h2 className="hidden lg:block font-headline text-display-lg text-ink leading-tight text-balance">
            {t.login.heroHeadline}
          </h2>
          <p className="hidden lg:block font-body text-body-lg text-ink-muted max-w-xl">
            {t.login.heroSubtitle}
          </p>

          {/* Studio Automotive Preview & Corridor Visual (Desktop) */}
          <div className="hidden lg:block w-full rounded-lg overflow-hidden border border-line bg-surface-card card-elevated relative h-48">
            <SafeImage
              src={PORSCHE_CAYENNE_IMAGE}
              alt={t.login.heroImageAlt}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex flex-col justify-end p-gutter-lg text-white">
              <div className="flex items-center justify-between gap-gutter-md">
                <div className="flex flex-col">
                  <span className="font-label text-label-sm text-white/75">
                    {t.login.activeCorridor}
                  </span>
                  <span className="font-title text-title-md">{t.login.corridorRoute}</span>
                </div>
                <span className="font-label text-label-sm text-[#EAC169] tabular-nums shrink-0">
                  {t.login.checkpoints}
                </span>
              </div>
            </div>
          </div>

          <div className="hidden lg:grid grid-cols-3 gap-gutter-md w-full">
            <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-headline text-title-lg text-brand tabular-nums">
                {t.login.statStagesValue}
              </span>
              <span className="font-label text-label-sm text-ink-muted">
                {t.login.statStagesLabel}
              </span>
            </div>
            <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-headline text-title-lg text-success tabular-nums">
                {t.login.statCustomsValue}
              </span>
              <span className="font-label text-label-sm text-ink-muted">
                {t.login.statCustomsLabel}
              </span>
            </div>
            <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-headline text-title-lg text-warning tabular-nums">
                {t.login.statInstantValue}
              </span>
              <span className="font-label text-label-sm text-ink-muted">
                {t.login.statInstantLabel}
              </span>
            </div>
          </div>
        </header>

        {/* Chassis-only Tracking Card */}
        <main className="lg:col-span-6 w-full max-w-md mx-auto lg:max-w-none">
          <section className="rounded-xl bg-surface-card border border-line card-elevated p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs text-center">
              <span className="mx-auto w-12 h-12 rounded-full bg-surface-subtle border border-line inline-flex items-center justify-center text-brand">
                <MaterialIcon name="pin" className="text-title-lg" />
              </span>
              <h1 className="font-headline text-headline-md text-ink text-balance">
                {t.login.chassisTitle}
              </h1>
              <p className="font-body text-body-md text-ink-muted">{t.login.chassisSubtitle}</p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
              {formError && (
                <div
                  role="alert"
                  className="rounded-md bg-danger/12 border border-danger/40 px-gutter-md py-gutter-xs font-label text-label-sm text-danger flex items-start gap-gutter-xs"
                >
                  <MaterialIcon name="error_outline" className="text-title-md shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted text-center">
                  {t.login.chassisLabel}
                </span>
                <div className="relative flex items-center justify-center">
                  <MaterialIcon
                    name="pin"
                    className={`absolute start-3 text-ink-muted text-title-md ${chassis ? 'opacity-0' : ''}`}
                  />
                  <input
                    ref={inputRef}
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="off"
                    value={chassis}
                    onChange={(e) => handleChassisChange(e.target.value)}
                    placeholder="۱۲۳۴۵۶"
                    aria-label={t.login.chassisLabel}
                    aria-describedby="chassis-help"
                    required
                    className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-md font-headline text-title-lg text-ink text-center tracking-[0.45em] tabular-nums placeholder:text-ink-muted/40 focus:border-accent focus:outline-none"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={submitting || chassis.length !== CHASSIS_LENGTH}
                className="w-full mt-gutter-xs inline-flex items-center justify-center rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg transition-opacity duration-state-change hover:opacity-90 disabled:opacity-60"
              >
                <span>{submitting ? t.common.processing : t.login.submitChassis}</span>
                {!submitting && (
                  <MaterialIcon
                    name={isRtl ? 'arrow_back' : 'arrow_forward'}
                    className="text-title-md shrink-0"
                  />
                )}
              </button>
            </form>

            <div className="flex flex-col items-center gap-gutter-xs text-center pt-gutter-xs border-t border-line">
              <p id="chassis-help" className="font-label text-label-sm text-ink-muted">
                {t.login.chassisHelp}
              </p>
              <p className="font-label text-label-sm text-ink-muted/80">
                {t.login.chassisNoRecordHint}
              </p>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
