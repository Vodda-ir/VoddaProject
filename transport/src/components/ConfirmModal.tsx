import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Modal } from './Modal';

export function ConfirmModal() {
  const { confirmDialog, closeConfirm, t } = useApp();
  const [pending, setPending] = useState(false);

  if (!confirmDialog) return null;

  const handleConfirm = async () => {
    setPending(true);
    try {
      await confirmDialog.onConfirm();
      closeConfirm();
    } finally {
      setPending(false);
    }
  };

  const tone = confirmDialog.tone ?? 'danger';
  const confirmCls =
    tone === 'danger'
      ? 'bg-danger text-on-danger'
      : tone === 'warning'
        ? 'bg-warning text-on-warning'
        : 'bg-cta text-on-cta';

  return (
    <Modal
      open={Boolean(confirmDialog)}
      onClose={closeConfirm}
      title={confirmDialog.title}
      icon={tone === 'danger' ? 'delete_forever' : 'help_outline'}
      iconTone={tone === 'primary' ? 'brand' : tone}
      disableClose={pending}
    >
      <p className="font-body text-body-md text-ink-muted leading-relaxed">
        {confirmDialog.message}
      </p>

      <div className="flex items-center gap-gutter-sm pt-gutter-xs">
        <button
          type="button"
          disabled={pending}
          onClick={() => void handleConfirm()}
          className={`flex-1 rounded-full py-gutter-sm px-gutter-lg font-label text-label-sm transition-opacity hover:opacity-90 disabled:opacity-60 whitespace-nowrap ${confirmCls}`}
        >
          {pending ? t.common.processing : confirmDialog.confirmLabel ?? t.common.confirm}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={closeConfirm}
          className="rounded-full bg-surface-elevated border border-line text-ink py-gutter-sm px-gutter-lg font-label text-label-sm hover:border-accent transition-colors whitespace-nowrap"
        >
          {t.common.cancel}
        </button>
      </div>
    </Modal>
  );
}
