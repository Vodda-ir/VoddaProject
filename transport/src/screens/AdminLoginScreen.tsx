import React, { useState } from 'react';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { LEXUS_LX600_IMAGE } from '../constants/assets';
import { useApp } from '../context/AppContext';

export function AdminLoginScreen() {
  const {
    authStatus,
    isAuthenticated,
    userRole,
    claimOrLoginAdmin,
    loginWithCredentials,
    acceptInvite,
    navigate,
    t,
    isRtl,
  } = useApp();

  const isFirstRunSetup = !authStatus.hasEnvAdminCode && !authStatus.adminClaimed;

  const [mode, setMode] = useState<'master' | 'staff' | 'invite'>('master');
  const [masterPassword, setMasterPassword] = useState('');
  const [confirmMasterPassword, setConfirmMasterPassword] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const ltrInputWithLeadingIconCls = isRtl ? 'pr-10 pl-gutter-lg' : 'pl-10 pr-gutter-lg';

  const switchMode = (nextMode: 'master' | 'staff' | 'invite') => {
    setMode(nextMode);
    setFormError(null);
  };

  const handleMasterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (masterPassword.length < 6) {
      setFormError(t.adminAuth.errPasswordLength);
      return;
    }
    if (isFirstRunSetup && masterPassword !== confirmMasterPassword) {
      setFormError(t.adminAuth.errPasswordMismatch);
      return;
    }
    setSubmitting(true);
    try {
      await claimOrLoginAdmin(masterPassword);
      setMasterPassword('');
      setConfirmMasterPassword('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t.adminAuth.errAuthFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!email.trim() || !email.includes('@')) {
      setFormError(t.adminLogin.errInvalidEmail);
      return;
    }
    if (password.length < 6) {
      setFormError(t.adminLogin.errPasswordLength);
      return;
    }
    if (mode === 'invite' && !inviteCode.trim()) {
      setFormError(t.adminLogin.errInviteRequired);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'staff') {
        await loginWithCredentials(email, password, 'admin');
      } else {
        await acceptInvite(
          {
            email: email.trim(),
            inviteCode: inviteCode.trim(),
            newPassword: password,
          },
          'admin'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-center px-page-margin md:px-gutter-xl py-gutter-xl relative overflow-hidden">
      <div className="relative z-10 w-full max-w-md lg:max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl lg:gap-12 items-center pt-2 lg:pt-0">
        {/* Operations Portal Showcase Column */}
        <header className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-start gap-gutter-md lg:gap-gutter-lg">
          <div className="w-full flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="w-11 h-11 lg:w-12 lg:h-12 rounded-full bg-surface-card border border-accent card-elevated inline-flex items-center justify-center text-brand shrink-0">
                <MaterialIcon name="admin_panel_settings" className="text-title-lg" />
              </span>
              <div className="flex flex-col text-start min-w-0">
                <span className="font-headline text-title-md lg:text-title-lg text-brand truncate">
                  {t.appShortName}
                </span>
                <span className="font-label text-label-sm text-ink-muted truncate">
                  {t.adminLogin.portalLabel}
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
              <span>{t.adminLogin.backToPortal}</span>
            </button>
          </div>

          <h2 className="hidden lg:block font-headline text-display-lg text-ink leading-tight text-balance">
            {t.adminLogin.heroHeadline}
          </h2>
          <p className="hidden lg:block font-body text-body-lg text-ink-muted max-w-xl">
            {t.adminLogin.heroSubtitle}
          </p>

          <div className="hidden lg:block w-full rounded-lg overflow-hidden border border-line bg-surface-card card-elevated relative h-48">
            <SafeImage
              src={LEXUS_LX600_IMAGE}
              alt={t.adminLogin.heroImageAlt}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex flex-col justify-end p-gutter-lg text-white">
              <span className="font-label text-label-sm text-white/75">
                {t.adminLogin.rolesLabel}
              </span>
              <span className="font-title text-title-md">{t.adminLogin.rolesSummary}</span>
            </div>
          </div>
        </header>

        {/* Admin & Operations Auth Card */}
        <main className="lg:col-span-6 w-full max-w-md mx-auto lg:max-w-none">
          <section className="rounded-xl bg-surface-card border border-accent card-elevated p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs text-center">
              <h1 className="font-headline text-headline-md text-ink text-balance">
                {mode === 'master'
                  ? isFirstRunSetup
                    ? t.adminAuth.setupTitle
                    : t.adminLogin.titleMaster
                  : mode === 'invite'
                    ? t.adminLogin.titleInvite
                    : t.adminLogin.titleStaff}
              </h1>
              <p className="font-body text-body-md text-ink-muted">{t.adminLogin.subtitle}</p>
            </div>

            {isAuthenticated && userRole === 'customer' && (
              <div
                role="status"
                className="rounded-md bg-warning/12 border border-warning/35 px-gutter-md py-gutter-xs font-label text-label-sm text-warning text-center"
              >
                {t.adminLogin.customerSessionNote}
              </div>
            )}

            <div className="grid grid-cols-3 gap-gutter-xs p-1 rounded-full bg-surface-subtle border border-line">
              <button
                type="button"
                onClick={() => switchMode('master')}
                className={`rounded-full py-gutter-xs px-gutter-sm font-label text-label-sm transition-colors whitespace-nowrap ${
                  mode === 'master' ? 'bg-cta text-on-cta' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {t.adminLogin.tabMaster}
              </button>
              <button
                type="button"
                onClick={() => switchMode('staff')}
                className={`rounded-full py-gutter-xs px-gutter-sm font-label text-label-sm transition-colors whitespace-nowrap ${
                  mode === 'staff' ? 'bg-cta text-on-cta' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {t.adminLogin.tabStaff}
              </button>
              <button
                type="button"
                onClick={() => switchMode('invite')}
                className={`rounded-full py-gutter-xs px-gutter-sm font-label text-label-sm transition-colors whitespace-nowrap ${
                  mode === 'invite' ? 'bg-cta text-on-cta' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {t.adminLogin.tabInvite}
              </button>
            </div>

            {mode === 'master' ? (
              <form onSubmit={handleMasterSubmit} noValidate className="flex flex-col gap-gutter-md">
                <p className="font-body text-body-md text-ink-muted">
                  {authStatus.hasEnvAdminCode
                    ? t.adminAuth.envCodePrompt
                    : isFirstRunSetup
                      ? t.adminAuth.firstRunPrompt
                      : t.adminAuth.loginPrompt}
                </p>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-md bg-danger/12 border border-danger/40 px-gutter-md py-gutter-xs font-label text-label-sm text-danger flex items-center gap-gutter-xs"
                  >
                    <MaterialIcon name="error_outline" className="text-title-md shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-ink-muted">
                    {isFirstRunSetup ? t.adminAuth.newPassLabel : t.adminAuth.passOrCodeLabel}
                  </span>
                  <div className="relative flex items-center">
                    <MaterialIcon
                      name="key"
                      className="absolute start-3 text-ink-muted text-title-md"
                    />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      value={masterPassword}
                      onChange={(e) => setMasterPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      minLength={6}
                      className="w-full rounded-md bg-surface-subtle border border-line px-10 py-gutter-md font-body text-body-md text-ink text-left placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
                      className="absolute end-3 text-ink-muted hover:text-ink transition-colors"
                    >
                      <MaterialIcon
                        name={showPassword ? 'visibility_off' : 'visibility'}
                        className="text-title-md"
                      />
                    </button>
                  </div>
                </label>

                {isFirstRunSetup && (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-ink-muted">
                      {t.adminAuth.confirmPassLabel}
                    </span>
                    <div className="relative flex items-center">
                      <MaterialIcon
                        name="lock"
                        className="absolute start-3 text-ink-muted text-title-md"
                      />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        value={confirmMasterPassword}
                        onChange={(e) => setConfirmMasterPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={6}
                        className={`w-full rounded-md bg-surface-subtle border border-line ${ltrInputWithLeadingIconCls} py-gutter-md font-body text-body-md text-ink text-left placeholder:text-ink-muted/70 focus:border-accent focus:outline-none`}
                      />
                    </div>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-gutter-xs inline-flex items-center justify-center rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg transition-opacity duration-state-change hover:opacity-90 disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? t.common.checking
                      : isFirstRunSetup
                        ? t.adminAuth.submitSetup
                        : t.adminAuth.submitLogin}
                  </span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleStaffSubmit} noValidate className="flex flex-col gap-gutter-md">
                {formError && (
                  <div
                    role="alert"
                    className="rounded-md bg-danger/12 border border-danger/40 px-gutter-md py-gutter-xs font-label text-label-sm text-danger flex items-center gap-gutter-xs"
                  >
                    <MaterialIcon name="error_outline" className="text-title-md shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {mode === 'invite' && (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-ink-muted">
                      {t.login.inviteCodeLabel}
                    </span>
                    <div className="relative flex items-center">
                      <MaterialIcon
                        name="vpn_key"
                        className="absolute start-3 text-ink-muted text-title-md"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder="A1B2C3D4E5F6"
                        required
                        className={`w-full rounded-md bg-surface-subtle border border-line ${ltrInputWithLeadingIconCls} py-gutter-md font-body text-body-md text-ink text-left tabular-nums placeholder:text-ink-muted/70 focus:border-accent focus:outline-none`}
                      />
                    </div>
                  </label>
                )}

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminLogin.staffEmailLabel}
                  </span>
                  <div className="relative flex items-center">
                    <MaterialIcon
                      name="mail"
                      className="absolute start-3 text-ink-muted text-title-md"
                    />
                    <input
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="staff@company.ir"
                      required
                      className={`w-full rounded-md bg-surface-subtle border border-line ${ltrInputWithLeadingIconCls} py-gutter-md font-body text-body-md text-ink text-left placeholder:text-ink-muted/70 focus:border-accent focus:outline-none`}
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-ink-muted">
                    {mode === 'invite'
                      ? t.login.newPasswordInviteLabel
                      : t.adminLogin.staffPasswordLabel}
                  </span>
                  <div className="relative flex items-center">
                    <MaterialIcon
                      name="lock"
                      className="absolute start-3 text-ink-muted text-title-md"
                    />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      minLength={6}
                      className="w-full rounded-md bg-surface-subtle border border-line px-10 py-gutter-md font-body text-body-md text-ink text-left placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
                      className="absolute end-3 text-ink-muted hover:text-ink transition-colors"
                    >
                      <MaterialIcon
                        name={showPassword ? 'visibility_off' : 'visibility'}
                        className="text-title-md"
                      />
                    </button>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-gutter-xs inline-flex items-center justify-center rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg transition-opacity duration-state-change hover:opacity-90 disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? t.common.processing
                      : mode === 'invite'
                        ? t.adminLogin.submitInvite
                        : t.adminLogin.submitStaffLogin}
                  </span>
                </button>
              </form>
            )}

            <p className="font-label text-label-sm text-ink-muted text-center">
              {t.adminLogin.inviteHint}
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
