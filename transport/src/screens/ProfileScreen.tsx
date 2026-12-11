import React, { useState } from 'react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { MaterialIcon } from '../components/MaterialIcon';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { UserAvatar } from '../components/UserAvatar';
import { AVATAR_PRESETS } from '../constants/assets';
import { useApp } from '../context/AppContext';

export function ProfileScreen() {
  const {
    authUser,
    currentUserName,
    currentUserEmail,
    currentUserPhone,
    chassisScope,
    orders,
    baleConnected,
    isMutating,
    toggleBaleConnection,
    updateProfileAvatar,
    changePassword,
    logout,
    goBack,
    navigate,
    theme,
    toggleTheme,
    t,
    isRtl,
    formatNumber,
    roleLabel,
  } = useApp();

  const isChassisSession = Boolean(chassisScope);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passError, setPassError] = useState<string | null>(null);
  const [savingPass, setSavingPass] = useState(false);

  const activeCount = orders.filter((o) => o.currentStage < 6).length;
  const totalDocs = orders.reduce((acc, o) => acc + o.documents.length, 0);
  const expectedDocs = Math.max(1, orders.length * 2);
  const docsPct = orders.length > 0 ? Math.min(100, Math.round((totalDocs / expectedDocs) * 100)) : 0;

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    if (newPass.length < 6 || newPass !== confirmPass) {
      setPassError(t.profile.errPassInvalid);
      return;
    }
    setSavingPass(true);
    try {
      const ok = await changePassword(newPass);
      if (ok) {
        setShowPasswordModal(false);
        setNewPass('');
        setConfirmPass('');
      }
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.profile.title}
        kicker={t.profile.kicker}
        onBack={goBack}
        actions={
          <button
            type="button"
            onClick={() => navigate('support')}
            aria-label={t.nav.supportShort}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-card border border-line text-ink hover:border-accent transition-colors"
          >
            <MaterialIcon name="support_agent" className="text-title-md" />
          </button>
        }
      />

      <main className="px-page-margin lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg flex-1 items-start">
        <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
          {/* User Info & Portrait Picker Card */}
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              {isChassisSession ? (
                <span className="w-12 h-12 rounded-full bg-surface-subtle border border-accent inline-flex items-center justify-center text-brand shrink-0">
                  <MaterialIcon name="directions_car" className="text-title-lg" />
                </span>
              ) : (
                <UserAvatar src={authUser?.avatarUrl} name={currentUserName} size="xl" />
              )}
              <div className="flex flex-col gap-gutter-xs min-w-0">
                <div className="flex items-center gap-gutter-xs flex-wrap">
                  <h2 className="font-title text-title-md text-ink">{currentUserName}</h2>
                  {authUser?.role && (
                    <span className="font-label text-label-sm text-brand">
                      · {roleLabel(authUser.role)}
                    </span>
                  )}
                </div>
                {isChassisSession && chassisScope ? (
                  <span className="bidi-ltr font-label text-label-sm text-brand tabular-nums text-start">
                    {t.profile.chassisCodeLabel}: {formatNumber(chassisScope.chassisCode)}
                  </span>
                ) : (
                  <span className="bidi-ltr font-label text-label-sm text-ink-muted text-start truncate">
                    {currentUserEmail}
                  </span>
                )}
                {!isChassisSession && (
                  <span className="bidi-ltr font-label text-label-sm text-ink-muted tabular-nums text-start">
                    {currentUserPhone ? formatNumber(currentUserPhone) : t.profile.noPhone}
                  </span>
                )}
              </div>
            </div>

            {!isChassisSession && (
              <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-line flex-wrap">
                <span className="font-label text-label-sm text-ink-muted">
                  {t.profile.selectAvatar}
                </span>
                <div className="flex items-center gap-gutter-xs">
                  {AVATAR_PRESETS.map((preset, idx) => {
                    const selected = authUser?.avatarUrl === preset.url;
                    const avatarLabel = t.cars.avatarPrefix(formatNumber(idx + 1));
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        disabled={isMutating}
                        onClick={() => void updateProfileAvatar(preset.url)}
                        aria-label={avatarLabel}
                        className={`rounded-full p-0.5 border-2 transition-colors ${
                          selected ? 'border-accent' : 'border-transparent hover:border-line-strong'
                        }`}
                      >
                        <UserAvatar src={preset.url} name={avatarLabel} size="sm" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isChassisSession && chassisScope && (
              <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-line">
                <div className="rounded-md bg-surface-subtle border border-line px-gutter-md py-gutter-xs flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.profile.orderCodeLabel}
                  </span>
                  <span className="bidi-ltr font-label text-label-sm text-ink tabular-nums">
                    {chassisScope.orderId}
                  </span>
                </div>
                <div className="rounded-md bg-surface-subtle border border-line px-gutter-md py-gutter-xs flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.profile.chassisCodeLabel}
                  </span>
                  <span className="bidi-ltr font-label text-label-sm text-ink tabular-nums">
                    {formatNumber(chassisScope.chassisCode)}
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Account Activity Stats */}
          <section className="grid grid-cols-3 gap-gutter-sm text-center">
            <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-headline text-title-lg text-brand tabular-nums">
                {formatNumber(orders.length)}
              </span>
              <span className="font-label text-label-sm text-ink-muted">
                {t.profile.totalOrders}
              </span>
            </div>
            <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-headline text-title-lg text-warning tabular-nums">
                {formatNumber(activeCount)}
              </span>
              <span className="font-label text-label-sm text-ink-muted">
                {t.profile.inProgress}
              </span>
            </div>
            <div className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-headline text-title-lg text-success tabular-nums">
                {formatNumber(docsPct)}{isRtl ? '٪' : '%'}
              </span>
              <span className="font-label text-label-sm text-ink-muted">
                {t.profile.docsCompletion}
              </span>
            </div>
          </section>

          {/* Change Password & Logout */}
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-ink">{t.profile.accountSecurity}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              {!isChassisSession && (
                <button
                  type="button"
                  onClick={() => {
                    setPassError(null);
                    setShowPasswordModal(true);
                  }}
                  className="w-full rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  <span>{t.profile.changePassword}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full inline-flex items-center justify-center rounded-full bg-danger text-on-danger py-gutter-md px-gutter-xl font-label text-label-lg transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <span>{t.common.logout}</span>
              </button>
            </div>
          </section>
        </div>

        <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
          {/* Bale Bot Integration */}
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-md text-ink">{t.profile.baleTitle}</h2>
                <span className="font-label text-label-sm text-ink-muted">
                  {t.profile.baleDesc}
                </span>
              </div>
              <span
                className={`font-label text-label-sm shrink-0 whitespace-nowrap ${
                  baleConnected ? 'text-success' : 'text-warning'
                }`}
              >
                {baleConnected ? t.common.connected : t.common.inactive}
              </span>
            </div>
            <button
              type="button"
              disabled={isMutating}
              onClick={() => void toggleBaleConnection()}
              className="w-full rounded-full bg-surface-subtle border border-line text-ink py-gutter-sm px-gutter-lg font-label text-label-lg hover:border-accent transition-colors duration-state-change disabled:opacity-60"
            >
              <span>
                {isMutating
                  ? t.common.updating
                  : baleConnected
                    ? t.profile.disconnectBale
                    : t.profile.connectBale}
              </span>
            </button>
          </section>

          {/* Language Selection Card */}
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex items-center justify-between gap-gutter-md flex-wrap">
            <div className="flex items-center gap-gutter-sm">
              <MaterialIcon name="translate" className="text-title-md text-brand shrink-0" />
              <span className="font-title text-title-md text-ink">{t.common.selectLanguage}</span>
            </div>
            <LanguageSwitcher />
          </section>

          {/* Quick Links */}
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate('support')}
              className="w-full flex items-center justify-between py-gutter-xs border-b border-line text-start"
            >
              <span className="font-body text-body-md text-ink">
                {t.profile.supportQuickLink}
              </span>
              <MaterialIcon
                name={isRtl ? 'arrow_back' : 'arrow_forward'}
                className="text-body-md text-ink-muted"
              />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center justify-between py-gutter-xs text-start"
            >
              <span className="font-body text-body-md text-ink">
                {t.profile.themeQuickLink(theme === 'dark' ? t.common.darkMode : t.common.lightMode)}
              </span>
              <MaterialIcon
                name={theme === 'dark' ? 'light_mode' : 'dark_mode'}
                className="text-title-md text-brand"
              />
            </button>
          </section>
        </div>
      </main>

      <Modal
        open={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        title={t.profile.passwordModalTitle}
        subtitle={t.profile.passwordModalSubtitle}
        icon="key"
        disableClose={savingPass}
      >
        <form onSubmit={handlePasswordChange} noValidate className="flex flex-col gap-gutter-md">
          {passError && (
            <div
              role="alert"
              className="rounded-md bg-danger/12 border border-danger/40 px-gutter-md py-gutter-xs font-label text-label-sm text-danger"
            >
              {passError}
            </div>
          )}
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.profile.newPassLabel}
            </span>
            <input
              type="password"
              dir="ltr"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="••••••••"
              required
              autoFocus
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left focus:border-accent focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-ink-muted">
              {t.profile.confirmPassLabel}
            </span>
            <input
              type="password"
              dir="ltr"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              placeholder="••••••••"
              required
              className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink text-left focus:border-accent focus:outline-none"
            />
          </label>
          <div className="flex items-center gap-gutter-sm pt-gutter-xs">
            <button
              type="submit"
              disabled={savingPass}
              className="flex-1 rounded-full bg-cta text-on-cta py-gutter-sm px-gutter-lg font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-60 whitespace-nowrap"
            >
              {savingPass ? t.common.saving : t.profile.saveNewPass}
            </button>
            <button
              type="button"
              disabled={savingPass}
              onClick={() => setShowPasswordModal(false)}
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

