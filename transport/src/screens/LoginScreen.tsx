import React, { useState } from 'react';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { Modal } from '../components/Modal';
import { UserAvatar } from '../components/UserAvatar';
import { PORSCHE_CAYENNE_IMAGE } from '../constants/assets';
import { useApp } from '../context/AppContext';

export function LoginScreen() {
  const {
    demoAccounts,
    loginWithCredentials,
    loginDemoCustomer,
    registerCustomer,
    acceptInvite,
    requestPasswordReset,
    navigate,
    t,
    isRtl,
    formatNumber,
  } = useApp();

  const [mode, setMode] = useState<'login' | 'register' | 'invite'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showForgotModal, setShowForgotModal] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);

  const ltrInputWithLeadingIconCls = isRtl ? 'pr-10 pl-gutter-lg' : 'pl-10 pr-gutter-lg';

  const switchMode = (nextMode: 'login' | 'register' | 'invite') => {
    setMode(nextMode);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email.trim() || !email.includes('@')) {
      setFormError(t.login.errInvalidEmail);
      return;
    }
    if (password.length < 6) {
      setFormError(t.login.errPasswordLength);
      return;
    }
    if (mode === 'register' && !name.trim()) {
      setFormError(t.login.errNameRequired);
      return;
    }
    if (mode === 'invite' && !inviteCode.trim()) {
      setFormError(t.login.errInviteRequired);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithCredentials(email, password, 'customer');
      } else if (mode === 'invite') {
        await acceptInvite(
          {
            email: email.trim(),
            inviteCode: inviteCode.trim(),
            newPassword: password,
          },
          'customer'
        );
      } else {
        await registerCustomer({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    if (!recoveryEmail.trim() || !recoveryEmail.includes('@')) {
      setRecoveryError(t.login.errRecoveryEmail);
      return;
    }
    setSendingReset(true);
    try {
      const ok = await requestPasswordReset(recoveryEmail.trim());
      if (ok) {
        setShowForgotModal(false);
        setRecoveryEmail('');
      }
    } finally {
      setSendingReset(false);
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

        {/* Login / Register / Invite Card */}
        <main className="lg:col-span-6 w-full max-w-md mx-auto lg:max-w-none">
          <section className="rounded-xl bg-surface-card border border-line card-elevated p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs text-center">
              <h1 className="font-headline text-headline-md text-ink text-balance">
                {mode === 'login'
                  ? t.login.titleLogin
                  : mode === 'invite'
                    ? t.login.titleInvite
                    : t.login.titleRegister}
              </h1>
              <p className="font-body text-body-md text-ink-muted">{t.login.subtitle}</p>
            </div>

            <div className="grid grid-cols-3 gap-gutter-xs p-1 rounded-full bg-surface-subtle border border-line">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`rounded-full py-gutter-xs px-gutter-sm font-label text-label-sm transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-cta text-on-cta'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {t.login.tabLogin}
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`rounded-full py-gutter-xs px-gutter-sm font-label text-label-sm transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-cta text-on-cta'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {t.login.tabRegister}
              </button>
              <button
                type="button"
                onClick={() => switchMode('invite')}
                className={`rounded-full py-gutter-xs px-gutter-sm font-label text-label-sm transition-colors whitespace-nowrap ${
                  mode === 'invite'
                    ? 'bg-cta text-on-cta'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {t.login.tabInvite}
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-gutter-md">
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

              {mode === 'register' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-ink-muted">
                      {t.login.fullNameLabel}
                    </span>
                    <div className="relative flex items-center">
                      <MaterialIcon
                        name="person"
                        className="absolute start-3 text-ink-muted text-title-md"
                      />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t.login.fullNamePlaceholder}
                        required
                        className="w-full rounded-md bg-surface-subtle border border-line ps-10 pe-gutter-lg py-gutter-md font-body text-body-md text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                      />
                    </div>
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-ink-muted">
                      {t.login.phoneLabel}
                    </span>
                    <div className="relative flex items-center">
                      <MaterialIcon
                        name="call"
                        className="absolute start-3 text-ink-muted text-title-md"
                      />
                      <input
                        type="tel"
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09120000000"
                        className={`w-full rounded-md bg-surface-subtle border border-line ${ltrInputWithLeadingIconCls} py-gutter-md font-body text-body-md text-ink text-left tabular-nums placeholder:text-ink-muted/70 focus:border-accent focus:outline-none`}
                      />
                    </div>
                  </label>
                </div>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted">
                  {t.login.emailLabel}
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
                    placeholder="name@example.com"
                    required
                    className={`w-full rounded-md bg-surface-subtle border border-line ${ltrInputWithLeadingIconCls} py-gutter-md font-body text-body-md text-ink text-left placeholder:text-ink-muted/70 focus:border-accent focus:outline-none`}
                  />
                </div>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted">
                  {mode === 'invite' ? t.login.newPasswordInviteLabel : t.login.passwordLabel}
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
                    : mode === 'login'
                      ? t.login.submitLogin
                      : mode === 'invite'
                        ? t.login.submitInvite
                        : t.login.submitRegister}
                </span>
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-gutter-md">
              <span className="flex-1 h-px bg-line" />
              <span className="font-label text-label-sm text-ink-muted">{t.login.quickAccess}</span>
              <span className="flex-1 h-px bg-line" />
            </div>

            {/* Test Customer Cards + Admin Shortcut */}
            <div className="flex flex-col gap-gutter-sm">
              {demoAccounts.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                  {demoAccounts.slice(0, 4).map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => void loginDemoCustomer(acc.email)}
                      className="flex items-center gap-gutter-sm rounded-lg bg-surface-subtle border border-line px-gutter-md py-gutter-sm text-start hover:border-accent transition-colors"
                    >
                      <UserAvatar src={acc.avatarUrl} name={acc.name} size="sm" />
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-sm text-ink truncate">
                          {acc.name}
                        </span>
                        <span className="font-label text-label-sm text-brand tabular-nums">
                          {t.login.demoOrderLogin(formatNumber(acc.ordersCount))}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void loginDemoCustomer()}
                  className="inline-flex items-center justify-center gap-gutter-xs rounded-full bg-surface-subtle border border-line text-ink py-gutter-sm px-gutter-md font-label text-label-sm transition-colors hover:border-accent whitespace-nowrap"
                >
                  <MaterialIcon name="account_circle" className="text-title-md text-brand shrink-0" />
                  <span>{t.login.demoCustomerFallback}</span>
                </button>
              )}
            </div>

            <div className="flex flex-col items-center gap-gutter-xs text-center pt-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  setRecoveryEmail(email);
                  setRecoveryError(null);
                  setShowForgotModal(true);
                }}
                className="font-label text-label-sm text-brand hover:underline"
              >
                {t.login.forgotPassword}
              </button>
              <p className="font-label text-label-sm text-ink-muted">{t.login.inviteHint}</p>
            </div>
          </section>
        </main>
      </div>

      <Modal
        open={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        title={t.login.forgotModalTitle}
        subtitle={t.login.forgotModalSubtitle}
        icon="lock_reset"
        disableClose={sendingReset}
      >
        <form onSubmit={handleForgotSubmit} noValidate className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md text-ink-muted">{t.login.forgotModalDesc}</p>
          {recoveryError && (
            <div
              role="alert"
              className="rounded-md bg-danger/12 border border-danger/40 px-gutter-md py-gutter-xs font-label text-label-sm text-danger"
            >
              {recoveryError}
            </div>
          )}
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.login.accountEmailLabel}
            </span>
            <input
              type="email"
              dir="ltr"
              value={recoveryEmail}
              onChange={(e) => setRecoveryEmail(e.target.value)}
              placeholder="name@example.com"
              required
              autoFocus
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left focus:border-accent focus:outline-none"
            />
          </label>
          <div className="flex items-center gap-gutter-sm pt-gutter-xs">
            <button
              type="submit"
              disabled={sendingReset}
              className="flex-1 rounded-full bg-cta text-on-cta py-gutter-sm px-gutter-lg font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-60 whitespace-nowrap"
            >
              {sendingReset ? t.common.submitting : t.login.submitRequest}
            </button>
            <button
              type="button"
              disabled={sendingReset}
              onClick={() => setShowForgotModal(false)}
              className="rounded-full bg-surface-elevated border border-line text-ink py-gutter-sm px-gutter-lg font-label text-label-sm hover:border-accent transition-colors whitespace-nowrap"
            >
              {t.common.cancel}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

