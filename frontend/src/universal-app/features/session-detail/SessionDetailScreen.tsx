"use client";

// صفحهٔ جزئیات جلسه — برای هر دو نقش (قرآن‌آموز و استاد):
// کادر وضعیت با حاشیهٔ برجسته، مشخصات کامل جلسه، چت هماهنگی طرفین،
// شروع کلاس تصویری، تأیید/رد برای استاد، پایان جلسه و نظرسنجی برای شاگرد.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  SectionHeader,
  Sheet,
  StatusPill,
  colors,
  gradients,
  radii,
  shadows,
  spacing,
  typography,
} from "../../ui";
import { messageOf } from "../../ui/errorMessage";
import { showToast } from "../../ui/toast";
import { BLE_BOT_URL, getBaleDeepLink, getBaleVCLink, openBaleLink } from "../bale/api";
import { formatWalletAmount } from "../wallet/WalletTransactionCard";
import { localizedDigits } from "../../ui/persian";
import { formatAppDate, formatAppDateTime } from "../../ui/jalali";
import { createSessionReview } from "../sessions/api";
import {
  EMPTY_REVIEW_FACTOR_SCORES,
  reviewFactorsComplete,
  ReviewFactorStars,
  type ReviewFactorScores,
} from "../sessions/ReviewFactorStars";
import {
  acceptTeacherSession,
  answerBaleCall,
  cancelSessionAsLearner,
  cancelSessionAsTeacher,
  completeTeacherSession,
  getBaleCallStatus,
  getBbbJoin,
  getRefundPreview,
  getSessionDetail,
  getSessionDisputes,
  getSessionMessages,
  getTeacherUnseenSessionCount,
  isMyMessage,
  openSessionDispute,
  proposeBaleCall,
  proposeSessionReschedule,
  rejectTeacherSession,
  respondSessionReschedule,
  sendSessionMessage,
  withdrawBaleCall,
  withdrawSessionReschedule,
  type DisputeReason,
  type RefundPreviewData,
  type SessionDetailData,
  type SessionDisputeData,
  type SessionMessageData,
} from "./api";
import { LiveRoom } from "./LiveRoom";
import { SessionChat } from "./SessionChat";
import { useAppearance } from "../../ui/appearance";
import type { TranslationKey } from "../../i18n";
import { VODDA_LIVE_ROOM_ENABLED } from "../../../lib/feature-flags";

function statusLabel(status: string, t: (key: TranslationKey) => string): string {
  switch (status) {
    case "pending": return t("status_pending");
    case "confirmed": return t("status_confirmed");
    case "done": return t("status_done");
    case "canceled": return t("status_canceled");
    case "awaiting_payment": return t("status_awaiting_payment");
    default: return status;
  }
}

function officialTime(detail: SessionDetailData, lang: "fa" | "en", L: (text: string) => string): string {
  if (!detail.localDate || !detail.localStart || !detail.localEnd) {
    return L("زمان رسمی جلسه دریافت نشد");
  }
  return `${formatAppDate(detail.localDate, lang)} · ${L("{a} تا {b}")
    .replace("{a}", localizedDigits(detail.localStart, lang))
    .replace("{b}", localizedDigits(detail.localEnd, lang))}`;
}

function startMs(detail: SessionDetailData): number {
  return Date.parse(detail.scheduledAt);
}

/* ─── پالت رسمی آیکون بله (هم‌خانوادهٔ بنر ربات) ─── */
const BALE_GRADIENT = "linear-gradient(120deg, #3E9C81 0%, #4A8A95 48%, #362569 100%)";
const BALE_PURPLE = "#362569";
const BALE_PANEL = "linear-gradient(150deg, #f3fbf8 0%, #eef5f7 48%, #f3f0fa 100%)";

/** برچسب فارسی نوع تماس بله برای پیشنهاد جلسه. */
function baleCallKindLabel(kind: string, L: (text: string) => string): string {
  return kind === "voice" ? L("تماس صوتی بله") : L("تماس تصویری بله");
}

/** دکمهٔ قرصی با گرادیان رسمی بله — ورود تمیز و برجسته به جریان جلسه در بله. */
function BaleGradientButton({
  loading,
  onClick,
  children,
  ariaLabel,
}: {
  loading?: boolean;
  onClick: () => void;
  children: ReactNode;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      aria-label={ariaLabel}
      className="vodda-tappable"
      style={{
        width: "100%",
        minHeight: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        border: 0,
        borderRadius: 16,
        cursor: loading ? "wait" : "pointer",
        fontFamily: typography.fontFamily,
        fontSize: 13.5,
        fontWeight: 900,
        color: "#ffffff",
        background: BALE_GRADIENT,
        boxShadow: "0 8px 20px rgba(54, 37, 105, .32), inset 0 1px 0 rgba(255, 255, 255, .28)",
        opacity: loading ? 0.75 : 1,
      }}
    >
      {loading ? <Icon name="refresh" size={17} /> : children}
    </button>
  );
}

/** پنجرهٔ ورود به کلاس تصویری: ۱۰ دقیقه قبل از شروع تا بعد از پایان. */
function canJoinVideo(detail: SessionDetailData): boolean {
  const start = startMs(detail);
  if (detail.status !== "confirmed" || Number.isNaN(start)) return false;
  return Date.now() >= start - 10 * 60_000;
}

/** پایان جلسه از لحظهٔ باز شدن پنجرهٔ ورود (۱۰ دقیقه قبل از شروع) مجاز است —
 *  استاد می‌تواند کلاس را همان‌جا که برگزار شد همین‌حال ثبت و پایان دهد. */
function canEndSession(detail: SessionDetailData): boolean {
  const start = startMs(detail);
  if (detail.status !== "confirmed" || Number.isNaN(start)) return false;
  return Date.now() >= start - 10 * 60_000;
}

/** برچسب و آیکون نوع جلسهٔ آنلاین — تلفنی/متنی/تصویری. */
function modeBadge(mode: string): { label: string; icon: "phone" | "message" | "video" } | null {
  if (mode === "voice") return { label: "جلسهٔ تلفنی و صوتی", icon: "phone" };
  if (mode === "text") return { label: "جلسهٔ متنی (چت)", icon: "message" };
  if (mode === "video") return { label: "جلسهٔ تصویری", icon: "video" };
  return null;
}

function timeHint(detail: SessionDetailData, lang: "fa" | "en", L: (text: string) => string): string {
  const start = startMs(detail);
  if (Number.isNaN(start)) return "";
  const diff = start - Date.now();
  if (diff <= 0) return "";
  const minutes = Math.ceil(diff / 60_000);
  if (minutes <= 60) return L("شروع کلاس تا {n} دقیقه دیگر").replace("{n}", localizedDigits(minutes, lang));
  return L("شروع کلاس {date} ساعت {time}")
    .replace("{date}", formatAppDate(detail.localDate, lang))
    .replace("{time}", localizedDigits(detail.localStart, lang));
}

/* ─────────────────────────  اعتراض و رسیدگی (فاز ۱)  ───────────────────────── */

const DISPUTE_REASONS: Array<{ slug: DisputeReason; label: string }> = [
  { slug: "teacher_absent", label: "غیبت استاد" },
  { slug: "learner_absent", label: "غیبت من" },
  { slug: "quality_issue", label: "کیفیت جلسه" },
  { slug: "refund_request", label: "درخواست بازگشت وجه" },
  { slug: "other", label: "موضوع دیگر" },
];

function disputeReasonLabel(reason: string): string {
  return DISPUTE_REASONS.find((option) => option.slug === reason)?.label ?? "موضوع دیگر";
}

/** رنگ چیپ وضعیت اعتراض — باز: طلایی، در حال بررسی: خنثی، حل‌شده: سبز، رد‌شده: قرمز. */
function disputeStatusChip(status: string): { label: string; ink: string; background: string; border: string } {
  switch (status) {
    case "open":
      return { label: "در انتظار بررسی", ink: colors.goldDark, background: colors.goldBackground, border: colors.goldSoft };
    case "in_review":
      return { label: "در حال بررسی", ink: colors.inkSecondary, background: colors.surfaceSoft, border: colors.sand200 };
    case "resolved":
      return { label: "حل شد", ink: colors.greenDeep, background: colors.greenBackground, border: colors.greenBorder };
    case "rejected":
      return { label: "رد شد", ink: colors.danger, background: colors.dangerBackground, border: "rgba(166,81,81,.3)" };
    default:
      return { label: status, ink: colors.inkSecondary, background: colors.surfaceSoft, border: colors.sand200 };
  }
}

/** بخش اعتراض برای هر دو نقش — پس از پایان/لغو، یا در جلسهٔ تأییدشدهٔ گذشته از موعد. */
function canOpenDisputeSection(detail: SessionDetailData): boolean {
  if (detail.status === "done" || detail.status === "canceled") return true;
  if (detail.status !== "confirmed") return false;
  const start = startMs(detail);
  return !Number.isNaN(start) && Date.now() >= start;
}

/** چیپ مبلغ نتیجهٔ رسیدگی — فقط وقتی مبلغ مثبت است نمایش داده می‌شود. */
function DisputeAmountChip({ label, value }: { label: string; value: number }) {
  const { L, lang } = useAppearance();
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "4px 10px",
        borderRadius: 10,
        background: colors.surface,
        border: `1px solid ${colors.sand150}`,
        fontSize: 11.5,
        fontWeight: 700,
        color: colors.inkSecondary,
      }}
    >
      {L(label)}
      <strong style={{ color: colors.olive700, fontWeight: 800 }}>
        {localizedDigits(formatWalletAmount(value), lang)}
      </strong>
      {L("تومان")}
    </span>
  );
}

/* ─────────────────────────  چت هماهنگی  ───────────────────────── */

function CoordinationChat({
  detail,
  messages,
  sending,
  onSend,
  peerLabel,
}: {
  detail: SessionDetailData;
  messages: SessionMessageData[];
  sending: boolean;
  onSend: (body: string) => void;
  peerLabel: string;
}) {
  const [draft, setDraft] = useState("");
  const { L, N } = useAppearance();
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const body = bodyRef.current;
    if (body) body.scrollTop = body.scrollHeight;
  }, [messages.length]);

  const submit = () => {
    const text = draft.trim();
    if (!text || sending) return;
    onSend(text);
    setDraft("");
  };

  return (
    <section aria-label={L("چت هماهنگی جلسه")} style={{ display: "grid", gap: 10 }}>
      <SectionHeader title={L("چت هماهنگی")} description={L("برای هماهنگی شروع جلسه، پیام‌های شما اینجا رد و بدل می‌شود.")} />
      <Card style={{ display: "grid", gap: 0, padding: 0, overflow: "hidden" }}>
        <div
          ref={bodyRef}
          style={{
            maxHeight: 300,
            overflowY: "auto",
            display: "grid",
            gap: 8,
            alignContent: "start",
            padding: 14,
            background: colors.sand50,
          }}
        >
          {messages.length === 0 ? (
            <p style={{ margin: "8px 0", textAlign: "center", fontSize: 12, color: colors.inkMuted }}>
              {L("هنوز پیامی رد و بدل نشده؛ اولین پیام را بفرستید.")}
            </p>
          ) : null}
          {messages.map((message) => {
            const mine = isMyMessage(message, detail);
            return (
              <div
                key={message.id}
                style={{
                  maxWidth: "84%",
                  justifySelf: mine ? "start" : "end",
                  display: "grid",
                  gap: 2,
                }}
              >
                <span
                  style={{
                    display: "block",
                    fontSize: 12.5,
                    lineHeight: 1.9,
                    color: colors.ink,
                    background: mine ? colors.olive50 : colors.surface,
                    border: `1px solid ${mine ? colors.olive100 : colors.sand150}`,
                    borderRadius: 14,
                    padding: "8px 12px",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                >
                  {message.body}
                </span>
                <span style={{ fontSize: 9.5, color: colors.inkFaint, textAlign: mine ? "right" : "left" }}>
                  {mine ? L("شما") : N(peerLabel)}
                </span>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 8, padding: 10, borderTop: `1px solid ${colors.sand150}`, background: colors.surface }}>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submit();
              }
            }}
            maxLength={1000}
            aria-label={L("متن پیام هماهنگی")}
            placeholder={L("پیام خود را بنویسید…")}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              borderRadius: 14,
              border: `1px solid ${colors.sand200}`,
              background: colors.sand50,
              color: colors.ink,
              padding: "0 14px",
              fontFamily: typography.fontFamily,
              fontSize: 13,
            }}
          />
          <Button onClick={submit} loading={sending} style={{ minHeight: 44, padding: "0 18px" }} aria-label={L("ارسال پیام")}>
            <Icon name="chevronL" size={18} />
          </Button>
        </div>
      </Card>
    </section>
  );
}

/* ─────────────────────────  صفحهٔ اصلی  ───────────────────────── */

export function SessionDetailScreen({
  sessionId,
  config,
  onRoleResolved,
}: {
  sessionId: string;
  config: UniversalAppConfig;
  onRoleResolved?: (role: "learner" | "teacher") => void;
}) {
  const runtime = usePlatform();
  const { t, L, lang, N } = useAppearance();
  const id = Number.parseInt(sessionId, 10);
  const [detail, setDetail] = useState<SessionDetailData | null>(null);
  const [messages, setMessages] = useState<SessionMessageData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [liveOpen, setLiveOpen] = useState(false);
  const [bbbBusy, setBbbBusy] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // برگزاری جلسه در بله — شیت انتخاب نوع تماس + وضعیت مشغولی جریان بله
  const [baleChoiceOpen, setBaleChoiceOpen] = useState(false);
  const [baleBusy, setBaleBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [sending, setSending] = useState(false);

  // فاز ۱ — لغو پلکانی، لغو استاد و جابجایی جلسه
  const [teacherCancelOpen, setTeacherCancelOpen] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<RefundPreviewData | null>(null);
  const [cancelPreviewLoading, setCancelPreviewLoading] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  // فاز ۱ — اعتراض و رسیدگی
  const [disputes, setDisputes] = useState<SessionDisputeData[]>([]);
  const [disputesLoading, setDisputesLoading] = useState(false);
  const [disputeSheetOpen, setDisputeSheetOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState<DisputeReason | "">("");
  const [disputeText, setDisputeText] = useState("");

  // نقش نمایشگر به پوستهٔ اپ گزارش می‌شود تا ناوبری استاد/شاگرد درست باشد.
  useEffect(() => {
    if (detail) onRoleResolved?.(detail.viewerRole === "admin" ? "teacher" : detail.viewerRole);
  }, [detail, onRoleResolved]);

  // نظرسنجی شاگرد بعد از جلسه
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  // امتیازهای چندعاملی (کیفیت/وقت/تعامل) — POST /reviews هر سه را الزام می‌کند
  const [factorScores, setFactorScores] = useState<ReviewFactorScores>(EMPTY_REVIEW_FACTOR_SCORES);

  const load = useCallback(async () => {
    if (!Number.isInteger(id) || id <= 0) {
      setError(L("شناسه جلسه نامعتبر است."));
      setLoading(false);
      return;
    }
    try {
      const next = await getSessionDetail(runtime, id);
      setDetail(next);
      setError(null);
    } catch (loadError) {
      setError(messageOf(loadError));
    } finally {
      setLoading(false);
    }
  }, [id, runtime]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMessages = useCallback(async () => {
    if (!Number.isInteger(id) || id <= 0) return;
    try {
      setMessages(await getSessionMessages(runtime, id));
    } catch {
      // خطای موقت چت — دور بعد تلاش می‌شود
    }
  }, [id, runtime]);

  // نظرسنجی پیام‌ها: چت جلسهٔ متنی زنده‌تر است (۴ ثانیه)، چت هماهنگی ۱۰ ثانیه.
  const messagePollMs = detail?.mode === "text" ? 4_000 : 10_000;
  useEffect(() => {
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(), messagePollMs);
    return () => window.clearInterval(timer);
  }, [loadMessages, messagePollMs]);

  // کمینهٔ تاریخ فرم جابجایی — امروز به وقت محلی مرورگر (ورودی date میلادی است)
  const todayLocal = useMemo(() => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }, []);

  // اعتراض‌های جلسه — پس از پایان/لغو (یا موعدهٔ گذشتهٔ جلسهٔ تأییدشده) بارگیری می‌شود
  const loadDisputes = useCallback(async () => {
    if (!Number.isInteger(id) || id <= 0) return;
    setDisputesLoading(true);
    try {
      setDisputes(await getSessionDisputes(runtime, id));
    } catch {
      // فهرست اعتراضات اختیاری است — خطا نادیده گرفته می‌شود
    } finally {
      setDisputesLoading(false);
    }
  }, [id, runtime]);

  useEffect(() => {
    if (detail && canOpenDisputeSection(detail)) void loadDisputes();
  }, [detail, loadDisputes]);

  // پیش‌نمایش سیاست لغو پلکانی — با باز شدن شیت لغو (قرآن‌آموز) از بک‌اند گرفته می‌شود
  useEffect(() => {
    if (!cancelOpen || !detail) return;
    let active = true;
    setCancelPreview(null);
    setCancelPreviewLoading(true);
    getRefundPreview(runtime, detail.id)
      .then((preview) => {
        if (active) setCancelPreview(preview);
      })
      .catch(() => {
        // پیش‌نمایش کمک‌محتواست — بدون آن هم لغو ممکن است
      })
      .finally(() => {
        if (active) setCancelPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cancelOpen, detail, runtime]);

  // جلسه در بله — اگر طرف مقابل از ربات یا اپ پاسخ داد، صفحه به‌صورت خودکار تازه می‌شود
  useEffect(() => {
    if (!detail || detail.baleCallStatus !== "pending") return;
    const timer = window.setInterval(async () => {
      const status = await getBaleCallStatus(runtime, detail.id);
      if (status && status !== "pending") void load();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [detail, runtime, load]);

  // کلاس کامل بیگ‌بلوباتن — URL امضاشده از سرور گرفته و در مرورگر باز می‌شود
  // (اپ: مرورگر سیستم؛ وب: تب جدید). برگزاری جلسات تصویری فعلاً فقط روی
  // بیگ‌بلوباتن است؛ اتاق P2P وُدّا پنهان ولی دست‌نخورده مانده (پرچم feature-flags).
  const openBbb = useCallback(async () => {
    if (!detail) return;
    setBbbBusy(true);
    try {
      const join = await getBbbJoin(runtime, detail.id);
      setActionError(null);
      const opened = window.open(join.joinUrl, "_blank");
      if (!opened) setActionError(t("session_bbb_popup_blocked"));
    } catch (bbbError) {
      setActionError(messageOf(bbbError));
    } finally {
      setBbbBusy(false);
    }
  }, [detail, runtime, L, t]);

  // جلسه در بله — ورود به گفت‌وگوی ربات (پیوند عمیق یک‌بارمصرف)
  const openBaleChat = useCallback(async () => {
    if (!detail) return;
    setBaleBusy(true);
    try {
      const url = await getBaleDeepLink(runtime);
      openBaleLink(url || BLE_BOT_URL);
    } catch {
      openBaleLink(BLE_BOT_URL);
    } finally {
      setBaleBusy(false);
    }
  }, [detail, runtime]);

  // جلسه در بله — کارت مخاطب و راهنمای تماس (جریان واسطه‌گری VC)
  const openBaleMediation = useCallback(async () => {
    if (!detail) return;
    setBaleBusy(true);
    try {
      const url = await getBaleVCLink(runtime, detail.id);
      if (url) openBaleLink(url);
      else showToast(L("کارت مخاطب در بله آماده نشد؛ از «ورود به گفت‌وگوی بله» استفاده کنید."), "info");
    } catch {
      showToast(L("کارت مخاطب در بله آماده نشد؛ از «ورود به گفت‌وگوی بله» استفاده کنید."), "info");
    } finally {
      setBaleBusy(false);
    }
  }, [detail, runtime, L]);

  async function runAction(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await action();
      await load();
      void getTeacherUnseenSessionCount(runtime).catch(() => 0);
    } catch (actionFailure) {
      setActionError(messageOf(actionFailure));
    } finally {
      setBusy(false);
    }
  }

  async function submitMessage(body: string) {
    setSending(true);
    try {
      await sendSessionMessage(runtime, id, body);
      await loadMessages();
    } catch (sendError) {
      setActionError(messageOf(sendError));
    } finally {
      setSending(false);
    }
  }

  async function submitReview() {
    if (!detail || reviewSaving) return;
    setReviewSaving(true);
    setReviewError(null);
    try {
      await createSessionReview(runtime, {
        sessionId: detail.id,
        rating,
        text: reviewText,
        qualityScore: factorScores.qualityScore,
        punctualityScore: factorScores.punctualityScore,
        interactionScore: factorScores.interactionScore,
      });
      setSurveyOpen(false);
      await load();
    } catch (reviewFailure) {
      setReviewError(messageOf(reviewFailure));
    } finally {
      setReviewSaving(false);
    }
  }

  if (loading) {
    return <LoadingState label={L("در حال دریافت جزئیات جلسه…")} style={{ minHeight: 220 }} />;
  }

  if (error || !detail) {
    return (
      <ErrorState
        title={L("جزئیات جلسه دریافت نشد")}
        description={error ? L(error) : L("این جلسه در دسترس شما نیست.")}
        action={
          <Button onClick={() => navigateApp("/sessions", config)}>{L("بازگشت به جلسات")}</Button>
        }
      />
    );
  }

  const isTeacher = detail.viewerRole === "teacher" || detail.viewerRole === "admin";
  const isLearner = detail.viewerRole === "learner";
  const peerLabel = isTeacher ? detail.learnerName : detail.teacherName;
  const peerAvatar = isTeacher ? detail.learnerAvatar : detail.teacherAvatar;
  const joinReady = canJoinVideo(detail);
  const endReady = canEndSession(detail);
  const hint = timeHint(detail, lang, L);
  // اتاق وُدّا فقط در حالت صوتی (تماس امن) یا با فعال‌شدن پرچم دیده می‌شود؛
  // در حالت تصویری، برگزاری کلاس فعلاً فقط از مسیر بیگ‌بلوباتن است.
  const voddaRoomVisible = VODDA_LIVE_ROOM_ENABLED || detail.mode === "voice";
  const showSurvey = isLearner && detail.status === "done" && !detail.rated;
  // فاز ۱ — جابجایی جلسه: پیشنهاددهنده دکمهٔ پس‌گرفتن دارد، طرف مقابل تأیید/رد
  const rescheduleProposerIsMe =
    (detail.rescheduleProposedBy === "learner" && isLearner) ||
    (detail.rescheduleProposedBy === "teacher" && isTeacher);
  const rescheduleActive =
    Boolean(detail.rescheduleNewAt) &&
    (detail.status === "pending" || detail.status === "confirmed");
  // برگزاری جلسه در بله — پیشنهاددهنده، آیکون نوع تماس و نمایش کارت
  const baleCallProposerIsMe =
    (detail.baleCallProposedBy === "learner" && isLearner) ||
    (detail.baleCallProposedBy === "teacher" && isTeacher);
  const baleCallLive = detail.baleCallStatus === "pending" || detail.baleCallStatus === "accepted";
  const baleCallIcon: "phone" | "video" = detail.baleCallKind === "voice" ? "phone" : "video";
  const baleCallCardVisible =
    detail.status === "pending" || detail.status === "confirmed";
  // فاز ۱ — اعتراض‌ها: ثبت گزارش جدید فقط وقتی اعتراضِ باز/در‌حال‌بررسی وجود ندارد
  const canFileDispute = !disputes.some((item) => item.status === "open" || item.status === "in_review");
  const factorsComplete = reviewFactorsComplete(factorScores);

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.xl }}>
      {/* کادر وضعیت با حاشیهٔ برجسته */}
      <div
        role="status"
        aria-label={L("وضعیت جلسه: {n}").replace("{n}", statusLabel(detail.status, t))}
        className="vodda-enter"
        style={{
          position: "relative",
          overflow: "hidden",
          display: "grid",
          gap: 14,
          padding: 18,
          borderRadius: 26,
          border: `1.5px solid ${detail.status === "canceled" ? colors.sand200 : colors.goldSoft}`,
          background:
            detail.status === "canceled"
              ? colors.surface
              : gradients.goldPanel,
          boxShadow: "0 0 0 4px rgba(231,213,168,.18), 0 14px 30px rgba(139,104,31,.10)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
          <StatusPill status={detail.status} label={statusLabel(detail.status, t)} />
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {detail.instant ? (
              <span
                aria-label={L("جلسهٔ فوری")}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 4,
                  padding: "4px 10px", borderRadius: radii.pill,
                  background: gradients.goldRich, color: colors.onOlive, fontSize: 10.5, fontWeight: 800,
                  boxShadow: "0 3px 8px rgba(139,104,31,.35)",
                }}
              >
                <Icon name="sparkle" size={12} stroke={2.2} />
                {L("جلسهٔ فوری")}
              </span>
            ) : null}
            <span style={{ fontSize: 11.5, color: colors.inkMuted, fontWeight: 700 }}>
              {L("{n} دقیقه").replace("{n}", localizedDigits(detail.duration, lang))}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Avatar name={L(peerLabel)} src={peerAvatar || undefined} size={48} ring tone="gold" />
          <div style={{ minWidth: 0, flex: 1 }}>
            <strong style={{ display: "block", fontSize: 15, fontWeight: 900, color: colors.ink }}>{L(peerLabel)}</strong>
            <span style={{ display: "block", marginTop: 3, fontSize: 13, color: colors.inkSecondary }}>
              {isTeacher ? L("قرآن‌آموز") : L("استاد")} {L("· جلسهٔ {n}").replace("{n}", L(detail.service || "قرآن"))}
            </span>
          </div>
        </div>

        {modeBadge(detail.mode) ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              padding: "9px 12px",
              borderRadius: 12,
              background: colors.greenBackground,
              border: `1px solid ${colors.greenBorder}`,
              color: colors.greenInk,
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            <Icon name={modeBadge(detail.mode)!.icon} size={15} style={{ flex: "0 0 auto", color: colors.greenDeep }} />
            {L(modeBadge(detail.mode)!.label)}
            {detail.mode === "voice" ? (
              <span style={{ fontSize: 10.5, fontWeight: 700, opacity: 0.85 }}>· {L("شمارهٔ شما هرگز نمایش داده نمی‌شود")}</span>
            ) : null}
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            padding: "12px 14px",
            borderRadius: 14,
            background: "var(--v-veil-strong, rgba(255,255,255,.75))",
            border: `1px solid ${colors.sand150}`,
            color: colors.inkSecondary,
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          <Icon name="calendar" size={16} style={{ flex: "0 0 auto", color: colors.goldDark }} />
          {officialTime(detail, lang, L)}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div style={{ display: "grid", gap: 3, padding: "10px 13px", borderRadius: 14, background: colors.surface, border: `1px solid ${colors.sand150}` }}>
            <span style={{ fontSize: 10.5, color: colors.inkMuted, fontWeight: 700 }}>{L("مبلغ جلسه")}</span>
            <strong style={{ fontSize: 13.5, fontWeight: 800, color: colors.olive700 }}>
              {detail.price === 0 ? L("رایگان") : L("{n} تومان").replace("{n}", localizedDigits(formatWalletAmount(detail.price), lang))}
            </strong>
          </div>
          <div style={{ display: "grid", gap: 3, padding: "10px 13px", borderRadius: 14, background: colors.surface, border: `1px solid ${colors.sand150}` }}>
            <span style={{ fontSize: 10.5, color: colors.inkMuted, fontWeight: 700 }}>{L("شناسه جلسه")}</span>
            <strong style={{ fontSize: 13.5, fontWeight: 800, color: colors.ink }}>#{localizedDigits(detail.id, lang)}</strong>
          </div>
        </div>

        {detail.note ? (
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 2, color: colors.inkSecondary, background: colors.sand50, borderRadius: 12, padding: "9px 12px" }}>
            {L("یادداشت: {n}").replace("{n}", L(detail.note))}
          </p>
        ) : null}
        {detail.rejectNote ? (
          <p style={{ margin: 0, fontSize: 12.5, color: colors.danger, background: "rgba(179,64,58,.08)", borderRadius: 12, padding: "9px 12px" }}>
            {L("دلیل رد: {n}").replace("{n}", detail.rejectNote)}
          </p>
        ) : null}
      </div>

      {/* فاز ۱ — پیشنهاد جابجایی جلسه: قطعی شدن زمان جدید فقط با تأیید طرف مقابل */}
      {detail.rescheduleNewAt && rescheduleActive ? (
        <Card
          role="status"
          style={{
            display: "grid",
            gap: 10,
            padding: 16,
            borderRadius: 22,
            border: `1.5px solid ${colors.goldSoft}`,
            background: gradients.goldPanel,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                width: 42,
                height: 42,
                display: "grid",
                placeItems: "center",
                borderRadius: 14,
                flex: "0 0 42px",
                background: colors.goldBackground,
                border: `1px solid ${colors.goldSoft}`,
                color: colors.goldDark,
              }}
            >
              <Icon name="calendar" size={21} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: colors.goldInk }}>
                {L("پیشنهاد جابجایی جلسه")}
              </strong>
              <span style={{ display: "block", fontSize: 11.5, color: colors.goldInkSoft, marginTop: 1 }}>
                {detail.rescheduleProposedBy === "learner"
                  ? L("پیشنهاد از سوی قرآن‌آموز")
                  : L("پیشنهاد از سوی استاد")}
              </span>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              padding: "12px 14px",
              borderRadius: 14,
              background: colors.surface,
              border: `1px solid ${colors.sand150}`,
              color: colors.ink,
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            <Icon name="clock" size={16} style={{ flex: "0 0 auto", color: colors.goldDark }} />
            {formatAppDateTime(detail.rescheduleNewAt, lang, { withWeekday: true })}
          </div>
          {rescheduleProposerIsMe ? (
            <>
              <span style={{ fontSize: 11.5, color: colors.inkMuted, lineHeight: 1.9 }}>
                {L("شما این پیشنهاد را ثبت کرده‌اید؛ تا پاسخ طرف مقابل می‌توانید آن را پس بگیرید.")}
              </span>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => void runAction(() => withdrawSessionReschedule(runtime, detail.id))}
              >
                <Icon name="refresh" size={17} />
                {L("پس گرفتن پیشنهاد")}
              </Button>
            </>
          ) : (
            <>
              <span style={{ fontSize: 11.5, color: colors.inkMuted, lineHeight: 1.9 }}>
                {L("زمان جدید به‌محض تأیید قطعی می‌شود.")}
              </span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() => void runAction(() => respondSessionReschedule(runtime, detail.id, false))}
                >
                  <Icon name="x" size={16} />
                  {L("رد پیشنهاد")}
                </Button>
                <Button
                  loading={busy}
                  onClick={() => void runAction(() => respondSessionReschedule(runtime, detail.id, true))}
                >
                  <Icon name="checkCircle" size={17} />
                  {L("تأیید زمان جدید")}
                </Button>
              </div>
            </>
          )}
        </Card>
      ) : null}

      {/* برگزاری جلسه در بله — پیشنهاد دوطرفه با پذیرش اجباری طرف مقابل؛
          با پذیرش، ربات مخاطب طرف مقابل را برای تماس صوتی/تصویری به چت هر دو طرف می‌فرستد */}
      {baleCallCardVisible ? (
        <Card
          role="status"
          aria-label={L("برگزاری جلسه در بله")}
          style={{
            display: "grid",
            gap: 10,
            padding: 16,
            borderRadius: 22,
            border: "1.5px solid rgba(54, 37, 105, .22)",
            background: BALE_PANEL,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              aria-hidden="true"
              style={{
                width: 42,
                height: 42,
                display: "grid",
                placeItems: "center",
                borderRadius: 14,
                flex: "0 0 42px",
                background: BALE_GRADIENT,
                color: "#ffffff",
                boxShadow: "0 6px 14px rgba(54, 37, 105, .28)",
              }}
            >
              <Icon name={baleCallIcon} size={21} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: colors.ink }}>
                {detail.baleCallStatus === "accepted"
                  ? L("جلسه در بله آماده است")
                  : detail.baleCallStatus === "pending"
                    ? baleCallProposerIsMe
                      ? L("پیشنهاد شما در انتظار پذیرش است")
                      : L("درخواست برگزاری جلسه در بله")
                    : L("برگزاری جلسه در بله")}
              </strong>
              <span style={{ display: "block", fontSize: 11.5, color: "rgba(56, 47, 77, .8)", marginTop: 1, lineHeight: 1.8 }}>
                {detail.baleCallStatus === "accepted"
                  ? L("کارت مخاطب طرف مقابل به چت ربات بله ارسال شد؛ روی کارت بزنید و تماس را شروع کنید.")
                  : detail.baleCallStatus === "pending"
                    ? baleCallProposerIsMe
                      ? L("پس از پذیرش {n}، کارت مخاطب برای تماس به چت بلهٔ شما می‌آید.").replace("{n}", peerLabel)
                      : L("{n} پیشنهاد کرده این جلسه با {k} در بله برگزار شود.").replace("{n}", peerLabel).replace("{k}", baleCallKindLabel(detail.baleCallKind, L))
                    : L("تماس صوتی و تصویری رایگان پیام‌رسان بله — پیشنهاد شما به طرف مقابل می‌رود و با پذیرش او، مخاطب‌ها به هر دو طرف می‌رسد.")}
              </span>
            </div>
            {detail.baleCallStatus === "pending" ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "4px 10px",
                  borderRadius: 999,
                  flex: "0 0 auto",
                  fontSize: 10.5,
                  fontWeight: 800,
                  color: BALE_PURPLE,
                  background: "rgba(54, 37, 105, .08)",
                  border: "1px solid rgba(54, 37, 105, .24)",
                  whiteSpace: "nowrap",
                }}
              >
                {L("در انتظار پذیرش")}
              </span>
            ) : detail.baleCallStatus === "accepted" ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "4px 10px",
                  borderRadius: 999,
                  flex: "0 0 auto",
                  fontSize: 10.5,
                  fontWeight: 800,
                  color: "#1F7A5C",
                  background: "rgba(111, 193, 166, .20)",
                  border: "1px solid rgba(31, 122, 92, .30)",
                  whiteSpace: "nowrap",
                }}
              >
                {L("آمادهٔ تماس")}
              </span>
            ) : null}
          </div>

          {baleCallLive ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                padding: "10px 13px",
                borderRadius: 13,
                background: "rgba(255, 255, 255, .8)",
                border: `1px solid ${colors.sand150}`,
                color: colors.ink,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <Icon name={baleCallIcon} size={15} style={{ flex: "0 0 auto", color: BALE_PURPLE }} />
              {baleCallKindLabel(detail.baleCallKind, L)}
              <span style={{ fontSize: 10.5, color: colors.inkMuted, fontWeight: 700 }}>
                · {L("جلسهٔ #{n}").replace("{n}", localizedDigits(detail.id, lang))}
              </span>
            </div>
          ) : null}

          {detail.baleCallStatus === "accepted" ? (
            <>
              <BaleGradientButton
                loading={baleBusy}
                onClick={() => void openBaleChat()}
                ariaLabel={L("ورود به گفت‌وگوی ربات بله")}
              >
                <Icon name="message" size={17} />
                {L("ورود به گفت‌وگوی بله")}
              </BaleGradientButton>
              <Button
                variant="secondary"
                fullWidth
                loading={baleBusy}
                disabled={baleBusy}
                onClick={() => void openBaleMediation()}
                style={{ minHeight: 46 }}
              >
                <Icon name="video" size={17} />
                {L("کارت مخاطب و راهنمای تماس")}
              </Button>
            </>
          ) : detail.baleCallStatus === "pending" ? (
            baleCallProposerIsMe ? (
              <Button
                variant="secondary"
                fullWidth
                loading={busy}
                onClick={() =>
                  void runAction(async () => {
                    await withdrawBaleCall(runtime, detail.id);
                    showToast(L("پیشنهاد پس گرفته شد؛ به طرف مقابل اطلاع داده شد."), "info");
                  })
                }
              >
                <Icon name="refresh" size={17} />
                {L("پس گرفتن پیشنهاد")}
              </Button>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await answerBaleCall(runtime, detail.id, false);
                      showToast(L("پیشنهاد رد شد؛ به پیشنهاددهنده اطلاع داده شد."), "info");
                    })
                  }
                >
                  <Icon name="x" size={16} />
                  {L("رد")}
                </Button>
                <Button
                  loading={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await answerBaleCall(runtime, detail.id, true);
                      showToast(L("پذیرش ثبت شد؛ کارت مخاطب به چت ربات بله ارسال شد."));
                    })
                  }
                >
                  <Icon name="checkCircle" size={17} />
                  {L("پذیرش")}
                </Button>
              </div>
            )
          ) : (
            <BaleGradientButton
              loading={baleBusy}
              onClick={() => setBaleChoiceOpen(true)}
              ariaLabel={L("پیشنهاد برگزاری جلسه در بله")}
            >
              <Icon name="video" size={17} />
              {detail.baleCallStatus ? L("پیشنهاد جدید در بله") : L("پیشنهاد برگزاری در بله")}
            </BaleGradientButton>
          )}

          {detail.baleCallStatus === "rejected" ? (
            <span style={{ fontSize: 11, color: colors.inkMuted, textAlign: "center" }}>
              {L("پیشنهاد قبلی رد شد؛ می‌توانید هر زمان پیشنهاد تازه‌ای بدهید.")}
            </span>
          ) : detail.baleCallStatus === "canceled" ? (
            <span style={{ fontSize: 11, color: colors.inkMuted, textAlign: "center" }}>
              {L("پیشنهاد قبلی پس گرفته شد؛ می‌توانید دوباره پیشنهاد بدهید.")}
            </span>
          ) : null}
        </Card>
      ) : null}

      {actionError ? (
        <p role="alert" style={{ margin: 0, fontSize: 12.5, color: colors.danger, background: "rgba(179,64,58,.08)", borderRadius: 12, padding: "10px 13px" }}>
          {L(actionError)}
        </p>
      ) : null}

      {/* اقدامات استاد */}
      {isTeacher && detail.status === "pending" ? (
        <Card style={{ display: "grid", gap: 12, padding: 16, borderRadius: 22, border: `1.5px solid ${colors.goldSoft}`, background: colors.goldBackground }}>
          <strong style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: colors.goldInk }}>
            {L("درخواست جلسه در انتظار پاسخ شماست")}
          </strong>
          <span style={{ fontSize: 12, color: colors.goldInkSoft, lineHeight: 1.9 }}>
            {L("با تأیید، جلسه قطعی می‌شود و قرآن‌آموز می‌تواند کلاس تصویری را آغاز کند.")}
          </span>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Button variant="secondary" disabled={busy} onClick={() => setRejectOpen(true)}>{L("رد درخواست")}</Button>
            <Button loading={busy} onClick={() => void runAction(() => acceptTeacherSession(runtime, detail.id))}>
              <Icon name="checkCircle" size={18} />
              {L("تأیید جلسه")}
            </Button>
          </div>
        </Card>
      ) : null}

      {/* جلسهٔ آنلاین — کلاس تصویری (بیگ‌بلوباتن) یا تماس صوتی امن وُدّا (حالت متنی چت اختصاصی دارد) */}
      {detail.status === "confirmed" && detail.mode !== "text" ? (
        <Card style={{ display: "grid", gap: 12, padding: 16, borderRadius: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                width: 42,
                height: 42,
                display: "grid",
                placeItems: "center",
                borderRadius: 14,
                flex: "0 0 42px",
                background: detail.mode === "voice" ? colors.greenBackground : colors.olive100,
                border: detail.mode === "voice" ? `1px solid ${colors.greenBorder}` : "transparent",
                color: detail.mode === "voice" ? colors.greenDeep : colors.olive700,
              }}
            >
              <Icon name={detail.mode === "voice" ? "phone" : "video"} size={21} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: colors.ink }}>
                {detail.mode === "voice" ? L("تماس صوتی امن وُدّا") : voddaRoomVisible ? L("کلاس تصویری وُدّا") : t("session_bbb_video_title")}
              </strong>
              <span style={{ display: "block", fontSize: 11.5, color: colors.inkMuted, marginTop: 1 }}>
                {joinReady
                  ? detail.mode === "voice"
                    ? L("تماس باز است — از داخل اپ برقرار می‌شود؛ شمارهٔ شما پنهان می‌ماند.")
                    : voddaRoomVisible
                      ? L("کلاس باز است — همین حالا وارد شوید.")
                      : t("session_bbb_video_ready_hint")
                  : hint || L("پنجرهٔ ورود از ۱۰ دقیقه قبل از شروع باز می‌شود.")}
              </span>
            </div>
          </div>
          {voddaRoomVisible ? (
            <Button
              fullWidth
              disabled={!joinReady || busy}
              loading={busy && liveOpen}
              onClick={() => setLiveOpen(true)}
              style={{ minHeight: 48 }}
            >
              <Icon name={detail.mode === "voice" ? "phone" : "video"} size={19} />
              {joinReady
                ? detail.mode === "voice"
                  ? t("session_start_voice")
                  : t("session_start_video")
                : t("session_not_time_yet")}
            </Button>
          ) : (
            <Button
              fullWidth
              disabled={!joinReady || bbbBusy}
              loading={bbbBusy}
              onClick={() => void openBbb()}
              style={{ minHeight: 48 }}
            >
              <Icon name="play" size={19} />
              {joinReady ? t("session_bbb_join") : t("session_not_time_yet")}
            </Button>
          )}
          {voddaRoomVisible && joinReady ? (
            <Button
              variant="secondary"
              fullWidth
              disabled={bbbBusy}
              loading={bbbBusy}
              onClick={() => void openBbb()}
              style={{ minHeight: 46 }}
            >
              <Icon name="play" size={17} />
              {t("session_bbb_join")}
            </Button>
          ) : null}
          {/* بند فاز C — اگر اتاق یا اینترنت مشکل داشت، از بله ادامه بده */}
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="vodda-tappable"
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              padding: "9px 12px",
              border: 0,
              borderRadius: 12,
              cursor: "pointer",
              fontFamily: typography.fontFamily,
              fontSize: 12,
              fontWeight: 700,
              color: colors.goldDark,
              background: colors.surfaceSoft,
            }}
          >
            <Icon name="info" size={14} />
            {L("مشکل در برگزاری جلسه دارید؟ ادامه از طریق بله")}
          </button>
          {isTeacher && endReady ? (
            <Button
              variant="secondary"
              fullWidth
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  await completeTeacherSession(runtime, detail.id);
                })
              }
            >
              <Icon name="checkCircle" size={18} />
              {L("پایان جلسه و ثبت برگزاری")}
            </Button>
          ) : null}
          {isTeacher && !endReady ? (
            <span style={{ fontSize: 11, color: colors.inkMuted, textAlign: "center" }}>
              {L("دکمهٔ «پایان جلسه» از ۱۰ دقیقه قبل از آغاز جلسه فعال می‌شود.")}
            </span>
          ) : null}
        </Card>
      ) : null}

      {/* راهنمای حالت متنی — چت اختصاصی پایین همین صفحه است */}
      {detail.mode === "text" && detail.status !== "done" && detail.status !== "canceled" ? (
        <Card
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: 14,
            borderRadius: 22,
            border: `1.5px solid ${colors.greenBorder}`,
            background: colors.greenBackground,
          }}
        >
          <span style={{ width: 42, height: 42, display: "grid", placeItems: "center", borderRadius: 14, flex: "0 0 42px", background: colors.greenChip, color: colors.greenDeep }}>
            <Icon name="message" size={21} />
          </span>
          <span style={{ minWidth: 0, flex: 1, fontSize: 12, lineHeight: 1.9, color: colors.greenInk, fontWeight: 600 }}>
            {detail.status === "confirmed"
              ? L("جلسهٔ متنی فعال است — گفت‌وگوی شما در چت امن پایین همین صفحه جریان دارد؛ متن، ویس و تصویر پشتیبانی می‌شود.")
              : L("پس از تأیید استاد، گفت‌وگوی جلسه در چت امن پایین همین صفحه جریان می‌گیرد.")}
          </span>
        </Card>
      ) : null}

      {/* پایان جلسهٔ متنی (استاد) — قبلاً هیچ دکمهٔ پایان برای جلسهٔ متنی وجود نداشت */}
      {isTeacher && detail.mode === "text" && detail.status === "confirmed" ? (
        <Card style={{ display: "grid", gap: 12, padding: 16, borderRadius: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 42, height: 42, display: "grid", placeItems: "center", borderRadius: 14, flex: "0 0 42px", background: colors.greenBackground, border: `1px solid ${colors.greenBorder}`, color: colors.greenDeep }}>
              <Icon name="checkCircle" size={21} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: colors.ink }}>
                {L("پایان جلسهٔ متنی و ثبت برگزاری")}
              </strong>
              <span style={{ display: "block", fontSize: 11.5, color: colors.inkMuted, marginTop: 1 }}>
                {L("وقتی گفت‌وگوی جلسه تمام شد، این دکمه جلسه را نهایی و برگزاری آن را ثبت می‌کند.")}
              </span>
            </div>
          </div>
          <Button
            variant="secondary"
            fullWidth
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                await completeTeacherSession(runtime, detail.id);
              })
            }
          >
            <Icon name="checkCircle" size={18} />
            {L("پایان جلسه و ثبت برگزاری")}
          </Button>
        </Card>
      ) : null}

      {/* اقدامات قرآن‌آموز */}
      {isLearner && (detail.status === "pending" || detail.status === "confirmed") ? (
        <Card style={{ display: "grid", gap: 10, padding: 15, borderRadius: 22 }}>
          <span style={{ fontSize: 12, color: colors.inkMuted, lineHeight: 1.9 }}>
            {detail.status === "pending"
              ? L("درخواست شما برای استاد ارسال شده و در انتظار تأیید اوست. می‌توانید از چت زیر هماهنگ کنید یا جلسه را لغو کنید.")
              : detail.mode === "voice"
                ? L("جلسه تأیید شد. سر موعد، دکمهٔ «شروع تماس صوتی» را بزنید؛ تماس از داخل اپ برقرار می‌شود و شماره‌ها پنهان می‌مانند.")
                : detail.mode === "text"
                  ? L("جلسه تأیید شد — گفت‌وگوی امن شما در چت پایین همین صفحه جریان دارد.")
                  : L("جلسه تأیید شد. برای هماهنگی از چت زیر استفاده کنید و سر موعد وارد کلاس تصویری شوید.")}
          </span>
          {canCancelSession(detail) ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <Button
                variant="secondary"
                onClick={() => {
                  setRescheduleDate("");
                  setRescheduleTime("");
                  setRescheduleOpen(true);
                }}
              >
                <Icon name="calendar" size={16} />
                {L("جابجایی جلسه")}
              </Button>
              <Button variant="secondary" loading={busy} onClick={() => setCancelOpen(true)}>
                <Icon name="x" size={17} />
                {L("لغو جلسه")}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {/* فاز ۱ — اقدامات استاد پیش از شروع: جابجایی زمان یا لغو با بازگشت کامل وجه */}
      {isTeacher && canCancelSession(detail) ? (
        <Card style={{ display: "grid", gap: 10, padding: 15, borderRadius: 22 }}>
          <span style={{ fontSize: 12, color: colors.inkMuted, lineHeight: 1.9 }}>
            {L("پیش از شروع جلسه می‌توانید زمان را با قرآن‌آموز جابجا کنید یا جلسه را لغو کنید؛ در لغو، وجه به‌طور کامل بازمی‌گردد.")}
          </span>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <Button
              variant="secondary"
              onClick={() => {
                setRescheduleDate("");
                setRescheduleTime("");
                setRescheduleOpen(true);
              }}
            >
              <Icon name="calendar" size={16} />
              {L("جابجایی جلسه")}
            </Button>
            <Button variant="danger" loading={busy} onClick={() => setTeacherCancelOpen(true)}>
              <Icon name="x" size={17} />
              {L("لغو جلسه")}
            </Button>
          </div>
        </Card>
      ) : null}

      {/* نظرسنجی شاگرد پس از جلسه */}
      {detail.status === "done" ? (
        <Card style={{ display: "grid", gap: 12, padding: 16, borderRadius: 22 }}>
          {showSurvey ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 42, height: 42, display: "grid", placeItems: "center", borderRadius: 14, flex: "0 0 42px", background: colors.goldBackground, border: `1px solid ${colors.goldSoft}`, color: colors.goldDark }}>
                  <Icon name="star" size={21} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: colors.ink }}>{L("جلسه برگزار شد")}</strong>
                  <span style={{ display: "block", fontSize: 11.5, color: colors.inkMuted, marginTop: 1 }}>
                    {L("نظر شما به بهترشدن کلاس‌های استاد کمک می‌کند.")}
                  </span>
                </div>
              </div>
              <Button
                fullWidth
                onClick={() => {
                  setRating(5);
                  setReviewText("");
                  setReviewError(null);
                  setFactorScores(EMPTY_REVIEW_FACTOR_SCORES);
                  setSurveyOpen(true);
                }}
                style={{ background: colors.gold, borderColor: colors.gold }}
              >
                {L("شرکت در نظرسنجی و ثبت امتیاز")}
              </Button>
            </>
          ) : isLearner && detail.rated ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: colors.olive700, fontWeight: 700 }}>
              <Icon name="checkCircle" size={17} />
              {L("امتیاز شما برای این جلسه ثبت شده است.")}
            </span>
          ) : null}
        </Card>
      ) : null}

      {/* فاز ۱ — اعتراض و رسیدگی: برای هر دو نقش، پس از پایان/لغو جلسه */}
      {canOpenDisputeSection(detail) ? (
        <section aria-label={L("اعتراض و رسیدگی")} style={{ display: "grid", gap: 10 }}>
          <SectionHeader
            title={L("اعتراض و رسیدگی")}
            description={L("مشکل‌های گزارش‌شدهٔ این جلسه و پاسخ رسیدگی آن‌ها.")}
          />
          {disputesLoading && disputes.length === 0 ? (
            <LoadingState label={L("در حال دریافت اعتراض‌ها…")} style={{ minHeight: 140 }} />
          ) : disputes.length === 0 ? (
            <Card style={{ display: "grid", gap: 10, padding: 15, borderRadius: 22 }}>
              <span style={{ fontSize: 12.5, color: colors.inkMuted, lineHeight: 1.9 }}>
                {L("اگر در این جلسه به مشکلی خوردید، گزارش کنید تا بررسی شود.")}
              </span>
            </Card>
          ) : (
            <Card style={{ display: "grid", gap: 0, padding: 0, borderRadius: 22, overflow: "hidden" }}>
              {disputes.map((dispute, index) => {
                const chip = disputeStatusChip(dispute.status);
                return (
                  <div
                    key={dispute.id}
                    style={{
                      display: "grid",
                      gap: 8,
                      padding: 14,
                      borderTop: index === 0 ? "none" : `1px solid ${colors.sand150}`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 13, fontWeight: 800, color: colors.ink }}>
                        {L(disputeReasonLabel(dispute.reason))}
                      </strong>
                      <span
                        aria-label={L(chip.label)}
                        style={{
                          padding: "3px 10px",
                          borderRadius: radii.pill,
                          fontSize: 11,
                          fontWeight: 800,
                          color: chip.ink,
                          background: chip.background,
                          border: `1px solid ${chip.border}`,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {L(chip.label)}
                      </span>
                    </div>
                    {dispute.createdAt ? (
                      <span style={{ ...typography.caption, color: colors.inkFaint }}>
                        {formatAppDateTime(dispute.createdAt, lang, { withTime: false })}
                      </span>
                    ) : null}
                    {dispute.description ? (
                      <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.9, color: colors.inkSecondary }}>
                        {L(dispute.description)}
                      </p>
                    ) : null}
                    {dispute.resolution ? (
                      <p
                        style={{
                          margin: 0,
                          fontSize: 12,
                          lineHeight: 1.9,
                          color: colors.inkSecondary,
                          background: colors.sand50,
                          border: `1px solid ${colors.sand150}`,
                          borderRadius: 10,
                          padding: "8px 11px",
                        }}
                      >
                        {L("پاسخ رسیدگی: {n}").replace("{n}", L(dispute.resolution))}
                      </p>
                    ) : null}
                    {dispute.refundAmount > 0 || dispute.compensation > 0 || dispute.teacherShare > 0 ? (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {dispute.refundAmount > 0 ? (
                          <DisputeAmountChip label="مبلغ بازگشتی" value={dispute.refundAmount} />
                        ) : null}
                        {dispute.compensation > 0 ? (
                          <DisputeAmountChip label="کمک هزینه" value={dispute.compensation} />
                        ) : null}
                        {dispute.teacherShare > 0 ? (
                          <DisputeAmountChip label="سهم استاد" value={dispute.teacherShare} />
                        ) : null}
                      </div>
                    ) : null}
                    {dispute.openedByName ? (
                      <span style={{ fontSize: 11.5, color: colors.inkFaint }}>
                        {L("گزارش از سوی {n}").replace(
                          "{n}",
                          `${dispute.openedByRole === "teacher" ? L("استاد") : L("قرآن‌آموز")} ${N(dispute.openedByName)}`,
                        )}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </Card>
          )}
          {canFileDispute ? (
            <Button
              variant="secondary"
              onClick={() => {
                setDisputeReason("");
                setDisputeText("");
                setDisputeSheetOpen(true);
              }}
              style={{ minHeight: 48 }}
            >
              <Icon name="shield" size={17} />
              {L("گزارش مشکل این جلسه")}
            </Button>
          ) : null}
        </section>
      ) : null}

      {detail.mode === "text" ? (
        <SessionChat
          detail={detail}
          peerLabel={peerLabel}
          peerAvatar={peerAvatar}
          messages={messages}
          onRefresh={() => void loadMessages()}
        />
      ) : (
        <CoordinationChat
          detail={detail}
          messages={messages}
          sending={sending}
          onSend={(body) => void submitMessage(body)}
          peerLabel={peerLabel}
        />
      )}

      {/* پوشش کلاس تصویری وُدّا/تماس صوتی — در حالت تصویری تا اطلاع ثانوی پنهان است */}
      {liveOpen ? (
        <LiveRoom
          sessionId={detail.id}
          role={isTeacher ? "teacher" : "learner"}
          myUserId={isTeacher ? detail.teacherUserId : detail.learnerId}
          peerName={peerLabel}
          peerAvatar={peerAvatar || undefined}
          startAt={detail.scheduledAt}
          durationMinutes={detail.duration}
          audioOnly={detail.mode === "voice"}
          onClose={() => {
            setLiveOpen(false);
            void load();
            void loadMessages();
          }}
        />
      ) : null}

      {/* شیت رد درخواست (استاد) */}
      <Sheet open={rejectOpen} title={L("رد درخواست جلسه")} onClose={() => { if (!busy) setRejectOpen(false); }}>
        <div style={{ display: "grid", gap: spacing.md }}>
          <label style={{ display: "grid", gap: spacing.sm, ...typography.bodySmall }}>
            <span style={{ fontWeight: 700 }}>{L("دلیل رد")}</span>
            <textarea
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              rows={4}
              maxLength={255}
              disabled={busy}
              placeholder={L("دلیل رد را برای قرآن‌آموز بنویسید…")}
              style={{ width: "100%", resize: "vertical", padding: spacing.md, border: `1px solid ${colors.sand200}`, borderRadius: radii.md, color: colors.ink, background: colors.surface, boxShadow: shadows.xs, fontFamily: typography.fontFamily, ...typography.body }}
            />
          </label>
          <Button
            variant="danger"
            fullWidth
            loading={busy}
            onClick={() =>
              void runAction(async () => {
                if (!rejectReason.trim()) throw new Error(L("دلیل رد درخواست را وارد کنید."));
                await rejectTeacherSession(runtime, detail.id, rejectReason);
                setRejectOpen(false);
              })
            }
          >
            {L("رد درخواست")}
          </Button>
        </div>
      </Sheet>

      {/* دیالوگ لغو جلسه (قرآن‌آموز) — با پیش‌نمایش سیاست لغو پلکانی */}
      <Sheet open={cancelOpen} title={L("لغو جلسه")} onClose={() => { if (!busy) setCancelOpen(false); }}>
        <div style={{ display: "grid", gap: spacing.md }}>
          {cancelPreviewLoading ? (
            <span style={{ ...typography.caption, color: colors.inkMuted }}>{L("در حال محاسبهٔ بازگشت وجه…")}</span>
          ) : null}
          {cancelPreview ? (
            <div
              role="status"
              aria-label={L("پیش‌نمایش بازگشت وجه")}
              style={{
                display: "grid",
                gap: 8,
                padding: 13,
                borderRadius: 14,
                border: `1px solid ${cancelPreview.tier === "none" ? "rgba(166,81,81,.35)" : colors.goldSoft}`,
                background: cancelPreview.tier === "none" ? colors.dangerBackground : colors.goldBackground,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <strong
                  style={{
                    fontSize: 12.5,
                    fontWeight: 800,
                    color: cancelPreview.tier === "none" ? colors.danger : colors.goldInk,
                  }}
                >
                  {L(cancelPreview.title || "پیش‌نمایش بازگشت وجه")}
                </strong>
                <span
                  aria-label={L("بازگشت {n} درصدی").replace("{n}", localizedDigits(cancelPreview.percent, lang))}
                  style={{
                    padding: "3px 10px",
                    borderRadius: radii.pill,
                    background: cancelPreview.tier === "none" ? colors.danger : gradients.goldRich,
                    color: colors.onGold,
                    fontSize: 11,
                    fontWeight: 900,
                    whiteSpace: "nowrap",
                  }}
                >
                  {localizedDigits(cancelPreview.percent, lang)}٪ {L("بازگشت وجه")}
                </span>
              </div>
              {cancelPreview.tier === "none" ? (
                <span style={{ fontSize: 11.5, lineHeight: 1.9, color: colors.danger, fontWeight: 700 }}>
                  {L("در کمتر از ۴ ساعت پیش از شروع، کل مبلغ به استاد تعلق می‌گیرد")}
                </span>
              ) : cancelPreview.refundAmount > 0 ? (
                <span style={{ fontSize: 12, fontWeight: 800, color: colors.goldInk }}>
                  {L("مبلغ بازگشتی: {n} تومان").replace(
                    "{n}",
                    localizedDigits(formatWalletAmount(cancelPreview.refundAmount), lang),
                  )}
                </span>
              ) : null}
            </div>
          ) : null}
          <p style={{ ...typography.body, margin: 0, color: colors.inkSecondary }}>
            {L("لغو فقط پیش از زمان شروع مجاز است. در صورت موفقیت، مبلغ به کیف پول بازمی‌گردد.")}
          </p>
          <Button
            variant="danger"
            fullWidth
            loading={busy}
            onClick={() =>
              void runAction(async () => {
                await cancelSessionAsLearner(runtime, detail.id);
                setCancelOpen(false);
              })
            }
          >
            {L("لغو جلسه")}
          </Button>
        </div>
      </Sheet>

      {/* دیالوگ لغو جلسه از سوی استاد — بازگشت کامل وجه به قرآن‌آموز */}
      <Sheet open={teacherCancelOpen} title={L("لغو جلسه")} onClose={() => { if (!busy) setTeacherCancelOpen(false); }}>
        <div style={{ display: "grid", gap: spacing.md }}>
          <p style={{ ...typography.body, margin: 0, color: colors.inkSecondary }}>
            {L("قرآن‌آموز به‌طور کامل بازگشت وجه می‌گیرد.")}
          </p>
          <Button
            variant="danger"
            fullWidth
            loading={busy}
            onClick={() =>
              void runAction(async () => {
                await cancelSessionAsTeacher(runtime, detail.id);
                setTeacherCancelOpen(false);
              })
            }
          >
            {L("لغو جلسه")}
          </Button>
        </div>
      </Sheet>

      {/* فاز ۱ — شیت پیشنهاد جابجایی جلسه (هر دو نقش) */}
      <Sheet open={rescheduleOpen} title={L("جابجایی جلسه")} onClose={() => { if (!busy) setRescheduleOpen(false); }}>
        <div style={{ display: "grid", gap: spacing.md }}>
          <p style={{ ...typography.bodySmall, margin: 0, color: colors.inkSecondary, lineHeight: 1.9 }}>
            {L("طرف مقابل باید زمان جدید را تأیید کند؛ تا پیش از تأیید، جلسه سر وقت قبلی می‌ماند.")}
          </p>
          <label style={{ display: "grid", gap: spacing.sm, ...typography.bodySmall }}>
            <span style={{ fontWeight: 700 }}>{L("تاریخ جدید")}</span>
            <input
              type="date"
              value={rescheduleDate}
              min={todayLocal}
              onChange={(event) => setRescheduleDate(event.target.value)}
              disabled={busy}
              aria-label={L("تاریخ جدید")}
              style={{
                width: "100%",
                minHeight: 50,
                padding: `11px ${spacing.lg}px`,
                border: `1px solid ${colors.sand200}`,
                borderRadius: radii.md,
                color: colors.ink,
                background: colors.surface,
                fontFamily: typography.fontFamily,
                ...typography.body,
              }}
            />
          </label>
          <label style={{ display: "grid", gap: spacing.sm, ...typography.bodySmall }}>
            <span style={{ fontWeight: 700 }}>{L("ساعت جدید")}</span>
            <input
              type="time"
              value={rescheduleTime}
              onChange={(event) => setRescheduleTime(event.target.value)}
              disabled={busy}
              aria-label={L("ساعت جدید")}
              style={{
                width: "100%",
                minHeight: 50,
                padding: `11px ${spacing.lg}px`,
                border: `1px solid ${colors.sand200}`,
                borderRadius: radii.md,
                color: colors.ink,
                background: colors.surface,
                fontFamily: typography.fontFamily,
                ...typography.body,
              }}
            />
          </label>
          <Button
            fullWidth
            loading={busy}
            disabled={!rescheduleDate || !rescheduleTime}
            onClick={() =>
              void runAction(async () => {
                if (!rescheduleDate || !rescheduleTime) {
                  throw new Error(L("تاریخ و ساعت جدید را کامل انتخاب کنید."));
                }
                // ترکیب تاریخ/ساعت به ISO — ورودی مرورگر میلادی محلی است؛ همان را UTC می‌کنیم
                const iso = new Date(`${rescheduleDate}T${rescheduleTime}:00`).toISOString();
                if (Number.isNaN(Date.parse(iso))) {
                  throw new Error(L("تاریخ و ساعت جدید را کامل انتخاب کنید."));
                }
                await proposeSessionReschedule(runtime, detail.id, iso);
                setRescheduleOpen(false);
              })
            }
          >
            <Icon name="calendar" size={17} />
            {L("ارسال پیشنهاد")}
          </Button>
        </div>
      </Sheet>

      {/* فاز C — شیت کمک جلسه: پیشنهاد برگزاری از طریق بله / تلاش اتاق */}
      <Sheet open={helpOpen} title={L("مشکل در برگزاری جلسه")} onClose={() => setHelpOpen(false)}>
        <div style={{ display: "grid", gap: spacing.md }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: colors.inkMuted, lineHeight: 2 }}>
            {L("اگر اتاق جلسه باز نشد یا صدا و تصویر مشکل داشت، می‌توانید برگزاری جلسه را از طریق تماس صوتی/تصویری بله پیشنهاد دهید؛ پس از پذیرش طرف مقابل، مخاطب‌ها برای تماس به چت بلهٔ هر دو طرف می‌رسد.")}
          </span>
          <Button
            fullWidth
            onClick={() => {
              setHelpOpen(false);
              setBaleChoiceOpen(true);
            }}
            style={{ minHeight: 48 }}
          >
            <Icon name="video" size={18} />
            {L("برگزاری جلسه از طریق بله")}
          </Button>
          <Button
            variant="secondary"
            fullWidth
            loading={bbbBusy}
            onClick={() => {
              setHelpOpen(false);
              void openBbb();
            }}
            style={{ minHeight: 48 }}
          >
            <Icon name="refresh" size={17} />
            {L("تلاش دوباره اتاق جلسه")}
          </Button>
        </div>
      </Sheet>

      {/* برگزاری جلسه در بله — انتخاب نوع تماس (تصویری/صوتی) */}
      <Sheet open={baleChoiceOpen} title={L("برگزاری جلسه در بله")} onClose={() => setBaleChoiceOpen(false)}>
        <div style={{ display: "grid", gap: spacing.md }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: colors.inkMuted, lineHeight: 2 }}>
            {L("نوع تماس را انتخاب کنید؛ پیشنهاد به طرف مقابل می‌رود و پس از پذیرش او، کارت مخاطب برای تماس به چت بلهٔ هر دو طرف می‌رسد. تماس صوتی و تصویری بله رایگان است.")}
          </span>
          {[
            {
              kind: "video" as const,
              icon: "video" as const,
              title: L("تماس تصویری بله"),
              desc: L("با تصویر زنده — نزدیک‌ترین حالت به کلاس واقعی"),
            },
            {
              kind: "voice" as const,
              icon: "phone" as const,
              title: L("تماس صوتی بله"),
              desc: L("سبک و کم‌مصرف — مناسب اینترنت ضعیف"),
            },
          ].map((option) => (
            <button
              key={option.kind}
              type="button"
              disabled={busy || baleBusy}
              className="vodda-tappable"
              aria-label={option.title}
              onClick={() => {
                void runAction(async () => {
                  await proposeBaleCall(runtime, detail.id, option.kind);
                  showToast(L("پیشنهاد برگزاری در بله ثبت شد؛ پس از پذیرش طرف مقابل، کارت مخاطب به چت بله می‌آید."));
                }).finally(() => setBaleChoiceOpen(false));
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "13px 14px",
                borderRadius: 16,
                cursor: busy || baleBusy ? "wait" : "pointer",
                textAlign: "start",
                fontFamily: typography.fontFamily,
                background: BALE_PANEL,
                border: "1.5px solid rgba(54, 37, 105, .22)",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 42,
                  height: 42,
                  display: "grid",
                  placeItems: "center",
                  borderRadius: 13,
                  flex: "0 0 42px",
                  background: BALE_GRADIENT,
                  color: "#ffffff",
                  boxShadow: "0 6px 14px rgba(54, 37, 105, .28)",
                }}
              >
                <Icon name={option.icon} size={20} />
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <strong style={{ display: "block", fontSize: 13, fontWeight: 800, color: colors.ink }}>
                  {option.title}
                </strong>
                <span style={{ display: "block", fontSize: 11, color: "rgba(56, 47, 77, .8)", marginTop: 2 }}>
                  {option.desc}
                </span>
              </span>
              <Icon name="chevronL" size={16} style={{ flex: "0 0 auto", color: BALE_PURPLE }} />
            </button>
          ))}
        </div>
      </Sheet>

      {/* فاز ۱ — شیت گزارش مشکل جلسه (اعتراض) */}
      <Sheet open={disputeSheetOpen} title={L("گزارش مشکل این جلسه")} onClose={() => { if (!busy) setDisputeSheetOpen(false); }}>
        <div style={{ display: "grid", gap: spacing.md }}>
          <span style={{ fontWeight: 700, fontSize: 13, color: colors.ink }}>{L("نوع مشکل")}</span>
          <div role="group" aria-label={L("نوع مشکل")} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {DISPUTE_REASONS.map((option) => {
              const selected = disputeReason === option.slug;
              return (
                <button
                  key={option.slug}
                  type="button"
                  aria-pressed={selected}
                  disabled={busy}
                  onClick={() => setDisputeReason(option.slug)}
                  style={{
                    minHeight: 44,
                    padding: "9px 14px",
                    borderRadius: radii.pill,
                    border: `1.5px solid ${selected ? colors.goldSoft : colors.sand200}`,
                    background: selected ? colors.goldBackground : colors.surface,
                    color: selected ? colors.goldInk : colors.inkSecondary,
                    fontSize: 12.5,
                    fontWeight: 800,
                    fontFamily: typography.fontFamily,
                    cursor: busy ? "wait" : "pointer",
                  }}
                >
                  {L(option.label)}
                </button>
              );
            })}
          </div>
          <label style={{ display: "grid", gap: spacing.sm, ...typography.bodySmall }}>
            <span style={{ fontWeight: 700 }}>{L("شرح مشکل")}</span>
            <textarea
              value={disputeText}
              onChange={(event) => setDisputeText(event.target.value)}
              rows={4}
              maxLength={1000}
              disabled={busy}
              placeholder={L("چه اتفاقی افتاد؟ شرح کوتاهی بنویسید…")}
              style={{ width: "100%", resize: "vertical", padding: spacing.md, border: `1px solid ${colors.sand200}`, borderRadius: radii.md, color: colors.ink, background: colors.surface, boxShadow: shadows.xs, fontFamily: typography.fontFamily, ...typography.body }}
            />
          </label>
          <span style={{ ...typography.caption, color: colors.inkMuted }}>
            {L("حداقل ۵ نویسه لازم است؛ حداکثر ۱۰۰۰ نویسه.")}
          </span>
          <Button
            fullWidth
            loading={busy}
            disabled={!disputeReason || disputeText.trim().length < 5}
            onClick={() =>
              void runAction(async () => {
                if (!disputeReason) throw new Error(L("نوع مشکل را انتخاب کنید."));
                const trimmed = disputeText.trim();
                if (trimmed.length < 5) throw new Error(L("شرح مشکل باید حداقل ۵ نویسه باشد."));
                await openSessionDispute(runtime, detail.id, disputeReason, trimmed);
                setDisputeSheetOpen(false);
                setDisputeReason("");
                setDisputeText("");
                await loadDisputes();
              })
            }
          >
            {L("ثبت اعتراض")}
          </Button>
        </div>
      </Sheet>

      {/* شیت نظرسنجی (قرآن‌آموز) */}
      <Sheet open={surveyOpen} title={L("نظرسنجی جلسه با {name}").replace("{name}", L(detail.teacherName))} onClose={() => { if (!reviewSaving) setSurveyOpen(false); }}>
        <div style={{ display: "grid", gap: spacing.lg }}>
          <div style={{ display: "flex", justifyContent: "center", gap: spacing.sm, direction: "ltr" }}>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={L("{n} ستاره").replace("{n}", localizedDigits(value, lang))}
                aria-pressed={value <= rating}
                onClick={() => setRating(value)}
                disabled={reviewSaving}
                style={{
                  border: 0,
                  padding: spacing.xs,
                  background: "transparent",
                  color: value <= rating ? colors.gold : colors.sand200,
                  fontSize: 34,
                  cursor: reviewSaving ? "not-allowed" : "pointer",
                }}
              >
                ★
              </button>
            ))}
          </div>
          {/* فاز ۱ — سه معیار الزامی؛ ثبت تا انتخاب هر سه قفل است */}
          <ReviewFactorStars
            scores={factorScores}
            onChange={setFactorScores}
            disabled={reviewSaving}
          />
          <label style={{ display: "grid", gap: spacing.sm, ...typography.bodySmall, color: colors.ink }}>
            <span style={{ fontWeight: 700 }}>{L("نظر شما (اختیاری)")}</span>
            <textarea
              value={reviewText}
              onChange={(event) => setReviewText(event.target.value)}
              maxLength={1000}
              rows={4}
              disabled={reviewSaving}
              placeholder={L("تجربهٔ خود از این جلسه را بنویسید…")}
              style={{ width: "100%", resize: "vertical", padding: spacing.md, border: `1px solid ${colors.sand200}`, borderRadius: radii.md, color: colors.ink, background: colors.surface, boxShadow: shadows.xs, fontFamily: typography.fontFamily, ...typography.body }}
            />
          </label>
          {!factorsComplete ? (
            <span style={{ ...typography.caption, color: colors.inkMuted }}>
              {L("برای ثبت امتیاز، هر سه معیار را انتخاب کنید.")}
            </span>
          ) : null}
          {reviewError ? <span role="alert" style={{ ...typography.caption, color: colors.danger }}>{L(reviewError)}</span> : null}
          <Button fullWidth loading={reviewSaving} disabled={!factorsComplete} onClick={() => void submitReview()}>
            {L("ثبت امتیاز")}
          </Button>
        </div>
      </Sheet>

      {messages.length === 0 && detail.status === "pending" && isTeacher ? (
        <EmptyState
          icon={<Icon name="message" size={30} />}
          title={L("پیش از تأیید، هماهنگ کنید")}
          description={L("اگر دربارهٔ زمان یا محتوای جلسه سؤالی دارید، از چت هماهنگی بپرسید.")}
        />
      ) : null}
    </section>
  );
}

function canCancelSession(detail: SessionDetailData): boolean {
  if (detail.status !== "pending" && detail.status !== "confirmed") return false;
  const timestamp = startMs(detail);
  return Number.isNaN(timestamp) || Date.now() < timestamp;
}
