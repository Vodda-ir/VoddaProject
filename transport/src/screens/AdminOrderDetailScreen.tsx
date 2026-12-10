import React, { useEffect, useState } from 'react';
import { CorridorRouteMap } from '../components/CorridorRouteMap';
import { CustomsPathwayPanel } from '../components/CustomsPathwayPanel';
import { EmptyState } from '../components/EmptyState';
import { MaterialIcon, SafeImage } from '../components/MaterialIcon';
import { PageHeader } from '../components/PageHeader';
import { UserAvatar } from '../components/UserAvatar';
import { VehicleSpecsCard } from '../components/VehicleSpecsCard';
import { useApp } from '../context/AppContext';

type DetailTab = 'summary' | 'timeline' | 'docs' | 'notifications' | 'payments';

const STAGE_ICONS: Record<number, string> = {
  1: 'receipt_long',
  2: 'directions_car',
  3: 'directions_boat',
  4: 'gavel',
  5: 'local_shipping',
  6: 'verified',
};

export function AdminOrderDetailScreen() {
  const {
    orders,
    selectedOrderId,
    notifications,
    staffRole,
    isMutating,
    updateOrderStage,
    revertOrderStage,
    updateOrderCustoms,
    deleteOrder,
    addOrderDocument,
    deleteOrderDocument,
    downloadOrderDocument,
    togglePaymentStatus,
    navigate,
    goBack,
    showToast,
    language,
    t,
    formatNumber,
    localizeText,
    stageTitle,
    customsLabel,
  } = useApp();

  const order = orders.find((o) => o.id === selectedOrderId) ?? orders[0];
  const [activeTab, setActiveTab] = useState<DetailTab>('summary');
  const [targetStage, setTargetStage] = useState<number>(
    Math.min(6, (order?.currentStage ?? 4) + 1)
  );
  const [reasonNote, setReasonNote] = useState('');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState('PDF');
  const [selectedFile, setSelectedFile] = useState<{
    base64: string;
    mimeType: string;
    sizeText: string;
  } | null>(null);

  useEffect(() => {
    if (order) {
      setTargetStage(order.currentStage < 6 ? order.currentStage + 1 : 6);
    }
  }, [order?.id, order?.currentStage]);

  if (!order) {
    return (
      <div className="min-h-screen w-full bg-canvas flex flex-col pb-24 lg:pb-10">
        <PageHeader title={t.adminOrderDetail.fallbackTitle} onBack={goBack} />
        <main className="px-page-margin lg:px-0 flex-1 flex items-center justify-center">
          <div className="w-full max-w-lg">
            <EmptyState
              icon="fact_check"
              title={t.adminOrderDetail.emptyTitle}
              description={t.adminOrderDetail.emptyDesc}
              actionLabel={t.adminOrderDetail.emptyAction}
              onAction={() => navigate('admin-orders')}
            />
          </div>
        </main>
      </div>
    );
  }

  const orderNotifs = notifications.filter((n) => n.orderId === order.id);

  const tabs: { id: DetailTab; label: string }[] = [
    { id: 'summary', label: t.adminOrderDetail.tabSummary },
    { id: 'timeline', label: t.adminOrderDetail.tabTimeline },
    { id: 'docs', label: t.adminOrderDetail.tabDocs },
    { id: 'notifications', label: t.adminOrderDetail.tabNotifications },
    { id: 'payments', label: t.adminOrderDetail.tabPayments },
  ];

  const handleStageUpdate = () => {
    void updateOrderStage(order.id, targetStage, reasonNote);
    setReasonNote('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const allowed = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowed.includes(file.type)) {
      showToast(t.adminOrderDetail.toastFileType, 'warning');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(t.adminOrderDetail.toastFileSize, 'warning');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const mb = file.size >= 1024 * 1024;
      const mbUnit = language === 'en' ? 'MB' : language === 'ar' ? 'ميجابايت' : 'مگابایت';
      const kbUnit = language === 'en' ? 'KB' : language === 'ar' ? 'كيلوبايت' : 'کیلوبایت';
      const sizeText = mb
        ? `${formatNumber((file.size / (1024 * 1024)).toFixed(1))} ${mbUnit}`
        : `${formatNumber(Math.max(1, Math.round(file.size / 1024)))} ${kbUnit}`;

      if (!newDocTitle.trim()) {
        setNewDocTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      setNewDocType(
        file.type === 'application/pdf' ? 'PDF' : file.type === 'image/png' ? 'PNG' : 'JPG'
      );
      setSelectedFile({
        base64: result,
        mimeType: file.type,
        sizeText,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim()) {
      showToast(t.adminOrderDetail.toastDocTitleRequired, 'warning');
      return;
    }
    const defaultSize =
      language === 'en' ? '1.2 MB' : language === 'ar' ? '١.٢ ميجابايت' : '۱.۲ مگابایت';
    await addOrderDocument(order.id, {
      title: newDocTitle.trim(),
      type: newDocType,
      fileSize: selectedFile?.sizeText ?? defaultSize,
      fileBase64: selectedFile?.base64,
      mimeType: selectedFile?.mimeType,
    });
    setNewDocTitle('');
    setSelectedFile(null);
  };

  const roleStageHint =
    staffRole === 'dubai_agent'
      ? t.adminOrderDetail.dubaiHint
      : staffRole === 'transport_operator'
        ? t.adminOrderDetail.transportHint
        : null;

  return (
    <div className="min-h-screen w-full bg-canvas flex flex-col justify-between pb-24 lg:pb-10">
      <PageHeader
        title={order.id}
        kicker={t.adminOrderDetail.kicker}
        onBack={goBack}
        actions={
          <>
            <button
              type="button"
              onClick={() => navigate('admin-order-new', { editOrderId: order.id })}
              aria-label={t.common.edit}
              className="inline-flex items-center justify-center w-10 h-10 lg:w-auto lg:px-gutter-lg lg:gap-gutter-xs rounded-full bg-surface-card border border-line text-ink hover:border-accent transition-colors whitespace-nowrap shrink-0"
            >
              <MaterialIcon name="edit" className="text-title-md" />
              <span className="hidden lg:inline font-label text-label-sm">{t.common.edit}</span>
            </button>
            {staffRole === 'admin' && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => void deleteOrder(order.id)}
                aria-label={t.common.delete}
                title={t.adminOrderDetail.deleteOrderFullTitle}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-danger/12 border border-danger/40 text-danger hover:bg-danger hover:text-on-danger transition-colors disabled:opacity-60 shrink-0"
              >
                <MaterialIcon name="delete" className="text-title-md" />
              </button>
            )}
          </>
        }
      />

      <main className="px-page-margin lg:px-0 flex flex-col gap-gutter-lg flex-1">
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

        {/* Order Summary Card */}
        <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col sm:flex-row sm:items-center gap-gutter-md">
          <SafeImage
            src={order.imageUrl}
            alt={localizeText(order.vehicleModel)}
            className="w-full sm:w-48 h-32 object-cover rounded-md border border-line shrink-0"
          />
          <div className="flex-1 flex flex-col gap-gutter-sm min-w-0">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-title text-title-md lg:text-title-lg text-ink truncate">
                {localizeText(order.vehicleModel)} · {localizeText(order.vehicleColor)}
              </span>
              <span
                className={`font-label text-label-sm shrink-0 whitespace-nowrap ${
                  order.customsStatus === 'green'
                    ? 'text-success'
                    : order.customsStatus === 'red'
                      ? 'text-danger'
                      : 'text-warning'
                }`}
              >
                {customsLabel(order.customsStatus)}
              </span>
            </div>
            <div className="flex items-center gap-gutter-sm min-w-0">
              <UserAvatar
                src={order.customerAvatarUrl}
                name={localizeText(order.customerName)}
                size="sm"
              />
              <span className="font-body text-body-md text-ink-muted truncate">
                {t.adminOrderDetail.customerPrefix} {localizeText(order.customerName)} ·{' '}
                <span className="bidi-ltr">{order.customerEmail}</span>
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm pt-gutter-xs border-t border-line font-label text-label-sm text-ink-muted tabular-nums">
              <span>
                {t.adminOrderDetail.blPrefix}{' '}
                <span className="bidi-ltr">{order.billOfLading}</span>
              </span>
              <span>
                {t.adminOrderDetail.customsCodePrefix}{' '}
                <span className="bidi-ltr">{order.customsCode}</span>
              </span>
              <span className="hidden lg:inline">
                {t.adminOrderDetail.vinPrefix} <span className="bidi-ltr">{order.vin}</span>
              </span>
              <span className="hidden lg:inline">
                {t.adminOrderDetail.invoicePrefix} {localizeText(order.invoiceAmount)}
              </span>
            </div>
          </div>
        </section>

        {/* Live Dubai → Iran Customs Corridor Schematic */}
        <CorridorRouteMap
          currentStage={order.currentStage}
          customsStatus={order.customsStatus}
          billOfLading={order.billOfLading}
          customsCode={order.customsCode}
          selectedTargetStage={activeTab === 'summary' ? targetStage : undefined}
          onSelectStage={(stage) => {
            setTargetStage(stage);
            setActiveTab('summary');
          }}
        />

        {/* Tab Content */}
        {activeTab === 'summary' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <section className="lg:col-span-7 rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-line">
                <div className="flex items-center gap-gutter-xs">
                  <MaterialIcon name="published_with_changes" className="text-title-md text-brand shrink-0" />
                  <h2 className="font-title text-title-md text-ink">
                    {t.adminOrderDetail.changeStageTitle}
                  </h2>
                </div>
                <span className="font-label text-label-sm text-warning tabular-nums shrink-0">
                  {t.adminOrderDetail.currentStageBadge(formatNumber(order.currentStage))}
                </span>
              </div>

              {roleStageHint && (
                <div className="rounded-md bg-surface-subtle border border-line px-gutter-md py-gutter-xs font-label text-label-sm text-ink-muted flex items-center gap-gutter-xs">
                  <MaterialIcon name="info" className="text-body-md text-brand shrink-0" />
                  <span>{roleStageHint}</span>
                </div>
              )}

              {/* Interactive 6-Stage Corridor Checkpoint Selector */}
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted">
                  {t.adminOrderDetail.selectNewStage}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs" role="radiogroup" aria-label={t.adminOrderDetail.selectNewStage}>
                  {[1, 2, 3, 4, 5, 6].map((st) => {
                    const isSelected = targetStage === st;
                    const isCurrent = order.currentStage === st;
                    const isDone = st < order.currentStage || (order.currentStage === 6 && st === 6);
                    return (
                      <button
                        key={st}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setTargetStage(st)}
                        className={`text-start rounded-md border p-gutter-sm flex items-center gap-gutter-sm transition-all cursor-pointer ${
                          isSelected
                            ? 'border-accent bg-surface-elevated'
                            : 'border-line bg-surface-subtle hover:border-accent/60'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-cta text-on-cta border-cta'
                              : isDone
                                ? 'bg-surface-card border-accent text-brand'
                                : 'bg-surface-card border-line text-ink-muted'
                          }`}
                        >
                          <MaterialIcon name={STAGE_ICONS[st] ?? 'circle'} className="text-body-md" />
                        </span>
                        <div className="flex flex-col min-w-0 flex-1">
                          <span className="font-title text-label-lg text-ink truncate">
                            {formatNumber(st)}. {stageTitle(st)}
                          </span>
                          <span className="font-label text-label-sm text-ink-muted truncate">
                            {t.customsCorridor.stageOwnerRoles[st]}
                            {isCurrent ? ` · ${t.tracking.currentStageSuffix}` : ''}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-ink-muted">
                  {t.adminOrderDetail.reasonLabel}
                </span>
                <textarea
                  rows={3}
                  value={reasonNote}
                  onChange={(e) => setReasonNote(e.target.value)}
                  placeholder={t.adminOrderDetail.reasonPlaceholder}
                  className="w-full rounded-md bg-surface-subtle border border-line px-gutter-lg py-gutter-sm font-body text-body-md text-ink placeholder:text-ink-muted/70 focus:border-accent focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={handleStageUpdate}
                  className="w-full rounded-full bg-cta text-on-cta py-gutter-md px-gutter-lg font-label text-label-sm hover:opacity-90 transition-opacity disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <span>{isMutating ? t.common.submitting : t.adminOrderDetail.submitStageBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={isMutating || staffRole !== 'admin'}
                  title={
                    staffRole !== 'admin'
                      ? t.adminOrderDetail.revertTooltipAdminOnly
                      : t.adminOrderDetail.revertTooltip
                  }
                  onClick={() => void revertOrderStage(order.id)}
                  className="w-full rounded-full bg-surface-subtle border border-line text-ink-muted py-gutter-md px-gutter-lg font-label text-label-sm hover:border-accent transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <span>
                    {staffRole !== 'admin'
                      ? t.adminOrderDetail.revertBtnAdminOnly
                      : t.adminOrderDetail.revertBtn}
                  </span>
                </button>
              </div>
            </section>

            {/* Executive Customs Pathway Panel */}
            <div className="lg:col-span-5">
              <CustomsPathwayPanel
                orderId={order.id}
                customsStatus={order.customsStatus}
                customsCode={order.customsCode}
                documentsCount={order.documents.length}
                isMutating={isMutating}
                onSelectCustoms={(lane) => void updateOrderCustoms(order.id, lane)}
              />
            </div>

            {order.vehicleSpecs && (
              <div className="lg:col-span-12">
                <VehicleSpecsCard specs={order.vehicleSpecs} />
              </div>
            )}
          </div>
        )}

        {activeTab === 'timeline' && (
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-ink">
              {t.adminOrderDetail.timelineTitle}
            </h2>
            <ol className="flex flex-col gap-gutter-md">
              {order.stageLogs.map((log) => (
                <li
                  key={log.stage}
                  className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-line last:border-b-0 last:pb-0"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-title text-label-lg text-ink">
                      {localizeText(log.title)}
                    </span>
                    <span className="font-label text-label-sm text-ink-muted">
                      {localizeText(log.actor)}
                    </span>
                    {log.note && (
                      <span className="font-label text-label-sm text-brand">
                        {localizeText(log.note)}
                      </span>
                    )}
                  </div>
                  <span className="font-label text-label-sm text-ink-muted tabular-nums shrink-0">
                    {formatNumber(log.date)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {activeTab === 'docs' && (
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-ink">{t.adminOrderDetail.docsTitle}</h2>
            <form
              onSubmit={handleUploadDoc}
              className="flex flex-col gap-gutter-sm pb-gutter-md border-b border-line"
            >
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-xs">
                <input
                  type="text"
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder={t.adminOrderDetail.docTitlePlaceholder}
                  className="flex-1 rounded-md bg-surface-subtle border border-line px-gutter-md py-gutter-xs font-body text-body-md text-ink focus:border-accent focus:outline-none"
                />
                <select
                  value={newDocType}
                  onChange={(e) => setNewDocType(e.target.value)}
                  className="rounded-md bg-surface-subtle border border-line px-gutter-sm py-gutter-xs font-label text-label-sm text-ink focus:border-accent focus:outline-none"
                >
                  <option value="PDF">PDF</option>
                  <option value="JPG">JPG</option>
                  <option value="PNG">PNG</option>
                </select>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-gutter-sm">
                <label className="inline-flex items-center gap-gutter-xs rounded-md bg-surface-subtle border border-dashed border-line px-gutter-md py-gutter-xs cursor-pointer hover:border-accent transition-colors">
                  <MaterialIcon name="upload_file" className="text-title-md text-brand" />
                  <span className="font-label text-label-sm text-ink-muted">
                    {selectedFile
                      ? t.adminOrderDetail.fileSelected(selectedFile.sizeText)
                      : t.adminOrderDetail.filePrompt}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="rounded-full bg-cta text-on-cta px-gutter-lg py-gutter-xs font-label text-label-sm shrink-0 whitespace-nowrap disabled:opacity-60"
                >
                  {isMutating ? t.common.uploading : t.adminOrderDetail.uploadDocBtn}
                </button>
              </div>
            </form>
            {order.documents.length === 0 ? (
              <EmptyState
                icon="description"
                title={t.adminOrderDetail.emptyDocsTitle}
                description={t.adminOrderDetail.emptyDocsDesc}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {order.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-md bg-surface-subtle border border-line p-gutter-md flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-body text-body-md text-ink truncate">
                        {localizeText(doc.title)}
                      </span>
                      <span className="font-label text-label-sm text-ink-muted tabular-nums">
                        {doc.type} · {localizeText(doc.fileSize)} · {formatNumber(doc.uploadedAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void downloadOrderDocument(order.id, doc.id, localizeText(doc.title))
                        }
                        className="font-label text-label-sm text-brand hover:underline whitespace-nowrap"
                      >
                        {t.common.download}
                      </button>
                      <button
                        type="button"
                        disabled={isMutating}
                        aria-label={`${t.common.delete} ${localizeText(doc.title)}`}
                        onClick={() => void deleteOrderDocument(order.id, doc.id)}
                        className="text-danger hover:opacity-80 disabled:opacity-50"
                      >
                        <MaterialIcon name="delete" className="text-body-md" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'notifications' && (
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-ink">{t.adminOrderDetail.notifsTitle}</h2>
            {orderNotifs.length === 0 ? (
              <EmptyState
                icon="notifications_none"
                title={t.adminOrderDetail.emptyNotifsTitle}
                description={t.adminOrderDetail.emptyNotifsDesc}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {orderNotifs.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-md bg-surface-subtle border border-line p-gutter-md flex flex-col gap-gutter-xs"
                  >
                    <span className="font-title text-label-lg text-ink">
                      {localizeText(n.title)}
                    </span>
                    <p className="font-body text-body-md text-ink-muted">
                      {localizeText(n.message)}
                    </p>
                    <span className="font-label text-label-sm text-brand tabular-nums">
                      {formatNumber(n.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === 'payments' && (
          <section className="rounded-lg bg-surface-card border border-line card-elevated p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-ink">
              {t.adminOrderDetail.paymentsTitle}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {order.payments.map((pay) => (
                <div
                  key={pay.id}
                  className="rounded-md bg-surface-subtle border border-line p-gutter-md flex items-center justify-between gap-gutter-sm"
                >
                  <div className="flex flex-col">
                    <span className="font-body text-body-md text-ink">
                      {localizeText(pay.title)}
                    </span>
                    <span className="font-label text-label-sm text-ink-muted tabular-nums">
                      {localizeText(pay.amount)} · {formatNumber(pay.date)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => void togglePaymentStatus(order.id, pay.id)}
                    className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm transition-opacity hover:opacity-90 shrink-0 whitespace-nowrap disabled:opacity-60 ${
                      pay.status === 'paid'
                        ? 'bg-success text-on-success'
                        : 'bg-warning text-on-warning'
                    }`}
                  >
                    {pay.status === 'paid' ? t.common.paid : t.common.pending}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
