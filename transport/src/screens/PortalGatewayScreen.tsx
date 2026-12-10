import React from 'react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { LEXUS_LX600_IMAGE, PORSCHE_CAYENNE_IMAGE } from '../constants/assets';
import { useApp } from '../context/AppContext';

export function PortalGatewayScreen() {
  const { navigate, t, isRtl, theme, toggleTheme } = useApp();

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-center px-page-margin md:px-gutter-xl py-gutter-xl">
      <div className="w-full max-w-5xl mx-auto flex flex-col gap-gutter-xl">
        {/* Clean Brand Header */}
        <header className="flex flex-col items-center text-center gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="w-11 h-11 rounded-full bg-surface-card border border-accent card-elevated inline-flex items-center justify-center text-brand shrink-0">
              <MaterialIcon name="directions_car" className="text-title-lg" />
            </span>
            <span className="font-headline text-title-lg lg:text-headline-md text-brand">
              {t.appName}
            </span>
          </div>

          <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-ink text-balance max-w-2xl">
            {t.portalGateway.title}
          </h1>
          <p className="font-body text-body-md lg:text-body-lg text-ink-muted max-w-2xl">
            {t.portalGateway.subtitle}
          </p>
          <div className="flex items-center gap-2 font-label text-label-sm text-brand">
            <span>{t.portalGateway.corridorLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="text-ink-muted">{t.portalGateway.corridorRoute}</span>
          </div>
        </header>

        {/* Two Separated Portal Entry Cards */}
        <main className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
          {/* Customer Portal Card */}
          <section className="rounded-xl bg-surface-card border border-accent card-elevated overflow-hidden flex flex-col justify-between">
            <div className="relative h-44 w-full overflow-hidden">
              <SafeImage
                src={PORSCHE_CAYENNE_IMAGE}
                alt={t.portalGateway.heroImageAlt}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex items-end p-gutter-lg text-white">
                <div className="flex items-center gap-gutter-sm">
                  <span className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xs inline-flex items-center justify-center shrink-0">
                    <MaterialIcon name="person" className="text-title-md text-[#EAC169]" />
                  </span>
                  <div className="flex flex-col">
                    <h2 className="font-headline text-title-lg text-white">
                      {t.portalGateway.customerTitle}
                    </h2>
                    <span className="font-label text-label-sm text-white/80">
                      {t.portalGateway.customerSubtitle}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-gutter-lg lg:p-gutter-xl flex-1 flex flex-col justify-between gap-gutter-lg">
              <ul className="flex flex-col gap-gutter-sm">
                {t.portalGateway.customerFeatures.map((feat) => (
                  <li key={feat} className="flex items-start gap-gutter-sm">
                    <MaterialIcon
                      name="check_circle"
                      className="text-title-md text-brand shrink-0 mt-0.5"
                    />
                    <span className="font-body text-body-md text-ink-muted">{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => navigate('login')}
                className="w-full inline-flex items-center justify-center gap-gutter-xs rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <span>{t.portalGateway.customerBtn}</span>
                <MaterialIcon
                  name={isRtl ? 'arrow_back' : 'arrow_forward'}
                  className="text-title-md shrink-0"
                />
              </button>
            </div>
          </section>

          {/* Management & Operations Portal Card */}
          <section className="rounded-xl bg-surface-card border border-line card-elevated overflow-hidden flex flex-col justify-between hover:border-accent transition-colors">
            <div className="relative h-44 w-full overflow-hidden">
              <SafeImage
                src={LEXUS_LX600_IMAGE}
                alt={t.adminLogin.heroImageAlt}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-end p-gutter-lg text-white">
                <div className="flex items-center gap-gutter-sm">
                  <span className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xs inline-flex items-center justify-center shrink-0">
                    <MaterialIcon
                      name="admin_panel_settings"
                      className="text-title-md text-[#EAC169]"
                    />
                  </span>
                  <div className="flex flex-col">
                    <h2 className="font-headline text-title-lg text-white">
                      {t.portalGateway.adminTitle}
                    </h2>
                    <span className="font-label text-label-sm text-white/80">
                      {t.portalGateway.adminSubtitle}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-gutter-lg lg:p-gutter-xl flex-1 flex flex-col justify-between gap-gutter-lg">
              <ul className="flex flex-col gap-gutter-sm">
                {t.portalGateway.adminFeatures.map((feat) => (
                  <li key={feat} className="flex items-start gap-gutter-sm">
                    <MaterialIcon
                      name="verified_user"
                      className="text-title-md text-brand shrink-0 mt-0.5"
                    />
                    <span className="font-body text-body-md text-ink-muted">{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => navigate('admin-login')}
                className="w-full inline-flex items-center justify-center gap-gutter-xs rounded-full bg-surface-subtle border border-accent text-brand py-gutter-md px-gutter-xl font-label text-label-lg hover:bg-cta hover:text-on-cta transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{t.portalGateway.adminBtn}</span>
                <MaterialIcon
                  name={isRtl ? 'arrow_back' : 'arrow_forward'}
                  className="text-title-md shrink-0"
                />
              </button>
            </div>
          </section>
        </main>

        <footer className="flex flex-col items-center gap-gutter-sm text-center">
          <div className="flex items-center gap-gutter-sm">
            <LanguageSwitcher compact />
            <span aria-hidden="true" className="w-px h-5 bg-line" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.common.switchToLight : t.common.switchToDark}
              title={theme === 'dark' ? t.common.lightMode : t.common.darkMode}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface-card border border-line text-brand hover:border-accent transition-colors cursor-pointer"
            >
              <MaterialIcon
                name={theme === 'dark' ? 'light_mode' : 'dark_mode'}
                className="text-title-md"
              />
            </button>
          </div>
          <p className="font-label text-label-sm text-ink-muted">{t.portalGateway.footerNote}</p>
        </footer>
      </div>
    </div>
  );
}
