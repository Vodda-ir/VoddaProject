"use client";

/* جزئیات چالش قرآنی — صفحهٔ مبتنی بر مرحله:
 * ثبت‌نام (دکمهٔ ورود) → اجرا (ویرایشگر ارسال متن/صوت) → رأی‌گیری (فهرست ارسال‌ها
 * و رأی مخاطب) → پایان (کارنامه و رتبه‌بندی). خطاها با messageOf + تلاش دوباره. */

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateAppRoute } from "../../router";
import {
  Avatar,
  Button,
  ErrorState,
  Icon,
  LoadingState,
  Sheet,
  colors,
  gradients,
  radii,
  shadows,
  spacing,
  typography,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { useMinWidth } from "../../ui/useMediaQuery";
import { resolveAssetUrl } from "../../platform/asset";
import { messageOf } from "../../ui/errorMessage";
import { showToast } from "../../ui/toast";
import { localizedDigits } from "../../ui/persian";
import { formatAppDateTime } from "../../ui/jalali";
import {
  challengeModeLabel,
  challengePhaseLabel,
  challengeRankLabel,
  fetchChallengeDetail,
  fetchResults,
  joinChallenge,
  reportSubmission,
  submitChallenge,
  updateSubmissionVisibility,
  voteChallenge,
  type ChallengeDetailData,
  type ChallengeResultsData,
  type RankRowData,
  type SubmissionReportReason,
  type SubmissionViewData,
  type SubmissionVisibility,
} from "./api";

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

const clampTwoLines: CSSProperties = {
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
};

/* تراشهٔ روشن روی نوار تیرهٔ قهرمانی — وضعیت مرحله با پس‌زمینهٔ سفیدِ نیمه‌شفاف */
const heroChip: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "3px 9px",
  borderRadius: radii.pill,
  background: "rgba(255,250,240,.16)",
  border: "1px solid rgba(255,250,240,.35)",
  color: colors.onOlive,
  fontSize: 10,
  fontWeight: 800,
  whiteSpace: "nowrap",
};

/* تراشهٔ سبز «ثبت‌نام‌شده» روی همان نوار تیره */
const joinedChip: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  padding: "3px 9px",
  borderRadius: radii.pill,
  background: colors.greenChip,
  border: `1px solid ${colors.greenBorder}`,
  color: colors.greenInk,
  fontSize: 10,
  fontWeight: 800,
  whiteSpace: "nowrap",
};

/* نشان دایره‌ای طلاییِ حوزه (ستاره/میکروفون) با حلقهٔ روشن */
const emblemStyle: CSSProperties = {
  flex: "0 0 46px",
  width: 46,
  height: 46,
  display: "grid",
  placeItems: "center",
  borderRadius: "50%",
  background: gradients.goldRich,
  border: "2px solid rgba(231,213,168,.65)",
  color: colors.onGold,
  boxShadow: "0 4px 10px rgba(34,26,8,.24)",
};

/* نقطهٔ طلایی «مسابقهٔ فعال» روی تراشهٔ وضعیت */
const liveDot: CSSProperties = {
  flex: "0 0 auto",
  width: 6,
  height: 6,
  borderRadius: "50%",
  background: colors.goldSoft,
};

/* ── سطح نمایش اثر (عمومی / فقط داوری) — فاز ۰ ── */

/** برچسب وضعیت سطح نمایش — برای ردیف «اثر من» و نشان‌ها. */
function visibilityStateLabel(visibility: SubmissionVisibility, L: (text: string) => string): string {
  return visibility === "judges_only" ? L("فقط داوری") : L("انتشار عمومی");
}

/** نشان فشردهٔ اثر خصوصی — جای متن/پخش‌کنندهٔ اثرِ حذف‌شده (غیرمجاز) می‌نشیند. */
function RedactedEntryBadge({ compact = false }: { compact?: boolean }) {
  const { L } = useAppearance();
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        width: "fit-content",
        padding: compact ? "4px 10px" : "7px 12px",
        borderRadius: radii.pill,
        background: colors.sand100,
        border: `1px solid ${colors.sand200}`,
        color: colors.inkMuted,
        fontSize: compact ? 10.5 : 11,
        fontWeight: 800,
        whiteSpace: "nowrap",
        minWidth: 0,
      }}
    >
      <Icon name="shield" size={compact ? 11 : 13} />
      {L("اثر خصوصی — فقط داوری")}
    </span>
  );
}

/** انتخاب‌گر دومرحله‌ای سطح نمایش — در ویرایشگر ارسال و شیت «تغییر سطح نمایش». */
function VisibilitySelector({
  value,
  onChange,
  disabled = false,
}: {
  value: SubmissionVisibility;
  onChange: (next: SubmissionVisibility) => void;
  disabled?: boolean;
}) {
  const { L } = useAppearance();
  const options: Array<{ value: SubmissionVisibility; icon: "megaphone" | "shield"; title: string }> = [
    { value: "public", icon: "megaphone", title: L("انتشار عمومی اثر") },
    { value: "judges_only", icon: "shield", title: L("فقط داوری و مدیریت") },
  ];
  return (
    <div role="radiogroup" aria-label={L("سطح نمایش اثر")} style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, minWidth: 0 }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className="vodda-tappable"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              minHeight: 56,
              padding: "10px 12px",
              textAlign: "center",
              borderRadius: 14,
              border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand200}`,
              background: active ? colors.olive50 : colors.surface,
              color: active ? colors.olive700 : colors.inkSecondary,
              fontSize: 11.5,
              fontWeight: 800,
              fontFamily: typography.fontFamily,
              cursor: disabled ? "wait" : "pointer",
              opacity: disabled ? 0.7 : 1,
              minWidth: 0,
            }}
          >
            <Icon name={option.icon} size={15} stroke={2} />
            {option.title}
          </button>
        );
      })}
    </div>
  );
}

/** شیت گزارش تخلف اثر — علت‌های محدود + یادداشت اختیاری؛ خطا داخل شیت با messageOf. */
function ReportSheet({
  open,
  submission,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  submission: SubmissionViewData | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (reason: SubmissionReportReason, note: string) => void;
}) {
  const { L, N } = useAppearance();
  const [reason, setReason] = useState<SubmissionReportReason>("unrelated");
  const [note, setNote] = useState("");

  // با هر باز شدن، فرم پاک می‌شود تا گزارش قبلی روی گزارش تازه نمی‌ماند
  useEffect(() => {
    if (open) {
      setReason("unrelated");
      setNote("");
    }
  }, [open, submission?.participantId]);

  const reasons: Array<{ value: SubmissionReportReason; label: string }> = [
    { value: "unrelated", label: L("نامرتبط با موضوع") },
    { value: "offensive", label: L("توهین یا محتوای نامناسب") },
    { value: "copyright", label: L("نقض کپی‌رایت") },
    { value: "privacy", label: L("نقض حریم خصوصی") },
    { value: "other", label: L("سایر") },
  ];

  return (
    <Sheet open={open} title={L("گزارش تخلف")} onClose={onClose}>
      <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
        {submission ? (
          <span style={{ fontSize: 12, fontWeight: 700, color: colors.inkSecondary }}>
            {L("گزارش تخلف اثرِ «{name}»").replace("{name}", N(submission.name))}
          </span>
        ) : null}

        <div role="radiogroup" aria-label={L("علت گزارش")} style={{ display: "grid", gap: 8, minWidth: 0 }}>
          {reasons.map((item) => {
            const active = item.value === reason;
            return (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={busy}
                onClick={() => setReason(item.value)}
                className="vodda-tappable"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  width: "100%",
                  minHeight: 48,
                  padding: "10px 13px",
                  textAlign: "start",
                  borderRadius: 13,
                  border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand200}`,
                  background: active ? colors.olive50 : colors.surface,
                  color: active ? colors.olive700 : colors.ink,
                  fontSize: 12.5,
                  fontWeight: 700,
                  fontFamily: typography.fontFamily,
                  cursor: busy ? "wait" : "pointer",
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    flex: "0 0 18px",
                    width: 18,
                    height: 18,
                    display: "grid",
                    placeItems: "center",
                    borderRadius: "50%",
                    border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand200}`,
                    background: colors.surface,
                    color: colors.olive600,
                  }}
                >
                  {active ? <Icon name="check" size={11} stroke={2.6} /> : null}
                </span>
                {item.label}
              </button>
            );
          })}
        </div>

        <label style={{ display: "grid", gap: 6, fontSize: 11.5, fontWeight: 800, color: colors.ink }}>
          {L("توضیح (اختیاری)")}
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            maxLength={500}
            disabled={busy}
            placeholder={L("اگر نکته‌ای برای داوران دارید، بنویسید…")}
            style={{
              minHeight: 74,
              padding: "10px 12px",
              border: `1px solid ${colors.sand200}`,
              borderRadius: 12,
              background: colors.surface,
              color: colors.ink,
              fontFamily: typography.fontFamily,
              fontSize: 12.5,
              fontWeight: 600,
              lineHeight: 1.9,
              resize: "vertical",
              outline: "none",
            }}
          />
        </label>

        {error ? (
          <span
            role="alert"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 13px",
              borderRadius: 13,
              background: colors.dangerBackground,
              border: "1px solid rgba(166,81,81,.3)",
              color: colors.danger,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            <Icon name="info" size={15} />
            {L(error)}
          </span>
        ) : null}

        <Button fullWidth loading={busy} onClick={() => onSubmit(reason, note)}>
          <Icon name="check" size={15} />
          {L("ارسال گزارش")}
        </Button>
      </div>
    </Sheet>
  );
}

function ScoreColumn({ label, value, lang, highlight }: { label: string; value: number; lang: "fa" | "en"; highlight?: boolean }) {
  return (
    <span
      style={{
        flex: "1 1 0",
        minWidth: 0,
        display: "grid",
        gap: 3,
        justifyItems: "center",
        padding: "8px 6px",
        borderRadius: 12,
        background: highlight ? colors.olive50 : colors.sand50,
        border: `1px solid ${highlight ? colors.olive100 : colors.sand150}`,
      }}
    >
      <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.inkMuted, textAlign: "center", lineHeight: 1.5 }}>{label}</span>
      <strong style={{ fontSize: 14, fontWeight: 900, color: highlight ? colors.olive700 : colors.ink }}>
        {localizedDigits(value, lang)}
      </strong>
    </span>
  );
}

function SubmissionRow({
  submission,
  isMine,
  busy,
  reported,
  onVote,
  onReport,
}: {
  submission: SubmissionViewData;
  isMine: boolean;
  busy: boolean;
  /** گزارش قبلاً توسط من ثبت شده — دکمهٔ گزارش غیرفعال می‌شود (محدودسازی محلی). */
  reported?: boolean;
  onVote: () => void;
  /** فقط برای اثر دیگران؛ undefined = دکمهٔ گزارش رندر نمی‌شود. */
  onReport?: () => void;
}) {
  const { L, lang, N } = useAppearance();
  const audioSrc = resolveAssetUrl(submission.audioUrl);
  /* اثر خصوصی برای بینندهٔ غیرمجاز — متن و صوت خالی می‌رسند؛ به‌جایشان نشانِ فشرده */
  const redacted = submission.visibility === "judges_only" && !submission.text && !submission.audioUrl;
  return (
    <div
      style={{
        display: "grid",
        gap: 9,
        padding: 13,
        borderRadius: 18,
        border: `1px solid ${isMine ? colors.olive100 : colors.sand150}`,
        background: isMine ? colors.olive50 : colors.surface,
        boxShadow: shadows.xs,
        minWidth: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
        <Avatar name={submission.name} src={submission.avatarUrl || undefined} size={36} />
        <div style={{ minWidth: 0, flex: 1, display: "grid", gap: 1 }}>
          <strong style={{ fontSize: 12.5, fontWeight: 800, color: colors.ink }}>{N(submission.name)}</strong>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 10.5, fontWeight: 700, color: colors.inkMuted }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
              <Icon name="users" size={11} />
              {localizedDigits(submission.audienceVotes, lang)} {L("رأی")}
            </span>
            {isMine ? (
              <span style={{ color: colors.olive700, fontWeight: 800 }}>{L("ارسال شما")}</span>
            ) : null}
          </span>
        </div>
        {submission.myVote ? (
          <span
            style={{
              flex: "0 0 auto",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "7px 12px",
              borderRadius: radii.pill,
              border: `1px solid ${colors.olive100}`,
              background: colors.olive50,
              color: colors.olive700,
              fontSize: 11,
              fontWeight: 800,
              fontFamily: typography.fontFamily,
            }}
          >
            <Icon name="check" size={13} stroke={2.3} />
            {L("رأی دادید")}
          </span>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={onVote}
            className="vodda-tappable"
            style={{
              flex: "0 0 auto",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "8px 13px",
              borderRadius: radii.pill,
              border: 0,
              background: colors.olive600,
              color: colors.onOlive,
              fontSize: 11,
              fontWeight: 800,
              fontFamily: typography.fontFamily,
              cursor: busy ? "wait" : "pointer",
              opacity: busy ? 0.7 : 1,
            }}
          >
            <Icon name="heart" size={13} />
            {L("رأی")}
          </button>
        )}
      </div>
      {redacted ? (
        <RedactedEntryBadge />
      ) : (
        <>
          {submission.text ? (
            <span style={{ ...clampTwoLines, fontSize: 12, fontWeight: 600, color: colors.inkSecondary, lineHeight: 1.9 }}>
              {L(submission.text)}
            </span>
          ) : null}
          {audioSrc ? <audio controls preload="none" src={audioSrc} style={{ width: "100%", height: 40 }} /> : null}
        </>
      )}
      {!isMine && onReport ? (
        <div style={{ display: "flex", minWidth: 0 }}>
          <button
            type="button"
            disabled={reported}
            onClick={onReport}
            className="vodda-tappable"
            aria-label={L("گزارش تخلف")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              minHeight: 44,
              padding: reported ? "6px 12px" : "6px 0",
              borderRadius: reported ? radii.pill : 11,
              border: reported ? `1px solid ${colors.sand200}` : 0,
              background: "transparent",
              color: reported ? colors.inkFaint : colors.inkMuted,
              fontSize: 10.5,
              fontWeight: 700,
              fontFamily: typography.fontFamily,
              cursor: reported ? "default" : "pointer",
            }}
          >
            {reported ? <Icon name="check" size={12} stroke={2.2} /> : null}
            {reported ? L("گزارش شد") : L("گزارش")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RankingRow({ row }: { row: RankRowData }) {
  const { L, lang, N } = useAppearance();
  return (
    <div
      style={{
        display: "grid",
        gap: 8,
        padding: 13,
        borderRadius: 16,
        border: `1px solid ${row.isMe ? colors.olive300 : colors.sand150}`,
        background: row.isMe ? colors.olive50 : colors.surface,
        boxShadow: shadows.xs,
        minWidth: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
        <span
          aria-hidden="true"
          style={{
            flex: "0 0 34px",
            width: 34,
            height: 34,
            display: "grid",
            placeItems: "center",
            borderRadius: "50%",
            background: row.rank === 1 ? colors.goldBackground : colors.sand100,
            border: `1px solid ${row.rank === 1 ? "rgba(191,149,64,.45)" : colors.sand200}`,
            color: row.rank === 1 ? colors.goldDark : colors.inkMuted,
            fontSize: 13,
            fontWeight: 900,
          }}
        >
          {row.rank === 1 ? <Icon name="award" size={16} /> : localizedDigits(row.rank, lang)}
        </span>
        <strong style={{ minWidth: 0, flex: 1, fontSize: 12.5, fontWeight: 800, color: colors.ink }}>
          {N(row.name)}
          {row.isMe ? <span style={{ color: colors.olive700 }}> — {L("شما")}</span> : null}
        </strong>
        {row.visibility === "judges_only" ? <RedactedEntryBadge compact /> : null}
        <span style={{ flex: "0 0 auto", fontSize: 11.5, fontWeight: 700, color: colors.inkMuted }}>
          {challengeRankLabel(row.rank, lang, L)}
        </span>
      </div>
      <div style={{ display: "flex", gap: 6, minWidth: 0 }}>
        <ScoreColumn label={L("رأی مخاطبان")} value={row.audienceScore} lang={lang} highlight={row.isMe} />
        <ScoreColumn label={L("رأی اساتید داور")} value={row.judgeScore} lang={lang} highlight={row.isMe} />
        <ScoreColumn label={L("نظر مدیریت")} value={row.adminScore} lang={lang} highlight={row.isMe} />
        <ScoreColumn label={L("امتیاز نهایی")} value={row.finalScore} lang={lang} highlight={row.isMe} />
      </div>
    </div>
  );
}

/* ── ضبط صوت درون‌اپی (ارسال صوت فعال) ──
 * ضبط میکروفون با MediaRecorder مرورگر، کنار انتخاب فایل — بدون وابستگی بیرونی.
 * ترتیب mime: audio/webm → audio/mp4 (سافاری iOS) → پیش‌فرض مرورگر.
 * قانون بک‌اند (usecase چالش، متد Submit): صوت در هر دو حوزهٔ صوتی و تشریحی
 * پذیرفته می‌شود و بر اساس mode فیلتر نمی‌شود — پس ضبط و انتخاب فایل در هر
 * دو حالت نمایش داده می‌شوند. */

/** بهترین mime ضبطِ پشتیبانی‌شده — رشتهٔ خالی یعنی انتخاب پیش‌فرض مرورگر. */
function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
  if (MediaRecorder.isTypeSupported("audio/webm")) return "audio/webm";
  if (MediaRecorder.isTypeSupported("audio/mp4")) return "audio/mp4"; // سافاری iOS
  return "";
}

/** پسوند فایل ضبط‌شده از mime ضبط‌کننده — webm برای کروم/فایرفاکس و m4a برای سافاری. */
function recorderFileExtension(mime: string): string {
  return mime.includes("mp4") ? "m4a" : "webm";
}

/** پنل ضبط صوت — ضبط، پیش‌شنیدن و استفاده از اثر ضبط‌شده در ویرایشگر ارسال. */
function AudioRecorderPanel({
  disabled,
  currentAudio,
  onUse,
}: {
  disabled: boolean;
  /** فایل صوتی انتخابیِ فعلی صفحه — «حذف ضبط» فقط وقتی اثرِ صفحه همان ضبط است پاک می‌کند. */
  currentAudio: File | null;
  /** «استفاده از این ضبط» همان state فایل صوتی صفحه را تنظیم می‌کند (null = پاک‌کردن). */
  onUse: (file: File | null) => void;
}) {
  const { L, lang } = useAppearance();
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // MediaRecorder و میکروفون امکانات مرورگرند؛ نبودشان یعنی فقط راهنما نمایش داده می‌شود
  const supported =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined";

  async function start() {
    if (!supported || recording || starting || disabled) return;
    setHint(null);
    setStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickRecorderMimeType();
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (timerRef.current !== null) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        if (blob.size > MAX_AUDIO_BYTES) {
          // گارد حجم ضبط — همان سقف و همان پیامِ انتخاب فایل
          setHint(L("حجم فایل صوتی باید حداکثر ۵ مگابایت باشد."));
          return;
        }
        const extension = recorderFileExtension(type);
        const file = new File([blob], `قرائت-${Date.now()}.${extension}`, { type: blob.type || "audio/webm" });
        // URL پیشین در اثر پاک‌سازیِ effect پایین باطل می‌شود
        setDraft({ file, url: URL.createObjectURL(blob) });
      };
      recorder.start();
      setSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => setSeconds((value) => value + 1), 1000);
    } catch {
      // اجازهٔ میکروفون داده نشد یا ضبط آغاز نشد — انتخاب فایل همچنان در دسترس می‌ماند
      if (timerRef.current !== null) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setRecording(false);
      setHint(L("دسترسی به میکروفون ممکن نشد؛ اجازهٔ ضبط را در مرورگر بدهید یا فایل صوتی را از دستگاه انتخاب کنید."));
    } finally {
      setStarting(false);
    }
  }

  function stop() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording") recorder.stop();
  }

  /** «حذف ضبط» — پیش‌نمایش پاک می‌شود؛ اگر اثرِ صفحه از همین ضبط باشد آن هم پاک می‌شود. */
  function discard() {
    if (draft && currentAudio === draft.file) onUse(null);
    setDraft(null);
  }

  /** «استفاده از این ضبط» — فایل ضبط‌شده به‌جای انتخاب فایل می‌نشیند. */
  function applyDraft() {
    if (draft) onUse(draft.file);
  }

  // باطل‌کردن URL پیش‌نمایش با هر جایگزینی و هنگام جدا شدن از صفحه
  useEffect(() => {
    return () => {
      if (draft) URL.revokeObjectURL(draft.url);
    };
  }, [draft]);

  // خاموش‌کردن ضبط و آزادسازی میکروفون هنگام جدا شدن از صفحه
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearInterval(timerRef.current);
      const recorder = recorderRef.current;
      if (recorder && recorder.state === "recording") recorder.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  if (!supported) {
    // جایگزین آرام — راهنمای فارسی؛ انتخاب فایل بیرون این پنل همچنان کار می‌کند
    return (
      <div style={{ display: "grid", gap: 7, padding: 12, borderRadius: 14, border: `1px dashed ${colors.sand200}`, background: colors.surfaceSoft }}>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: colors.ink, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Icon name="mic" size={14} style={{ color: colors.goldDark }} />
          {L("ضبط صوت با میکروفون")}
        </span>
        <span aria-live="polite" style={{ fontSize: 10.5, fontWeight: 600, color: colors.inkMuted, lineHeight: 1.8 }}>
          {L("ضبط صوت در این مرورگر پشتیبانی نمی‌شود؛ می‌توانید فایل صوتی را از دستگاه انتخاب کنید.")}
        </span>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 8, padding: 12, borderRadius: 14, border: `1px dashed ${colors.sand200}`, background: colors.surfaceSoft }}>
      {/* ناشر انیمیشن نقطهٔ چشمک‌زن ضبط — محدود به همین پنل */}
      <style>{`@keyframes voddaRecPulse { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.45); opacity: .55; } }`}</style>
      <span style={{ fontSize: 11.5, fontWeight: 800, color: colors.ink, display: "inline-flex", alignItems: "center", gap: 6 }}>
        <Icon name="mic" size={14} style={{ color: colors.goldDark }} />
        {L("ضبط صوت با میکروفون")}
      </span>

      {recording ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span
            aria-hidden="true"
            style={{
              flex: "0 0 auto",
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: colors.danger,
              animation: "voddaRecPulse 1.2s ease-in-out infinite",
            }}
          />
          <span aria-live="polite" style={{ minWidth: 0, flex: "1 1 auto", fontSize: 12, fontWeight: 800, color: colors.danger, display: "inline-flex", alignItems: "center", gap: 6 }}>
            {L("در حال ضبط")}
            <span dir="ltr" style={{ fontVariantNumeric: "tabular-nums" }}>
              {localizedDigits(seconds, lang)} {L("ثانیه")}
            </span>
          </span>
          <button
            type="button"
            onClick={stop}
            aria-label={L("توقف ضبط")}
            className="vodda-tappable"
            style={{
              flex: "0 0 auto",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              minHeight: 44,
              padding: "10px 14px",
              borderRadius: 12,
              border: 0,
              background: colors.danger,
              color: "#fffaf0",
              fontSize: 12,
              fontWeight: 800,
              fontFamily: typography.fontFamily,
              cursor: "pointer",
            }}
          >
            <Icon name="x" size={14} />
            {L("توقف ضبط")}
          </button>
        </div>
      ) : draft ? (
        <>
          {/* پیش‌شنیدن ضبط — URL آبجکت با هر ضبط تازه و هنگام خروج باطل می‌شود */}
          <audio controls preload="metadata" src={draft.url} style={{ width: "100%", height: 40 }} />
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={applyDraft}
              disabled={disabled}
              className="vodda-tappable"
              style={{
                flex: "1 1 auto",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                minHeight: 44,
                padding: "10px 14px",
                borderRadius: 12,
                border: 0,
                background: colors.olive600,
                color: colors.onOlive,
                fontSize: 12,
                fontWeight: 800,
                fontFamily: typography.fontFamily,
                cursor: disabled ? "wait" : "pointer",
                opacity: disabled ? 0.7 : 1,
              }}
            >
              <Icon name="check" size={14} />
              {L("استفاده از این ضبط")}
            </button>
            <button
              type="button"
              onClick={discard}
              aria-label={L("حذف ضبط")}
              className="vodda-tappable"
              style={{
                flex: "0 0 auto",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                minHeight: 44,
                padding: "10px 13px",
                borderRadius: 12,
                border: `1px solid ${colors.sand200}`,
                background: colors.surface,
                color: colors.danger,
                fontSize: 12,
                fontWeight: 800,
                fontFamily: typography.fontFamily,
                cursor: "pointer",
              }}
            >
              <Icon name="trash" size={14} />
              {L("حذف ضبط")}
            </button>
          </div>
        </>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => void start()}
            disabled={starting || disabled}
            aria-label={L("شروع ضبط صوت")}
            className="vodda-tappable"
            style={{
              flex: "0 0 auto",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              minHeight: 44,
              padding: "10px 14px",
              borderRadius: 12,
              border: 0,
              background: colors.olive600,
              color: colors.onOlive,
              fontSize: 12,
              fontWeight: 800,
              fontFamily: typography.fontFamily,
              cursor: starting || disabled ? "wait" : "pointer",
              opacity: starting || disabled ? 0.7 : 1,
            }}
          >
            <Icon name="mic" size={14} />
            {starting ? L("در حال آماده‌سازی میکروفون…") : L("شروع ضبط")}
          </button>
          <span aria-live="polite" style={{ minWidth: 0, flex: "1 1 auto", fontSize: 10.5, fontWeight: 600, color: colors.inkMuted, lineHeight: 1.8 }}>
            {L("تا ۵ مگابایت — معادل چند دقیقه تلاوت")}
          </span>
        </div>
      )}

      {hint ? (
        <span aria-live="polite" style={{ fontSize: 10.5, fontWeight: 700, color: colors.danger, lineHeight: 1.8 }}>
          {L(hint)}
        </span>
      ) : null}
    </div>
  );
}

export function ChallengeDetailScreen({
  challengeId,
  config,
}: {
  challengeId: string;
  config: UniversalAppConfig;
}) {
  const runtime = usePlatform();
  const { L, lang, N } = useAppearance();
  const wide = useMinWidth(768);

  const id = Number.parseInt(challengeId, 10);
  const validId = Number.isFinite(id) && id > 0;

  const [detail, setDetail] = useState<ChallengeDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [results, setResults] = useState<ChallengeResultsData | null>(null);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsError, setResultsError] = useState<string | null>(null);

  const [joining, setJoining] = useState(false);
  const [text, setText] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [votingId, setVotingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  /* فاز ۰ — سطح نمایش اثر (عمومی/فقط داوری) + گزارش تخلف اثر دیگران */
  const [visibility, setVisibility] = useState<SubmissionVisibility>("public");
  const [visibilitySheetOpen, setVisibilitySheetOpen] = useState(false);
  const [visibilityDraft, setVisibilityDraft] = useState<SubmissionVisibility>("public");
  const [changingVisibility, setChangingVisibility] = useState(false);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<SubmissionViewData | null>(null);
  const [reportedIds, setReportedIds] = useState<ReadonlySet<number>>(new Set());
  const [reporting, setReporting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!validId) {
      setDetail(null);
      setLoading(false);
      setError(L("چالش پیدا نشد"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await fetchChallengeDetail(runtime, id);
      setDetail(next);
    } catch (cause) {
      setDetail(null);
      setError(messageOf(cause, L("دریافت جزئیات چالش ناموفق بود")));
    } finally {
      setLoading(false);
    }
  }, [runtime, id, validId, L]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadResults = useCallback(async () => {
    if (!validId) return;
    setResultsLoading(true);
    setResultsError(null);
    try {
      setResults(await fetchResults(runtime, id));
    } catch (cause) {
      setResults(null);
      setResultsError(messageOf(cause, L("دریافت نتایج ناموفق بود")));
    } finally {
      setResultsLoading(false);
    }
  }, [runtime, id, validId, L]);

  // پایان‌یافته → دریافت خودکار کارنامه و رتبه‌بندی
  const status = detail?.challenge?.status ?? "";
  useEffect(() => {
    if (status === "finished") void loadResults();
  }, [status, loadResults]);

  async function join() {
    if (!validId || joining) return;
    setJoining(true);
    setActionError(null);
    try {
      await joinChallenge(runtime, id);
      showToast(L("۱۰ امتیاز اینستاقرآن برای ثبت‌نام ثبت شد"), "success");
      await load();
    } catch (cause) {
      setActionError(messageOf(cause, L("ثبت‌نام در چالش انجام نشد")));
    } finally {
      setJoining(false);
    }
  }

  function pickAudio(file: File | null) {
    if (file && file.size > MAX_AUDIO_BYTES) {
      setActionError(L("حجم فایل صوتی باید حداکثر ۵ مگابایت باشد."));
      return;
    }
    setActionError(null);
    setAudioFile(file);
  }

  /** استفاده از ضبط میکروفون — همان state فایل صوتیِ انتخاب فایل را تنظیم می‌کند. */
  function useRecordedAudio(file: File | null) {
    setActionError(null);
    setAudioFile(file);
  }

  async function submit() {
    if (!validId || submitting) return;
    if (!text.trim() && !audioFile) {
      setActionError(L("برای ارسال، متن یا فایل صوتی لازم است."));
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      // سطح نمایش انتخابی همراه اثر ثبت می‌شود (پیش‌فرض عمومی است و ارسال نمی‌شود)
      await submitChallenge(runtime, id, { text: text.trim() || undefined, audio: audioFile, visibility });
      showToast(L("ارسال شما در چالش ثبت شد"), "success");
      setText("");
      setAudioFile(null);
      await load();
    } catch (cause) {
      setActionError(messageOf(cause, L("ارسال در چالش انجام نشد")));
    } finally {
      setSubmitting(false);
    }
  }

  async function vote(participantId: number) {
    if (!validId || votingId !== null) return;
    setVotingId(participantId);
    setActionError(null);
    // به‌روزرسانی خوش‌بینانه — سپس تأیید سرور
    setDetail((current) =>
      current
        ? {
            ...current,
            submissions: current.submissions.map((row) =>
              row.participantId === participantId
                ? { ...row, myVote: true, audienceVotes: row.audienceVotes + 1 }
                : row,
            ),
          }
        : current,
    );
    try {
      await voteChallenge(runtime, id, participantId);
      showToast(L("رأی شما ثبت شد"), "success");
    } catch (cause) {
      setActionError(messageOf(cause, L("ثبت رأی انجام نشد")));
      await load();
    } finally {
      setVotingId(null);
    }
  }

  /** تغییر سطح نمایش اثر خودم — تا پایان مهلت ارسال مجاز؛ خطا با messageOf داخل شیت. */
  async function saveVisibility(next: SubmissionVisibility) {
    if (!validId || changingVisibility) return;
    setChangingVisibility(true);
    setVisibilityError(null);
    try {
      const applied = await updateSubmissionVisibility(runtime, id, next);
      setDetail((current) =>
        current && current.myParticipant
          ? { ...current, myParticipant: { ...current.myParticipant, visibility: applied } }
          : current,
      );
      setVisibilitySheetOpen(false);
      showToast(L("سطح نمایش اثر تغییر کرد."), "success");
    } catch (cause) {
      // ۴۰۴/۴۰۰ از نسخه‌های قدیمی بک‌اند — پیام آرام داخل شیت، بدون شکستن صفحه
      setVisibilityError(messageOf(cause, L("تغییر سطح نمایش انجام نشد.")));
    } finally {
      setChangingVisibility(false);
    }
  }

  /** ثبت گزارش تخلف اثر دیگران — بعد از موفقیت برای همان شرکت‌کننده غیرفعال می‌شود. */
  async function submitReport(reason: SubmissionReportReason, note: string) {
    const target = reportTarget;
    if (!validId || !target || reporting) return;
    setReporting(true);
    setReportError(null);
    try {
      await reportSubmission(runtime, id, target.participantId, reason, note);
      setReportedIds((current) => new Set(current).add(target.participantId));
      setReportTarget(null);
      showToast(L("گزارش شما ثبت شد"), "success");
    } catch (cause) {
      setReportError(messageOf(cause, L("گزارش تخلف انجام نشد.")));
    } finally {
      setReporting(false);
    }
  }

  if (!validId) {
    return (
      <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
        <ErrorState
          title={L("چالش پیدا نشد")}
          description={L("نشانی این چالش نامعتبر است.")}
          action={<Button onClick={() => navigateAppRoute("challenges", config)}>{L("بازگشت به چالش‌ها")}</Button>}
        />
      </section>
    );
  }

  if (loading) {
    return (
      <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
        <LoadingState label={L("در حال دریافت چالش…")} />
      </section>
    );
  }

  if (error || !detail || !detail.challenge) {
    return (
      <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
        <ErrorState
          title={L("دریافت جزئیات چالش ناموفق بود")}
          description={L(error ?? "خطایی رخ داد. دوباره تلاش کنید.")}
          action={<Button onClick={() => void load()}>{L("تلاش دوباره")}</Button>}
        />
      </section>
    );
  }

  const challenge = detail.challenge;
  const myParticipant = detail.myParticipant;
  const audioSrc = challenge.mode === "audio" ? resolveAssetUrl(challenge.audioUrl) : undefined;
  const capacityPercent =
    challenge.capacity > 0
      ? Math.min(100, Math.round((detail.participantsCount / challenge.capacity) * 100))
      : 0;
  const capacityFull = challenge.capacity > 0 && detail.participantsCount >= challenge.capacity;
  const deadline = challenge.status === "judging" ? challenge.votingDeadline : challenge.submissionDeadline;
  const stateLabel =
    challenge.status === "active"
      ? L("مسابقهٔ فعال")
      : challenge.status === "registration" && capacityFull
        ? L("آمادهٔ آغاز")
        : challengePhaseLabel(challenge.status, L);

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg, minWidth: 0 }}>
      {/* سربرگ قهرمانی — بازگشت، نشان طلایی حوزه، عنوان و تراشه‌های وضعیت */}
      <header style={{ display: "grid", gap: 10, minWidth: 0 }}>
        <div
          style={{
            display: "grid",
            gap: 12,
            padding: 16,
            borderRadius: 24,
            background: gradients.hero,
            color: colors.onOlive,
            boxShadow: `inset 0 1px 0 rgba(255,250,240,.16), ${shadows.olive}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              onClick={() => navigateAppRoute("challenges", config)}
              className="vodda-tappable"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 12px",
                borderRadius: radii.pill,
                border: "1px solid rgba(255,250,240,.3)",
                background: "rgba(255,250,240,.14)",
                color: colors.onOlive,
                fontSize: 12,
                fontWeight: 800,
                fontFamily: typography.fontFamily,
                cursor: "pointer",
              }}
            >
              <Icon name="arrowL" size={15} />
              {L("بازگشت به چالش‌ها")}
            </button>
            <span aria-hidden="true" style={{ marginInlineStart: "auto", ...emblemStyle }}>
              <Icon name={challenge.mode === "audio" ? "mic" : "sparkle"} size={22} />
            </span>
          </div>
          <h2 style={{ ...typography.heading, margin: 0, color: colors.onOlive, minWidth: 0 }}>{L(challenge.title)}</h2>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={heroChip}>
              {challenge.status === "active" ? <span aria-hidden="true" style={liveDot} /> : null}
              {stateLabel}
            </span>
            <span style={heroChip}>
              <Icon name={challenge.mode === "audio" ? "headphones" : "edit"} size={11} stroke={2.1} />
              {challengeModeLabel(challenge.mode, L)}
            </span>
            {detail.joined ? (
              <span style={joinedChip}>
                <Icon name="check" size={11} stroke={2.4} />
                {L("ثبت‌نام‌شده")}
              </span>
            ) : null}
          </div>
          {deadline ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 6,
                fontSize: 12,
                fontWeight: 700,
                color: "#e7d5a8",
              }}
            >
              <Icon name="clock" size={13} />
              {challenge.status === "judging" ? L("مهلت رأی‌گیری") : L("مهلت ارسال")}: {formatAppDateTime(deadline, lang)}
            </span>
          ) : null}
        </div>
        {challenge.description ? (
          <p
            style={{
              ...typography.body,
              margin: 0,
              padding: 12,
              borderRadius: 16,
              background: colors.surfaceSoft,
              border: `1px solid ${colors.sand150}`,
              color: colors.inkSecondary,
              whiteSpace: "pre-line",
            }}
          >
            {L(challenge.description)}
          </p>
        ) : null}
        {challenge.mode === "audio" && challenge.audioTeacherName ? (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              width: "fit-content",
              padding: "6px 11px",
              borderRadius: radii.pill,
              background: colors.goldBackground,
              border: "1px solid rgba(191,149,64,.4)",
              color: colors.goldDark,
              fontSize: 11,
              fontWeight: 800,
            }}
          >
            <Icon name="headphones" size={13} />
            {L("تلاوت نمونهٔ استاد: {n}").replace("{n}", N(challenge.audioTeacherName))}
          </span>
        ) : null}
      </header>

      {/* تلاوت نمونه (حوزهٔ صوتی) */}
      {audioSrc ? (
        <div style={{ display: "grid", gap: 7, padding: 14, borderRadius: 18, border: `1px solid ${colors.sand150}`, background: colors.surfaceSoft }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: colors.ink, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icon name="headphones" size={15} style={{ color: colors.goldDark }} />
            {L("تلاوت نمونه")}
          </span>
          <audio controls preload="none" src={audioSrc} style={{ width: "100%", height: 40 }} />
        </div>
      ) : null}

      {actionError ? (
        <span
          role="alert"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 13px",
            borderRadius: 13,
            background: colors.dangerBackground,
            border: "1px solid rgba(166,81,81,.3)",
            color: colors.danger,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          <Icon name="info" size={15} />
          {L(actionError)}
        </span>
      ) : null}

      {/* ── مرحلهٔ ثبت‌نام ── */}
      {challenge.status === "registration" ? (
        <div style={{ display: "grid", gap: 12, padding: 16, borderRadius: 20, border: `1px solid ${colors.sand150}`, background: colors.surface, boxShadow: shadows.xs }}>
          <div style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: colors.inkMuted }}>
              {L("ظرفیت: {a} از {b}")
                .replace("{a}", localizedDigits(detail.participantsCount, lang))
                .replace("{b}", localizedDigits(challenge.capacity, lang))}
            </span>
            <span aria-hidden="true" style={{ display: "block", height: 7, borderRadius: 999, background: colors.sand100, overflow: "hidden" }}>
              <span
                style={{
                  display: "block",
                  height: "100%",
                  width: `${capacityPercent}%`,
                  borderRadius: 999,
                  background: capacityFull ? colors.gold : "linear-gradient(90deg, #728350, #5e6e43)",
                }}
              />
            </span>
          </div>
          {detail.joined ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "11px 14px",
                borderRadius: 13,
                background: colors.greenBackground,
                border: `1px solid ${colors.greenBorder}`,
                color: colors.greenInk,
                fontSize: 12.5,
                fontWeight: 800,
              }}
            >
              <Icon name="checkCircle" size={16} />
              {L("شما در این چالش ثبت‌نام کرده‌اید؛ منتظر آغاز رقابت باشید.")}
            </span>
          ) : (
            <Button fullWidth loading={joining} disabled={capacityFull} onClick={() => void join()}>
              <Icon name="sparkle" size={16} />
              {capacityFull ? L("ظرفیت تکمیل") : L("ثبت‌نام در چالش")}
            </Button>
          )}
        </div>
      ) : null}

      {/* ── مرحلهٔ اجرا: ویرایشگر ارسال ── */}
      {challenge.status === "active" && detail.joined ? (
        <div style={{ display: "grid", gap: 12, padding: 16, borderRadius: 20, border: `1px solid ${colors.sand150}`, background: colors.surface, boxShadow: shadows.xs, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 13.5, fontWeight: 800, color: colors.ink }}>{L("ارسال در چالش")}</strong>
            {deadline ? (
              <span style={{ marginInlineStart: "auto", fontSize: 11, fontWeight: 700, color: colors.goldDark, display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Icon name="clock" size={13} />
                {L("مهلت ارسال")}: {formatAppDateTime(deadline, lang)}
              </span>
            ) : null}
          </div>

          {/* ارسال فعلی + سطح نمایش آن */}
          {myParticipant && (myParticipant.submissionText || myParticipant.submissionAudioUrl) ? (
            <div style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "grid", gap: 7, padding: 12, borderRadius: 14, background: colors.olive50, border: `1px solid ${colors.olive100}` }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: colors.olive700, display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Icon name="checkCircle" size={14} />
                  {L("ارسال شما")}
                  {myParticipant.submittedAt ? (
                    <span style={{ fontWeight: 600, color: colors.inkMuted }}>· {formatAppDateTime(myParticipant.submittedAt, lang)}</span>
                  ) : null}
                </span>
                {myParticipant.submissionText ? (
                  <span style={{ fontSize: 12, fontWeight: 600, color: colors.inkSecondary, lineHeight: 1.9, whiteSpace: "pre-line" }}>
                    {L(myParticipant.submissionText)}
                  </span>
                ) : null}
                {resolveAssetUrl(myParticipant.submissionAudioUrl) ? (
                  <audio controls preload="none" src={resolveAssetUrl(myParticipant.submissionAudioUrl)} style={{ width: "100%", height: 40 }} />
                ) : null}
              </div>
              {/* ردیف کوچک سطح نمایش — وضعیت فعلی + دکمهٔ تغییر تا پایان مهلت ارسال */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                  padding: "9px 12px",
                  borderRadius: 13,
                  border: `1px solid ${colors.sand150}`,
                  background: colors.surfaceSoft,
                  minWidth: 0,
                }}
              >
                <Icon name="shield" size={14} style={{ color: colors.olive600 }} />
                <span style={{ minWidth: 0, flex: "1 1 auto", fontSize: 11.5, fontWeight: 700, color: colors.inkSecondary }}>
                  {L("سطح نمایش اثر شما: {state}").replace("{state}", visibilityStateLabel(myParticipant.visibility, L))}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setVisibilityDraft(myParticipant.visibility);
                    setVisibilityError(null);
                    setVisibilitySheetOpen(true);
                  }}
                  className="vodda-tappable"
                  style={{
                    flex: "0 0 auto",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    minHeight: 44,
                    padding: "8px 13px",
                    borderRadius: radii.pill,
                    border: `1px solid ${colors.olive200}`,
                    background: colors.surface,
                    color: colors.olive700,
                    fontSize: 11,
                    fontWeight: 800,
                    fontFamily: typography.fontFamily,
                    cursor: "pointer",
                  }}
                >
                  <Icon name="refresh" size={13} stroke={2} />
                  {L("تغییر سطح نمایش")}
                </button>
              </div>
            </div>
          ) : null}

          <label style={{ display: "grid", gap: 6, fontSize: 11.5, fontWeight: 800, color: colors.ink }}>
            {L("متن تلاوت یا توضیح شما")}
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={5}
              maxLength={2000}
              disabled={submitting}
              placeholder={L("متن ارسال خود را بنویسید…")}
              style={{
                minHeight: 110,
                padding: "10px 12px",
                border: `1px solid ${colors.sand200}`,
                borderRadius: 12,
                background: colors.surface,
                color: colors.ink,
                fontFamily: typography.fontFamily,
                fontSize: 12.5,
                fontWeight: 600,
                lineHeight: 2,
                resize: "vertical",
                outline: "none",
              }}
            />
          </label>

          <div style={{ display: "grid", gap: 7 }}>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: colors.ink }}>{L("فایل صوتی (اختیاری)")}</span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={submitting}
              className="vodda-tappable"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: "11px 12px",
                borderRadius: 12,
                border: `1px dashed ${colors.sand200}`,
                background: colors.surfaceSoft,
                color: colors.olive700,
                fontSize: 12,
                fontWeight: 800,
                fontFamily: typography.fontFamily,
                cursor: submitting ? "wait" : "pointer",
              }}
            >
              <Icon name="mic" size={15} />
              {audioFile ? audioFile.name : L("انتخاب فایل صوتی از دستگاه")}
            </button>
            <span style={{ fontSize: 10, fontWeight: 600, color: colors.inkMuted }}>
              {L("webm/ogg/mp3/m4a/wav — حداکثر ۵ مگابایت")}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = "";
                pickAudio(file);
              }}
            />
            {audioFile ? (
              <button
                type="button"
                onClick={() => setAudioFile(null)}
                className="vodda-tappable"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  width: "fit-content",
                  padding: "6px 11px",
                  borderRadius: 11,
                  border: `1px solid ${colors.sand200}`,
                  background: colors.surface,
                  color: colors.danger,
                  fontSize: 11,
                  fontWeight: 800,
                  fontFamily: typography.fontFamily,
                  cursor: "pointer",
                }}
              >
                <Icon name="x" size={13} />
                {L("حذف فایل انتخابی")}
              </button>
            ) : null}
          </div>

          {/* ضبط درون‌اپی — کنار انتخاب فایل؛ بک‌اند صوت را در هر دو حوزه می‌پذیرد
           * (Submit برحسب mode فیلتر نمی‌کند) پس در هر دو حالت نمایش داده می‌شود. */}
          <AudioRecorderPanel disabled={submitting} currentAudio={audioFile} onUse={useRecordedAudio} />

          {/* فاز ۰ — سطح نمایش اثر: انتخاب دوگانه + راهنمای یک‌خطی */}
          <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: colors.ink }}>{L("سطح نمایش اثر")}</span>
            <VisibilitySelector value={visibility} onChange={setVisibility} disabled={submitting} />
            <span style={{ fontSize: 10, fontWeight: 600, color: colors.inkMuted, lineHeight: 1.7 }}>
              {L("به‌صورت پیش‌فرض اثر شما برای همه نمایش داده می‌شود؛ با گزینهٔ دوم اثر فقط برای داوران و مدیریت نمایش داده می‌شود.")}
            </span>
          </div>

          <Button fullWidth loading={submitting} onClick={() => void submit()}>
            <Icon name="check" size={16} />
            {L("ثبت ارسال")}
          </Button>
        </div>
      ) : null}

      {/* ── مرحلهٔ اجرا بدون ثبت‌نام ── */}
      {challenge.status === "active" && !detail.joined ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 14px",
            borderRadius: 14,
            background: colors.goldBackground,
            border: "1px solid rgba(191,149,64,.4)",
            color: colors.goldDark,
            fontSize: 12.5,
            fontWeight: 700,
          }}
        >
          <Icon name="clock" size={15} />
          {L("ثبت‌نام این چالش پایان یافته است.")}
        </div>
      ) : null}

      {/* ── مرحلهٔ رأی‌گیری ── */}
      {challenge.status === "judging" ? (
        <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
              padding: "12px 14px",
              borderRadius: 14,
              background: colors.infoBackground,
              border: "1px solid rgba(94,126,140,.4)",
              color: colors.info,
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            <Icon name="info" size={15} />
            {L("رأی اساتید داور جداگانه ثبت می‌شود")}
            {challenge.votingDeadline ? (
              <span style={{ marginInlineStart: "auto", display: "inline-flex", alignItems: "center", gap: 5 }}>
                <Icon name="clock" size={13} />
                {L("مهلت رأی‌گیری")}: {formatAppDateTime(challenge.votingDeadline, lang)}
              </span>
            ) : null}
          </div>

          <strong style={{ fontSize: 13.5, fontWeight: 800, color: colors.ink }}>{L("ارسال‌های شرکت‌کنندگان")}</strong>

          {detail.submissions.length === 0 ? (
            <span style={{ ...typography.caption, color: colors.inkMuted }}>
              {L("هنوز ارسالی برای رأی‌گیری ثبت نشده است")}
            </span>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: wide ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)",
                gap: spacing.md,
                minWidth: 0,
              }}
            >
              {detail.submissions.map((submission) => (
                <SubmissionRow
                  key={submission.participantId}
                  submission={submission}
                  isMine={myParticipant !== null && submission.userId === myParticipant.userId}
                  busy={votingId === submission.participantId}
                  reported={reportedIds.has(submission.participantId)}
                  onVote={() => void vote(submission.participantId)}
                  onReport={() => {
                    setReportError(null);
                    setReportTarget(submission);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* ── چالش لغوشده ── */}
      {challenge.status === "canceled" ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 14px",
            borderRadius: 14,
            background: colors.dangerBackground,
            border: "1px solid rgba(166,81,81,.3)",
            color: colors.danger,
            fontSize: 12.5,
            fontWeight: 700,
          }}
        >
          <Icon name="x" size={15} />
          {L("این چالش لغو شده است.")}
        </div>
      ) : null}

      {/* ── پایان‌یافته: کارنامه و رتبه‌بندی ── */}
      {challenge.status === "finished" ? (
        <div style={{ display: "grid", gap: 14, minWidth: 0 }}>
          {resultsLoading ? <LoadingState label={L("در حال دریافت نتایج…")} /> : null}

          {!resultsLoading && resultsError ? (
            <ErrorState
              title={L("دریافت نتایج ناموفق بود")}
              description={L(resultsError)}
              action={<Button onClick={() => void loadResults()}>{L("تلاش دوباره")}</Button>}
            />
          ) : null}

          {!resultsLoading && !resultsError && results ? (
            <>
              {/* کارنامهٔ من */}
              <div
                style={{
                  display: "grid",
                  gap: 11,
                  padding: 18,
                  borderRadius: 22,
                  border: "1px solid rgba(191,149,64,.45)",
                  background: "linear-gradient(145deg, #f7efd9 0%, #fffaf0 100%)",
                  boxShadow: shadows.sm,
                }}
              >
                <strong style={{ fontSize: 14, fontWeight: 900, color: colors.goldDark, display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <Icon name="award" size={17} />
                  {L("کارنامهٔ چالش")}
                </strong>
                {results.me ? (
                  <>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: colors.inkSecondary }}>{L("رتبهٔ شما")}</span>
                      <strong style={{ fontSize: 21, fontWeight: 900, color: colors.goldDark }}>
                        {challengeRankLabel(results.me.rank, lang, L)}
                      </strong>
                    </div>
                    <div style={{ display: "flex", gap: 6, minWidth: 0 }}>
                      <ScoreColumn label={L("رأی مخاطبان")} value={results.me.audienceScore} lang={lang} highlight />
                      <ScoreColumn label={L("رأی اساتید داور")} value={results.me.judgeScore} lang={lang} highlight />
                      <ScoreColumn label={L("نظر مدیریت")} value={results.me.adminScore} lang={lang} highlight />
                      <ScoreColumn label={L("امتیاز نهایی")} value={results.me.finalScore} lang={lang} highlight />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "8px 13px",
                          borderRadius: radii.pill,
                          background: colors.successBackground,
                          border: "1px solid rgba(94,110,67,.4)",
                          color: colors.success,
                          fontSize: 11.5,
                          fontWeight: 800,
                        }}
                      >
                        <Icon name="sparkle" size={13} />
                        {L("امتیاز پاداش رتبه")}: +{localizedDigits(results.me.pointsBonus, lang)}
                      </span>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "8px 13px",
                          borderRadius: radii.pill,
                          background: colors.goldBackground,
                          border: "1px solid rgba(191,149,64,.45)",
                          color: colors.goldDark,
                          fontSize: 11.5,
                          fontWeight: 800,
                        }}
                      >
                        <Icon name="coins" size={13} />
                        {L("موجودی اینستاقرآن")}: {localizedDigits(results.points?.balance ?? 0, lang)}
                      </span>
                    </div>
                  </>
                ) : (
                  <span style={{ fontSize: 12, fontWeight: 600, color: colors.inkSecondary }}>
                    {L("برای شما در این چالش کارنامه‌ای ثبت نشده است.")}
                  </span>
                )}
              </div>

              {/* رتبه‌بندی نهایی */}
              <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13.5, fontWeight: 800, color: colors.ink }}>{L("رتبه‌بندی نهایی")}</strong>
                  <span style={{ marginInlineStart: "auto", fontSize: 10.5, fontWeight: 600, color: colors.inkMuted }}>
                    {L("پاداش: رتبهٔ اول ۱۰۰، دوم ۷۰، سوم ۵۰، چهارم ۳۰ و پنجم ۲۰ امتیاز اینستاقرآن")}
                  </span>
                </div>
                {results.ranking.length === 0 ? (
                  <span style={{ ...typography.caption, color: colors.inkMuted }}>
                    {L("هنوز رتبه‌ای برای نمایش نیست")}
                  </span>
                ) : (
                  results.ranking.map((row) => <RankingRow key={row.participantId} row={row} />)
                )}
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {/* پانوشت کوچک — شناسه چالش برای پشتیبانی */}
      <span style={{ fontSize: 10, fontWeight: 600, color: colors.inkFaint, textAlign: "end" }}>
        {challengeModeLabel(challenge.mode, L)} · #{localizedDigits(challenge.id, lang)}
      </span>

      {/* فاز ۰ — شیت تغییر سطح نمایش اثر (تا پایان مهلت ارسال) */}
      <Sheet open={visibilitySheetOpen} title={L("سطح نمایش اثر")} onClose={() => setVisibilitySheetOpen(false)}>
        <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
          <VisibilitySelector value={visibilityDraft} onChange={setVisibilityDraft} disabled={changingVisibility} />
          <span style={{ fontSize: 10.5, fontWeight: 600, color: colors.inkMuted, lineHeight: 1.7 }}>
            {L("سطح نمایش فقط تا پایان مهلت ارسال قابل تغییر است.")}
          </span>
          {visibilityError ? (
            <span
              role="alert"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 13px",
                borderRadius: 13,
                background: colors.dangerBackground,
                border: "1px solid rgba(166,81,81,.3)",
                color: colors.danger,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <Icon name="info" size={15} />
              {L(visibilityError)}
            </span>
          ) : null}
          <Button fullWidth loading={changingVisibility} onClick={() => void saveVisibility(visibilityDraft)}>
            <Icon name="check" size={15} />
            {L("تأیید")}
          </Button>
        </div>
      </Sheet>

      {/* فاز ۰ — شیت گزارش تخلف اثر دیگران */}
      <ReportSheet
        open={reportTarget !== null}
        submission={reportTarget}
        busy={reporting}
        error={reportError}
        onClose={() => {
          setReportTarget(null);
          setReportError(null);
        }}
        onSubmit={(reason, note) => void submitReport(reason, note)}
      />
    </section>
  );
}
