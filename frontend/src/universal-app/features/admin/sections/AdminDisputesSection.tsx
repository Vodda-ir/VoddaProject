"use client";

/* اختلاف جلسات — صف رسیدگی ادمین: اعتراض‌های گزارش‌شدهٔ جلسات، ثبت پاسخ رسیدگی
 * و اعمال دقیق مبالغ به کیف پول‌ها (بازگشت وجه قرآن‌آموز، پاداش دلجویی پلتفرم،
 * سهم استاد). وضعیت‌ها مستقیم open → resolved|rejected می‌روند. */

import { useCallback, useEffect, useState } from "react";
import { confirmDialog } from "@/lib/confirm";
import { usePlatform } from "../../../platform/context";
import { Icon, Sheet, colors, gradients, typography } from "../../../ui";
import { useAppearance } from "../../../ui/appearance";
import { messageOf } from "../../../ui/errorMessage";
import { digitsOnly, localizedDigits } from "../../../ui/persian";
import { fetchAdminDisputes, resolveAdminDispute, type AdminDisputeRow } from "../api";
import {
  AdminBadge,
  AdminChip,
  AdminEmpty,
  AdminError,
  AdminKeyValue,
  AdminLoadMore,
  AdminPanel,
  AdminTile,
  faDateTime,
  faNumber,
  faToman,
} from "../AdminUI";

const PAGE_SIZE = 30;

const FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "همه" },
  { value: "open", label: "در انتظار رسیدگی" },
  { value: "resolved", label: "رسیدگی‌شده" },
  { value: "rejected", label: "ردشده" },
];

const STATUS_BADGE: Record<string, { label: string; tone: "gold" | "green" | "rose" }> = {
  open: { label: "در انتظار رسیدگی", tone: "gold" },
  in_review: { label: "در حال بررسی", tone: "gold" },
  resolved: { label: "رسیدگی‌شده", tone: "green" },
  rejected: { label: "ردشده", tone: "rose" },
};

const REASON_LABEL: Record<string, string> = {
  teacher_absent: "غیبت استاد",
  learner_absent: "غیبت قرآن‌آموز",
  quality_issue: "کیفیت جلسه",
  refund_request: "درخواست بازگشت وجه",
  other: "موضوع دیگر",
};

const ROLE_LABEL: Record<string, string> = {
  learner: "قرآن‌آموز",
  teacher: "استاد",
};

type DisputeForm = {
  resolution: string;
  refund: number;
  compensation: number;
  teacherShare: number;
};

function emptyForm(): DisputeForm {
  return { resolution: "", refund: 0, compensation: 0, teacherShare: 0 };
}

const inputStyle = {
  minHeight: 42,
  padding: "8px 11px",
  border: `1px solid ${colors.sand200}`,
  borderRadius: 11,
  background: colors.surface,
  color: colors.ink,
  fontFamily: typography.fontFamily,
  fontSize: 12.5,
  fontWeight: 700,
  outline: "none",
} as const;

export function AdminDisputesSection() {
  const runtime = usePlatform();
  const { L, lang } = useAppearance();

  const [status, setStatus] = useState("open");
  const [rows, setRows] = useState<AdminDisputeRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [selected, setSelected] = useState<AdminDisputeRow | null>(null);
  const [form, setForm] = useState<DisputeForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchRows = useCallback(async (targetPage: number, append: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminDisputes(runtime, status || undefined, PAGE_SIZE, targetPage * PAGE_SIZE);
      setRows((previous) => (append ? [...previous, ...list.rows] : list.rows));
      setTotal(list.total);
      setPage(targetPage);
    } catch (cause) {
      setError(messageOf(cause, L("اعتراض‌ها دریافت نشدند.")));
    } finally {
      setLoading(false);
    }
  }, [runtime, status, L]);

  useEffect(() => {
    void fetchRows(0, false);
  }, [fetchRows]);

  function openDispute(row: AdminDisputeRow) {
    setSelected(row);
    setForm(emptyForm());
    setFormError(null);
  }

  function applyTeacherAbsentPreset() {
    if (!selected) return;
    const price = selected.session?.price ?? 0;
    setForm((current) => ({
      ...current,
      refund: Math.max(0, Math.round(price)),
      compensation: Math.max(0, Math.round((price * 10) / 100)),
    }));
    setFormError(null);
  }

  async function resolve(row: AdminDisputeRow, reject: boolean) {
    if (busyId !== null) return;
    const resolution = form.resolution.trim();
    if (resolution.length < 3) {
      setFormError(L("پاسخ رسیدگی را کامل بنویسید (حداقل ۳ نویسه)."));
      return;
    }
    const warning = reject
      ? L("با رد ادعا، هیچ مبلغی جابجا نمی‌شود. ادامه می‌دهید؟")
      : L("با تأیید، مبالغ واردشده دقیقاً به کیف پول‌ها اعمال می‌شود. ادامه می‌دهید؟");
    if (!(await confirmDialog(warning, { danger: reject, confirmLabel: reject ? L("رد ادعا") : L("ثبت تأیید و اعمال") }))) return;
    setBusyId(row.id);
    setFormError(null);
    setError(null);
    try {
      await resolveAdminDispute(runtime, row.id, {
        resolution,
        refundAmount: Math.max(0, Math.round(form.refund)),
        compensation: Math.max(0, Math.round(form.compensation)),
        teacherShare: Math.max(0, Math.round(form.teacherShare)),
        reject,
      });
      setSelected(null);
      void fetchRows(0, false);
    } catch (cause) {
      setFormError(messageOf(cause, L("رسیدگی اعتراض ثبت نشد.")));
    } finally {
      setBusyId(null);
    }
  }

  const pagePendingCount = rows.filter((row) => {
    const normalized = row.status || "open";
    return normalized === "open" || normalized === "in_review";
  }).length;

  const moneyInput = (label: string, field: "refund" | "compensation" | "teacherShare") => (
    <label style={{ display: "grid", gap: 6, fontSize: 11.5, fontWeight: 800, color: colors.ink }}>
      {L(label)}
      <input
        value={localizedDigits(form[field], lang)}
        onChange={(event) => setForm((current) => ({ ...current, [field]: Number(digitsOnly(event.target.value)) || 0 }))}
        inputMode="numeric"
        style={inputStyle}
      />
    </label>
  );

  return (
    <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 10, minWidth: 0 }}>
        <AdminTile icon="shield" label={L("اعتراض‌های این نما")} value={faNumber(total)} tone="gold" />
        <AdminTile icon="clock" label={L("در انتظار رسیدگی (صفحه)")} value={faNumber(pagePendingCount)} tone="clay" />
        <AdminTile icon="checkCircle" label={L("ترتیب عمل")} value={L("رسیدگی ← اعمال")} tone="olive" />
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {FILTERS.map((filter) => (
          <AdminChip key={filter.value} active={status === filter.value} label={L(filter.label)} onClick={() => setStatus(filter.value)} />
        ))}
      </div>

      {error ? <AdminError message={error} onRetry={() => void fetchRows(0, false)} /> : null}

      {loading && rows.length === 0 ? (
        <div style={{ display: "grid", gap: 10 }}>
          {Array.from({ length: 3 }).map((_, index) => (
            <span key={index} className="vodda-skeleton" style={{ height: 84, borderRadius: 16, display: "block" }} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <AdminEmpty icon="shield" title={L("اعتراضی در این وضعیت وجود ندارد")} description={L("وقتی قرآن‌آموز یا استاد برای جلسه‌ای اعتراض ثبت کند، اینجا نمایش داده می‌شود.")} />
      ) : (
        <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
          {rows.map((row) => {
            const normalized = row.status || "open";
            const badge = STATUS_BADGE[normalized] ?? STATUS_BADGE.open;
            const reasonLabel = REASON_LABEL[row.reason] ?? REASON_LABEL.other;
            const roleLabel = ROLE_LABEL[row.openedByRole] ?? ROLE_LABEL.learner;
            return (
              <AdminPanel key={row.id} style={{ padding: 14, gap: 8 }}>
                <button
                  type="button"
                  onClick={() => openDispute(row)}
                  aria-label={`${L(row.sessionTitle || "جلسه بدون عنوان")} — ${L(badge.label)}`}
                  className="vodda-tappable"
                  style={{ display: "grid", gap: 8, minWidth: 0, width: "100%", border: 0, background: "transparent", padding: 0, textAlign: "start", cursor: "pointer", fontFamily: typography.fontFamily }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span aria-hidden="true" style={{ width: 40, height: 40, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: "50%", background: gradients.soft, border: `1px solid ${colors.goldSoft}`, color: colors.goldDark }}>
                      <Icon name="megaphone" size={18} />
                    </span>
                    <span style={{ minWidth: 0, flex: 1, display: "grid", gap: 2 }}>
                      <strong style={{ fontSize: 13, fontWeight: 800, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{L(row.sessionTitle || "جلسه بدون عنوان")}</strong>
                      <span style={{ fontSize: 10, fontWeight: 700, color: colors.inkMuted }}>#{faNumber(row.id)} · {faDateTime(row.createdAt)}</span>
                    </span>
                    <AdminBadge tone={badge.tone}>{L(badge.label)}</AdminBadge>
                  </span>
                  <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, minWidth: 0 }}>
                    <strong style={{ fontSize: 12, fontWeight: 800, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{L(reasonLabel)}</strong>
                    {row.session ? (
                      <strong style={{ fontSize: 12.5, fontWeight: 900, color: colors.olive700, flexShrink: 0 }}>{faToman(row.session.price)}</strong>
                    ) : (
                      <span style={{ fontSize: 9.5, fontWeight: 600, color: colors.inkFaint }}>—</span>
                    )}
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, fontWeight: 700, color: colors.inkMuted, overflow: "hidden" }}>
                    <Icon name="user" size={12} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{L(row.openedByName)} · {L(roleLabel)}</span>
                  </span>
                </button>
              </AdminPanel>
            );
          })}
          <AdminLoadMore total={total} shown={rows.length} loading={loading} onLoadMore={() => void fetchRows(page + 1, true)} />
        </div>
      )}

      <Sheet open={selected !== null} onClose={() => setSelected(null)} title={L(selected?.sessionTitle || "جزئیات اعتراض")}>
        {selected ? (
          <div style={{ display: "grid", gap: 10, paddingBottom: 12 }}>
            {(() => {
              const normalized = selected.status || "open";
              const badge = STATUS_BADGE[normalized] ?? STATUS_BADGE.open;
              const reasonLabel = REASON_LABEL[selected.reason] ?? REASON_LABEL.other;
              const roleLabel = ROLE_LABEL[selected.openedByRole] ?? ROLE_LABEL.learner;
              const resolvable = normalized === "open" || normalized === "in_review";
              const price = selected.session?.price ?? 0;
              return (
                <>
                  <div style={{ display: "grid", gap: 7, padding: "4px 0 6px" }}>
                    <strong style={{ fontSize: 15.5, fontWeight: 900, color: colors.olive700 }}>{L(reasonLabel)}</strong>
                    <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <AdminBadge tone={badge.tone}>{L(badge.label)}</AdminBadge>
                      {selected.session ? <AdminBadge tone="muted">{faToman(price)}</AdminBadge> : null}
                    </span>
                  </div>

                  <AdminKeyValue label={L("شناسه اعتراض")}>#{faNumber(selected.id)}</AdminKeyValue>
                  <AdminKeyValue label={L("گزارش‌دهنده")}>{L(selected.openedByName)} · {L(roleLabel)}</AdminKeyValue>
                  <AdminKeyValue label={L("جلسه")}>{L(selected.sessionTitle || "جلسه بدون عنوان")}</AdminKeyValue>
                  {selected.session ? <AdminKeyValue label={L("قیمت جلسه")}>{faToman(price)}</AdminKeyValue> : null}
                  <AdminKeyValue label={L("تاریخ گزارش")}>{faDateTime(selected.createdAt)}</AdminKeyValue>

                  <div style={{ display: "grid", gap: 6, padding: "10px 12px", borderRadius: 12, background: colors.surfaceSoft, border: `1px solid ${colors.sand150}` }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: colors.inkMuted }}>{L("شرح اعتراض")}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: colors.ink, lineHeight: 1.9, overflowWrap: "anywhere", whiteSpace: "pre-line" }}>{L(selected.description) || "—"}</span>
                  </div>

                  {resolvable ? (
                    <div style={{ display: "grid", gap: 10, marginTop: 4, paddingTop: 12, borderTop: `1px dashed ${colors.sand150}` }}>
                      {selected.reason === "teacher_absent" && price > 0 ? (
                        <button
                          type="button"
                          onClick={applyTeacherAbsentPreset}
                          className="vodda-tappable"
                          style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 12px", borderRadius: 12, border: "1px dashed rgba(191,149,64,.5)", background: colors.goldBackground, color: "#765918", fontSize: 11, fontWeight: 800, fontFamily: typography.fontFamily, cursor: "pointer" }}
                        >
                          <Icon name="sparkle" size={14} />
                          {L("الگوی غیبت استاد: بازگشت کامل + ۱۰٪ پاداش")}
                        </button>
                      ) : null}

                      <label style={{ display: "grid", gap: 6, fontSize: 11.5, fontWeight: 800, color: colors.ink }}>
                        {L("پاسخ رسیدگی")}
                        <textarea
                          value={form.resolution}
                          onChange={(event) => setForm((current) => ({ ...current, resolution: event.target.value.slice(0, 1000) }))}
                          rows={3}
                          maxLength={1000}
                          placeholder={L("پاسخ نهایی رسیدگی را برای طرفین بنویسید…")}
                          style={{ ...inputStyle, minHeight: 84, fontWeight: 600, lineHeight: 1.9, resize: "vertical" }}
                        />
                      </label>

                      {moneyInput("بازگشت وجه به قرآن‌آموز (تومان)", "refund")}
                      {moneyInput("پاداش دلجویی پلتفرم (تومان)", "compensation")}
                      {moneyInput("سهم استاد (تومان)", "teacherShare")}

                      <span style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "9px 11px", borderRadius: 12, background: colors.goldBackground, color: "#765918", fontSize: 10.5, fontWeight: 700, border: "1px dashed rgba(191,149,64,.5)", lineHeight: 1.8 }}>
                        <Icon name="info" size={14} />
                        {L("مبالغ دقیقاً همان چیزی هستند که به کیف پول‌ها اعمال می‌شود و در دفتر تراکنش ثبت می‌گردد.")}
                      </span>

                      {formError ? <AdminError message={formError} /> : null}

                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          disabled={busyId === selected.id}
                          onClick={() => void resolve(selected, true)}
                          className="vodda-tappable"
                          style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "11px 12px", borderRadius: 12, border: `1px solid ${colors.sand200}`, background: colors.surface, color: colors.danger, fontSize: 12.5, fontWeight: 800, fontFamily: typography.fontFamily, cursor: busyId === selected.id ? "wait" : "pointer", opacity: busyId === selected.id ? 0.7 : 1 }}
                        >
                          <Icon name="x" size={15} />
                          {L("رد ادعا")}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === selected.id}
                          onClick={() => void resolve(selected, false)}
                          className="vodda-tappable"
                          style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "11px 12px", borderRadius: 12, border: 0, background: "linear-gradient(145deg, #43b07f, #2e8f5c)", color: "#ffffff", fontSize: 12.5, fontWeight: 800, fontFamily: typography.fontFamily, cursor: busyId === selected.id ? "wait" : "pointer", opacity: busyId === selected.id ? 0.7 : 1 }}
                        >
                          <Icon name="check" size={15} />
                          {busyId === selected.id ? L("در حال ثبت…") : L("ثبت تأیید و اعمال")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: "grid", marginTop: 4 }}>
                      <AdminKeyValue label={L("پاسخ رسیدگی")}>{selected.resolution || "—"}</AdminKeyValue>
                      <AdminKeyValue label={L("مبلغ بازگشتی")}>{faToman(selected.refundAmount)}</AdminKeyValue>
                      <AdminKeyValue label={L("کمک هزینه")}>{faToman(selected.compensation)}</AdminKeyValue>
                      <AdminKeyValue label={L("سهم استاد")}>{faToman(selected.teacherShare)}</AdminKeyValue>
                      <AdminKeyValue label={L("تاریخ رسیدگی")}>{faDateTime(selected.updatedAt)}</AdminKeyValue>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
