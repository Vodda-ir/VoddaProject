import React, { useEffect, useState } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';

type SettingsTab = 'notifications' | 'bale' | 'sms' | 'epl';

export function AdminSettingsScreen() {
  const { settings, updateSettings, isMutating, staffRole, t, formatNumber } = useApp();
  const [activeTab, setActiveTab] = useState<SettingsTab>('notifications');

  const [customsTemplate, setCustomsTemplate] = useState(settings.customsTemplate);
  const [baleTemplate, setBaleTemplate] = useState(settings.baleTemplate);
  const [smsTemplate, setSmsTemplate] = useState(settings.smsTemplate);
  const [eplAutoSync, setEplAutoSync] = useState(settings.eplAutoSync);

  useEffect(() => {
    setCustomsTemplate(settings.customsTemplate);
    setBaleTemplate(settings.baleTemplate);
    setSmsTemplate(settings.smsTemplate);
    setEplAutoSync(settings.eplAutoSync);
  }, [settings]);

  const isSuperAdmin = staffRole === 'admin';

  const templateTokens = [
    { token: '{order_code}', label: t.adminSettings.tokenOrderCode },
    { token: '{stage_name}', label: t.adminSettings.tokenStageName },
  ];

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'notifications', label: t.adminSettings.tabNotifications },
    { id: 'bale', label: t.adminSettings.tabBale },
    { id: 'sms', label: t.adminSettings.tabSms },
    { id: 'epl', label: t.adminSettings.tabEpl },
  ];

  const appendTemplateToken = (token: string) => {
    if (!isSuperAdmin) return;
    if (activeTab === 'notifications') {
      setCustomsTemplate((prev) =>
        prev.endsWith(' ') || prev === '' ? `${prev}${token}` : `${prev} ${token}`
      );
    } else if (activeTab === 'bale') {
      setBaleTemplate((prev) =>
        prev.endsWith(' ') || prev === '' ? `${prev}${token}` : `${prev} ${token}`
      );
    } else if (activeTab === 'sms') {
      setSmsTemplate((prev) =>
        prev.endsWith(' ') || prev === '' ? `${prev}${token}` : `${prev} ${token}`
      );
    }
  };

  const handleSave = () => {
    updateSettings({
      customsTemplate,
      baleTemplate,
      smsTemplate,
      eplAutoSync,
    });
  };

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={t.adminSettings.title}
        kicker={t.adminSettings.kicker}
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
        {!isSuperAdmin && (
          <div
            role="status"
            className="rounded-lg bg-warning/10 border border-warning/30 px-gutter-lg py-gutter-md flex items-center gap-gutter-sm text-warning"
          >
            <MaterialIcon name="lock" className="text-title-md shrink-0" />
            <span className="font-body text-body-md">{t.adminSettings.readOnlyWarning}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-gutter-xs overflow-x-auto pb-gutter-xs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-gutter-md lg:px-gutter-lg py-gutter-xs font-label text-label-sm shrink-0 whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-cta text-on-cta'
                  : 'bg-surface-card border border-line text-ink-muted hover:border-accent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          <section className="lg:col-span-7 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-ink">
              {activeTab === 'notifications' && t.adminSettings.headingNotifications}
              {activeTab === 'bale' && t.adminSettings.headingBale}
              {activeTab === 'sms' && t.adminSettings.headingSms}
              {activeTab === 'epl' && t.adminSettings.headingEpl}
            </h2>

            {activeTab === 'notifications' && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted">
                  {t.adminSettings.labelCustomsTemplate}
                </span>
                <textarea
                  rows={4}
                  readOnly={!isSuperAdmin}
                  value={customsTemplate}
                  onChange={(e) => setCustomsTemplate(e.target.value)}
                  className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none read-only:opacity-75"
                />
              </label>
            )}

            {activeTab === 'bale' && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted">
                  {t.adminSettings.labelBaleTemplate}
                </span>
                <textarea
                  rows={4}
                  readOnly={!isSuperAdmin}
                  value={baleTemplate}
                  onChange={(e) => setBaleTemplate(e.target.value)}
                  className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none read-only:opacity-75"
                />
              </label>
            )}

            {activeTab === 'sms' && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted">
                  {t.adminSettings.labelSmsTemplate}
                </span>
                <textarea
                  rows={4}
                  readOnly={!isSuperAdmin}
                  value={smsTemplate}
                  onChange={(e) => setSmsTemplate(e.target.value)}
                  className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink focus:border-accent focus:outline-none read-only:opacity-75"
                />
              </label>
            )}

            {activeTab !== 'epl' && (
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted me-gutter-xs">
                  {t.adminSettings.addTokenLabel}
                </span>
                {templateTokens.map((item) => (
                  <button
                    key={item.token}
                    type="button"
                    disabled={!isSuperAdmin}
                    onClick={() => appendTemplateToken(item.token)}
                    className="inline-flex items-center gap-gutter-xs rounded-full bg-surface-subtle border border-line px-gutter-md py-gutter-xs font-label text-label-sm text-ink hover:border-accent transition-colors disabled:opacity-50"
                  >
                    <span className="bidi-ltr text-brand">{item.token}</span>
                    <span className="text-ink-muted">({item.label})</span>
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'epl' && (
              <div className="flex items-center justify-between gap-gutter-md py-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-body-md text-ink">
                    {t.adminSettings.eplAutoTitle} <span className="bidi-ltr">EPL</span>
                  </span>
                  <span className="font-label text-label-sm text-ink-muted">
                    {t.adminSettings.eplAutoDesc}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!isSuperAdmin}
                  onClick={() => setEplAutoSync((v) => !v)}
                  className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm shrink-0 transition-colors disabled:opacity-60 ${
                    eplAutoSync
                      ? 'bg-success text-on-success'
                      : 'bg-surface-elevated border border-line text-ink-muted'
                  }`}
                >
                  {eplAutoSync ? t.common.active : t.common.inactive}
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isMutating || !isSuperAdmin}
              onClick={handleSave}
              className="w-full rounded-full bg-cta text-on-cta py-gutter-md px-gutter-xl font-label text-label-lg hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              <span>
                {!isSuperAdmin
                  ? t.adminSettings.saveAdminOnly
                  : isMutating
                    ? t.common.saving
                    : t.adminSettings.saveSettings}
              </span>
            </button>
          </section>

          {/* Integration Status & Live Template Preview Column */}
          <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
            {activeTab !== 'epl' && (
              <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm pb-gutter-xs border-b border-line">
                  <div className="flex items-center gap-gutter-xs">
                    <MaterialIcon name="visibility" className="text-title-md text-brand shrink-0" />
                    <h2 className="font-title text-title-md text-ink">
                      {t.adminSettings.livePreviewTitle}
                    </h2>
                  </div>
                  <span className="bidi-ltr font-label text-label-sm text-ink-muted tabular-nums">
                    ORD-1403-0042
                  </span>
                </div>
                <p className="font-label text-label-sm text-ink-muted">
                  {t.adminSettings.livePreviewDesc}
                </p>
                <div className="rounded-md bg-surface-subtle border border-line p-gutter-md font-body text-body-md text-ink leading-relaxed">
                  {(activeTab === 'notifications'
                    ? customsTemplate
                    : activeTab === 'bale'
                      ? baleTemplate
                      : smsTemplate
                  )
                    .replace(/\{order_code\}/g, 'ORD-1403-0042')
                    .replace(/\{stage_name\}/g, t.adminSettings.livePreviewStageSample)}
                </div>
              </section>
            )}

            <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-sm">
              <h2 className="font-title text-title-md text-ink">
                {t.adminSettings.connectedServicesTitle}
              </h2>
              <div className="flex items-center justify-between py-gutter-sm border-b border-line">
                <span className="font-body text-body-md text-ink">
                  {t.adminSettings.baleBotService}
                </span>
                <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-success">
                  <MaterialIcon name="check_circle" className="text-body-md" />
                  {t.common.connected}
                </span>
              </div>
              <div className="flex items-center justify-between py-gutter-sm border-b border-line">
                <span className="font-body text-body-md text-ink">
                  {t.adminSettings.smsService}
                </span>
                <span className="font-label text-label-sm text-brand tabular-nums">
                  {t.adminSettings.smsSentCount(formatNumber(settings.smsCountSent.toLocaleString()))}
                </span>
              </div>
              <div className="flex items-center justify-between py-gutter-sm">
                <span className="font-body text-body-md text-ink">
                  {t.adminSettings.eplPortal} <span className="bidi-ltr">EPL</span>
                </span>
                <span className="font-label text-label-sm text-ink-muted">
                  {eplAutoSync ? t.adminSettings.autoSyncLabel : t.adminSettings.manualSyncLabel}
                </span>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
