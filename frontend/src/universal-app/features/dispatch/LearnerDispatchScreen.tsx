"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UniversalAppConfig } from "../../config";
import { PlatformHttpError } from "../../platform/http";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import { CornerOrnament } from "../../ui/ornaments";
import {
  Avatar,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Icon,
  IllustrationDispatch,
  LoadingState,
  MenuSelect,
  VerticalStepRail,
  colors,
  gradients,
  radii,
  shadows,
  spacing,
  typography,
  type MenuGroup,
  type VerticalStep,
  type VerticalStepStatus,
} from "../../ui";
import { messageOf } from "../../ui/errorMessage";
import { showToast } from "../../ui/toast";
import { useAppearance } from "../../ui/appearance";
import { formatAppDate, formatAppDateTime, persianWeekdayIndex } from "../../ui/jalali";
import { payViaSamanGate } from "../../../lib/saman-gate";
import { formatWalletAmount } from "../wallet/WalletTransactionCard";
import { SelectField } from "../ceremony/fields";
import {
  isWhenInFuture,
  tehranWallToRfc3339,
  upcomingJalaliDays,
  type WhenValue,
} from "../ceremony/schedule";
import { localizedDigits } from "../../ui/persian";
import {
  abandonAwaitingSession,
  cancelDispatchCall,
  chooseDispatchOffer,
  createDispatchCall,
  declineDispatchOffer,
  getCatalog,
  getCurrentDispatchCall,
} from "./api";
import { WaitingRecitation } from "./WaitingRecitation";
import type { DispatchCandidate, DispatchCallView, OfficialService } from "./types";

function fa(n: number, lang: "fa" | "en"): string {
  return new Intl.NumberFormat(lang === "en" ? "en-US" : "fa-IR").format(n);
}

function priceLabel(n: number, lang: "fa" | "en", L: (text: string) => string): string {
  return n === 0 ? L("رایگان") : L("{n} تومان").replace("{n}", localizedDigits(formatWalletAmount(Math.max(0, n)), lang));
}

/** باگ dispatch-stuck-pending — پیام دقیق وقتی فراخوان فعالِ قبلی هنوز باز است. */
const PENDING_CALL_MESSAGE = "فراخوان قبلی شما در انتظار پاسخ است — ابتدا آن را لغو کنید.";

function timeLabelOf(
  call: { flexible: boolean; scheduled_at?: string | null },
  lang: "fa" | "en",
  L: (text: string) => string,
): string {
  if (call.flexible || !call.scheduled_at) return L("جلسهٔ فوری — همین حالا");
  const at = new Date(call.scheduled_at);
  if (Number.isNaN(at.getTime())) return L("در اسرع وقت");
  const now = new Date();
  const diffMin = Math.round((at.getTime() - now.getTime()) / 60000);
  if (diffMin < 60 && diffMin > -60) return L("حدود {n} دقیقهٔ دیگر").replace("{n}", fa(Math.max(0, diffMin), lang));
  return formatAppDateTime(call.scheduled_at, lang, { withWeekday: true });
}

function remainingSeconds(expiresAt: string): number {
  const at = new Date(expiresAt).getTime();
  if (Number.isNaN(at)) return 0;
  return Math.max(0, Math.round((at - Date.now()) / 1000));
}

function countdownLabel(total: number, lang: "fa" | "en"): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${localizedDigits(String(m).padStart(2, "0"), lang)}:${localizedDigits(String(s).padStart(2, "0"), lang)}`;
}

/* رنگ/برچسب درجه از منبع واحد tierMeta — ۱.الف.۲: آبی بین‌المللی، سبز کشوری، قرمز استانی */
const tierBadge: Record<string, { label: string; bg: string; color: string }> = {
  international: { label: "استاد بین‌المللی", bg: "rgba(29,161,242,.12)", color: "#0095F6" },
  grade2: { label: "برگزیدهٔ کشوری", bg: "rgba(34,197,94,.12)", color: "#3AA76D" },
  grade3: { label: "برگزیدهٔ استانی", bg: "rgba(239,68,68,.12)", color: "#E1306C" },
};

function TopicIcon({ icon, size = 22 }: { icon: string; size?: number }) {
  const known = new Set([
    "book", "mic", "quran", "star", "headphones", "award", "sparkle",
    "doc", "heart", "users", "grid", "list", "trending", "refresh",
  ]);
  return <Icon name={(known.has(icon) ? icon : "book") as "book"} size={size} />;
}

function candidateTitle(candidate: DispatchCandidate): string {
  return candidate.tag || candidate.field || "استاد قرآن";
}

function CandidateCard({
  candidate,
  index,
  busy,
  call,
  onChoose,
  onDecline,
}: {
  candidate: DispatchCandidate;
  index: number;
  busy: boolean;
  call: { flexible: boolean; scheduled_at?: string | null } | null;
  onChoose: () => void;
  onDecline: () => void;
}) {
  const { L, lang, N } = useAppearance();
  const badge = tierBadge[candidate.tier];
  return (
    <div
      className="vodda-enter"
      style={{
        border: `1px solid ${colors.sand200}`,
        borderRadius: 18,
        padding: 14,
        display: "grid",
        gap: 10,
        background: colors.surface,
        animationDelay: `${index * 90}ms`,
        boxShadow: shadows.sm,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
        <Avatar name={candidate.name} src={candidate.avatar_url || undefined} size={52} ring={false} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 15, fontWeight: 800, color: colors.ink }}>{N(candidate.name)}</strong>
            {badge ? (
              <span style={{ fontSize: 10, fontWeight: 700, color: badge.color, background: badge.bg, borderRadius: 999, padding: "2px 8px" }}>
                {L(badge.label)}
              </span>
            ) : null}
          </div>
          <span style={{ display: "block", fontSize: 12, color: colors.olive700, marginTop: 2 }}>
            {L(candidateTitle(candidate))}
            {candidate.sessions > 0 ? L(" · {n} جلسه").replace("{n}", fa(candidate.sessions, lang)) : ""}
            {candidate.reviews > 0 ? ` · ⭐ ${localizedDigits(candidate.rating.toFixed(1), lang)}` : ""}
          </span>
        </div>
        <div
          aria-hidden="true"
          style={{
            width: 30, height: 30, borderRadius: "50%", flex: "0 0 30px",
            display: "grid", placeItems: "center",
            background: colors.successBackground, color: colors.olive600,
          }}
        >
          <Icon name="checkCircle" size={16} stroke={2.2} />
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {/* ساعت واقعی فراخوان — نه همیشه «فوری»؛ فراخوان زمان‌مند ساعت خودش را نشان می‌دهد */}
        <span style={chipStyle}>{timeLabelOf(call ?? { flexible: true }, lang, L)}</span>
        <span style={chipStyle}>
          <Icon name="clock" size={11} /> {L("{n} دقیقه").replace("{n}", fa(candidate.duration, lang))}
        </span>
        <span style={{ ...chipStyle, color: colors.olive700, fontWeight: 800, background: colors.olive50, borderColor: colors.olive200 }}>
          {priceLabel(candidate.price, lang, L)}
        </span>
      </div>

      <div style={{ display: "flex", gap: spacing.sm }}>
        <button
          type="button"
          className="vodda-tappable"
          onClick={onDecline}
          disabled={busy}
          style={{ ...fancyGhost, minHeight: 44, flex: "0 0 auto", width: "auto", minWidth: 96, paddingInline: 16, opacity: busy ? 0.6 : 1 }}
        >
          {L("رد")}
        </button>
        <button
          type="button"
          className="vodda-tappable"
          onClick={onChoose}
          disabled={busy}
          style={{ ...fancyPrimary, minHeight: 44, flex: 1, opacity: busy ? 0.65 : 1, cursor: busy ? "wait" : "pointer" }}
        >
          {busy ? L("در حال ثبت…") : L("انتخاب و رزرو این استاد")}
          <Icon name="checkCircle" size={16} />
        </button>
      </div>
    </div>
  );
}

const chipStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  fontSize: 11.5,
  color: colors.inkSecondary,
  background: colors.sand100,
  border: `1px solid ${colors.sand200}`,
  borderRadius: 999,
  padding: "3px 9px",
};

type ScreenMode = "idle" | "searching" | "matched";

/* ─── دکمه‌های فانتزی فراخوان — گرادیانی/پیل به‌جای کادر ─── */
const fancyPrimary: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  minHeight: 50,
  paddingInline: 20,
  borderRadius: 999,
  border: "none",
  cursor: "pointer",
  fontFamily: typography.fontFamily,
  fontWeight: 800,
  fontSize: 14,
  color: colors.onOlive,
  background: gradients.hero,
  boxShadow: shadows.olive,
  width: "100%",
};

const fancyGold: React.CSSProperties = {
  ...fancyPrimary,
  color: "#fffaf0",
  background: "linear-gradient(145deg,#d8b869,#b8923c)",
  boxShadow: "0 10px 26px rgba(184,146,60,.38)",
};

const fancyGhost: React.CSSProperties = {
  ...fancyPrimary,
  color: colors.inkSecondary,
  background: colors.surface,
  border: `1.5px solid ${colors.sand200}`,
  boxShadow: "none",
  fontWeight: 700,
};

export function LearnerDispatchScreen({ config }: { config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang, N } = useAppearance();
  const [catalog, setCatalog] = useState<OfficialService[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [selectedTopic, setSelectedTopic] = useState<OfficialService | null>(null);
  const [note, setNote] = useState("");
  const [whenMode, setWhenMode] = useState<"now" | "later">("now");
  const [when, setWhen] = useState<WhenValue>(() => {
    const nowHour = new Date().getHours();
    return { localDate: upcomingJalaliDays(1)[0]?.localDate ?? "", hh: Math.min(Math.max(nowHour + 2, 8), 22), mm: 0 };
  });
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState("");
  const [view, setView] = useState<DispatchCallView | null>(null);
  const [busyOffer, setBusyOffer] = useState(0);
  const [canceling, setCanceling] = useState(false);
  // صرف‌نظر از رزرو در انتظار پرداخت (کارت «پرداخت ناتمام») + پنجرهٔ قوانین لغو
  const [abandoning, setAbandoning] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [resuming, setResuming] = useState(true);
  const [payMethod, setPayMethod] = useState<"wallet" | "gateway">("gateway");
  const [tick, setTick] = useState(0);
  // ویزارد مرحله‌ای فراخوان — هر مرحله چرخهٔ مستقل خودش: ۰ موضوع، ۱ زمان، ۲ ثبت
  const [composerStep, setComposerStep] = useState(0);
  const pollRef = useRef<number | null>(null);
  /** فراخوانی که کاربر با «فراخوان جدید» از آن عبور کرده — تا کارت موفقیت
   *  دوباره روی آهنگ‌ساز تحمیل نشود و بتوان فراخوان تازه ساخت. */
  const dismissedCallIdRef = useRef(0);

  const call = view?.call ?? null;
  const mode: ScreenMode = call ? (call.status === "searching" ? "searching" : "matched") : "idle";

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError("");
    try {
      setCatalog(await getCatalog(runtime));
    } catch (error) {
      setCatalogError(messageOf(error, "دریافت فهرست موضوعات ناموفق بود."));
    } finally {
      setCatalogLoading(false);
    }
  }, [runtime]);

  const refresh = useCallback(async () => {
    try {
      const current = await getCurrentDispatchCall(runtime);
      const dismissed = dismissedCallIdRef.current;
      if (current.call && dismissed > 0 && current.call.id === dismissed && current.call.status !== "searching") {
        // کاربر آگاهانه «فراخوان جدید» را زده — آهنگ‌ساز باید باز بماند
        setView({ call: null, candidates: [] });
      } else {
        setView(current);
      }
    } catch {
      // polling errors are non-fatal
    } finally {
      setResuming(false);
    }
  }, [runtime]);

  useEffect(() => {
    void loadCatalog();
    void refresh();
  }, [loadCatalog, refresh]);

  // Live polling while a call is active.
  useEffect(() => {
    if (mode === "idle") return;
    pollRef.current = window.setInterval(() => {
      void refresh();
      setTick((value) => value + 1);
    }, 2500);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [mode, refresh]);

  const secondsLeft = useMemo(
    () => (call ? remainingSeconds(call.expires_at) : 0),
    // recompute when the poll tick advances so the countdown stays live
    [call, tick],
  );

  const grouped = useMemo(() => {
    const groups = new Map<string, OfficialService[]>();
    for (const item of catalog) {
      const rows = groups.get(item.category) ?? [];
      rows.push(item);
      groups.set(item.category, rows);
    }
    return [...groups.entries()];
  }, [catalog]);

  /* گزینه‌های شمسی «زمان مشخص» — هم‌سو با فرم مراسم (A3/B1) */
  const dayOptions = useMemo(
    () =>
      upcomingJalaliDays(7).map((day, index) => {
        const [gy, gm, gd] = day.localDate.split("-").map(Number);
        const weekdayIndex = persianWeekdayIndex(new Date(gy, gm - 1, gd).getDay());
        if (lang === "en") {
          const dateLabel = formatAppDate(day.localDate, "en", { withWeekday: weekdayIndex, withYear: false });
          const prefix = index === 0 ? L("امروز") : index === 1 ? L("فردا") : "";
          return { value: day.localDate, label: prefix ? `${prefix} — ${dateLabel}` : dateLabel };
        }
        const prefix = index === 0 ? L("امروز") : index === 1 ? L("فردا") : day.weekday;
        return { value: day.localDate, label: `${prefix} — ${day.dayLabel}` };
      }),
    [lang, L],
  );

  const timeOptions = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [];
    for (let hh = 8; hh <= 23; hh += 1) {
      for (const mm of [0, 30]) {
        options.push({
          value: `${hh}:${mm}`,
          label: `${localizedDigits(String(hh).padStart(2, "0"), lang)}:${localizedDigits(String(mm).padStart(2, "0"), lang)}`,
        });
      }
    }
    return options;
  }, [lang]);

  const start = useCallback(async () => {
    if (!selectedTopic || creating) return;
    if (whenMode === "later" && !isWhenInFuture(when)) {
      setActionError(L("زمان انتخاب‌شده باید حداقل ۱۵ دقیقه در آینده باشد."));
      return;
    }
    setCreating(true);
    setActionError("");
    try {
      // باگ dispatch-stuck-pending — پیش از ثبت، فراخوان فعال قبلی بررسی می‌شود تا کاربر
      // به‌جای خطای مبهم سرور، پیام دقیق بگیرد و همان فراخوان با دکمهٔ لغو نمایش داده شود.
      const precheck = await getCurrentDispatchCall(runtime);
      if (precheck.call && (precheck.call.status === "searching" || precheck.call.status === "matched")) {
        setView(precheck);
        setActionError(PENDING_CALL_MESSAGE);
        return;
      }
      const scheduledAt = whenMode === "later" ? tehranWallToRfc3339(when) || null : null;
      const created = await createDispatchCall(runtime, {
        officialServiceId: selectedTopic.id,
        note,
        scheduledAt,
        flexible: whenMode === "now",
      });
      showToast(L("فراخوان شما برای اساتید این موضوع ارسال شد"));
      setView(created);
    } catch (error) {
      // رقابت احتمالی (مثلاً ثبت در دستگاه دیگر): وضعیت واقعی را بگیر؛
      // اگر فراخوان فعال هست، همان با دکمهٔ لغو نشان داده می‌شود نه خطای بی‌مسیر.
      try {
        const current = await getCurrentDispatchCall(runtime);
        if (current.call && (current.call.status === "searching" || current.call.status === "matched")) {
          setView(current);
          setActionError(PENDING_CALL_MESSAGE);
          return;
        }
      } catch {
        // بررسی وضعیت ناموفق بود — پیام اصلی خطا نشان داده می‌شود
      }
      setActionError(messageOf(error, "ثبت فراخوان انجام نشد."));
    } finally {
      setCreating(false);
    }
  }, [creating, note, runtime, selectedTopic, when, whenMode, L]);

  const cancel = useCallback(async () => {
    if (!call || canceling) return;
    setCanceling(true);
    setActionError("");
    try {
      await cancelDispatchCall(runtime, call.id);
      setView({ call: null, candidates: [] });
    } catch (error) {
      setActionError(messageOf(error, "لغو فراخوان انجام نشد."));
    } finally {
      setCanceling(false);
    }
  }, [call, canceling, runtime]);

  // صرف‌نظر آگاهانه از رزرو در انتظار پرداخت — چاهِ مرگِ «فراخوان جدید» قبلی این بود که
  // رزرو awaiting سر جایش می‌ماند و فراخوان تازه با خطای PENDING_CALL می‌بُرد؛
  // اکنون با POST /sessions/:id/abandon فراخوان سمت سرور آزاد می‌شود.
  const abandonAwaiting = useCallback(async () => {
    const sessionId = call?.session_id;
    if (!sessionId || abandoning) return;
    setAbandoning(true);
    setActionError("");
    try {
      await abandonAwaitingSession(runtime, sessionId);
      showToast(L("رزرو لغو شد؛ اکنون می‌توانید فراخوان جدید ثبت کنید"));
      if (call) dismissedCallIdRef.current = call.id;
      setView({ call: null, candidates: [] });
      // فراخوان به‌صورت خودکار سمت سرور آزاد شده — وضعیت تازه گرفته می‌شود
      void refresh();
    } catch (error) {
      setActionError(messageOf(error, "صرف‌نظر از رزرو انجام نشد."));
    } finally {
      setAbandoning(false);
    }
  }, [abandoning, call, runtime, refresh, L]);

  const choose = useCallback(
    async (offerId: number) => {
      if (!call || busyOffer) return;
      setBusyOffer(offerId);
      setActionError("");
      try {
        // پاسخ رایگان (قیمت صفر) بدون انتخاب روش پرداخت رزرو می‌شود.
        const offer = (view?.candidates ?? []).find((item) => item.offer_id === offerId);
        const method = offer && offer.price === 0 ? "" : payMethod;
        const result = await chooseDispatchOffer(runtime, call.id, offerId, method);
        await refresh();
        if (result.token) {
          // پست فرم توکن به OnlinePG از مرورگر کاربر — دقیقاً مثل منافسه، در همان تب
          payViaSamanGate(result.token);
        }
      } catch (error) {
        if (payMethod === "wallet" && error instanceof PlatformHttpError && error.status === 400) {
          setActionError(L("کیف پول شما کافی نیست. ابتدا کیف پول را شارژ کنید یا پرداخت آنلاین را برگزینید."));
        } else {
          setActionError(messageOf(error, "ثبت رزرو انجام نشد."));
        }
        await refresh();
      } finally {
        setBusyOffer(0);
      }
    },
    [busyOffer, call, payMethod, refresh, runtime, view, L],
  );

  const decline = useCallback(
    async (offerId: number) => {
      if (!call || busyOffer) return;
      setBusyOffer(offerId);
      setActionError("");
      try {
        const updated = await declineDispatchOffer(runtime, call.id, offerId);
        setView(updated);
      } catch (error) {
        setActionError(messageOf(error, "رد پاسخ انجام نشد."));
      } finally {
        setBusyOffer(0);
      }
    },
    [busyOffer, call, runtime],
  );

  /* قاعدهٔ قلاب‌ها — «dispatch-hooks-crash»: هر useMemo/useState باید پیش از
   * بازگشت‌های شرطی (matched/searching) فراخوانی شود؛ در غیر این صورت گذار
   * idle→searching شمارش قلاب‌ها را عوض می‌کند، React با خطای «Rendered fewer
   * hooks than expected» کل درخت را می‌بندد و کاربر به‌جای صفحهٔ انتظار فراخوان،
   * مرز خطای وب («بارگذاری این صفحه کامل نشد») را می‌بیند. */
  const composerSteps = useMemo(
    () => [
      { key: "topic", title: L("موضوع"), icon: "book" as const },
      { key: "time", title: L("زمان"), icon: "calendar" as const },
      { key: "submit", title: L("ثبت"), icon: "checkCircle" as const },
    ],
    [L],
  );
  const topicGroups = useMemo<MenuGroup[]>(
    () => grouped.map(([category, items]) => ({
      title: L(category),
      items: items.map((item) => ({
        key: String(item.id),
        title: L(item.title),
        icon: item.icon,
      })),
    })),
    [grouped, L],
  );

  // پنجرهٔ قوانین لغو — از هر سه نما (جست‌وجو، موفقیت، انتظار پرداخت) با پیوند «قوانین لغو» باز می‌شود
  const rulesDialog = (
    <Dialog open={rulesOpen} title={L("قوانین لغو فراخوان و رزرو")} onClose={() => setRulesOpen(false)}>
      <div style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
          <span aria-hidden="true" style={ruleBadge}>{localizedDigits(1, lang)}</span>
          <span style={ruleText}>{L("فراخوان در حال جست‌وجو: لغو در هر لحظه رایگان است؛ اساتیدِ آماده‌شده مطلع می‌شوند.")}</span>
        </div>
        <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
          <span aria-hidden="true" style={ruleBadge}>{localizedDigits(2, lang)}</span>
          <span style={ruleText}>
            {L("رزرو توافق‌شده — لغو توسط کاربر:")}
            <span style={{ display: "grid", gap: 6, marginTop: 6 }}>
              {[
                L("تا ۱۲ ساعت پیش از شروع جلسه: بازگشت کامل وجه"),
                L("بین ۴ تا ۱۲ ساعت: بازگشت ۵۰٪ — بخشِ زمانِ رزروشده به استاد تعلق می‌گیرد"),
                L("کمتر از ۴ ساعت پیش از شروع: بدون بازگشت (جریمهٔ کامل — جبران رزرو وقت استاد؛ الگوی بازار italki/Verbling)"),
              ].map((line) => (
                <span key={line} style={{ display: "flex", gap: 7, alignItems: "flex-start" }}>
                  <span aria-hidden="true" style={{ flex: "0 0 auto", color: colors.gold, fontWeight: 900 }}>•</span>
                  <span style={{ flex: 1, minWidth: 0 }}>{line}</span>
                </span>
              ))}
            </span>
          </span>
        </div>
        <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
          <span aria-hidden="true" style={ruleBadge}>{localizedDigits(3, lang)}</span>
          <span style={ruleText}>{L("لغو توسط استاد: در هر لحظه بازگشت کامل وجه به کاربر + اعلان.")}</span>
        </div>
        <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
          <span aria-hidden="true" style={ruleBadge}>{localizedDigits(4, lang)}</span>
          <span style={ruleText}>{L("رزرو در انتظار پرداخت: تا ۴۵ دقیقه فرصت پرداخت؛ صرف‌نظر = لغو فوری بدون هرگونه مبلغ.")}</span>
        </div>
        <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
          <span aria-hidden="true" style={ruleBadge}>{localizedDigits(5, lang)}</span>
          <span style={ruleText}>{L("اختلاف و غیبت: از طریق رسیدگی ادمین و پاداش غیبت.")}</span>
        </div>
      </div>
      <Button variant="secondary" fullWidth style={{ marginTop: spacing.md }} onClick={() => setRulesOpen(false)}>{L("بستن")}</Button>
    </Dialog>
  );

  // ── success state ──
  if (mode === "matched" && call) {
    const candidate = (view?.candidates ?? []).find((item) => item.teacher_id === call.matched_teacher_id);
    // پنجرهٔ درگاه رها شده — کارت موفقیت دروغ است؛ کارت «پرداخت ناتمام» با
    // راهنمای پرداخت دوباره نمایش داده می‌شود تا جلسهٔ awaiting گم نشود.
    const awaitingPayment = view?.payment_state === "awaiting_payment";
    if (awaitingPayment) {
      return (
        <div className="vodda-screen" style={{ display: "grid", gap: spacing.xl }}>
          <Card elevated className="vodda-enter" style={{ display: "grid", gap: spacing.lg, textAlign: "center", padding: 22 }}>
            <div
              aria-hidden="true"
              style={{
                width: 76, height: 76, display: "grid", placeItems: "center", marginInline: "auto",
                borderRadius: "50%", color: "#fffaf0", background: "linear-gradient(145deg,#d8b869,#b8923c)",
                boxShadow: "0 10px 26px rgba(184,146,60,.38)",
              }}
            >
              <Icon name="clock" size={34} stroke={2.2} />
            </div>
            <div>
              <h2 style={{ ...typography.title, margin: 0 }}>{L("پرداخت رزرو ناتمام ماند")}</h2>
              <p style={{ ...typography.body, color: colors.inkSecondary, marginBottom: 0, marginTop: 6 }}>
                {L("انتخاب استاد ثبت شد اما پرداخت آنلاین کامل نشد. تا {n} دقیقه فرصت دارید از بخش جلسات، پرداخت را دوباره انجام دهید تا رزرو قطعی شود؛ پس از آن رزرو آزاد می‌شود.")
                  .replace("{n}", fa(45, lang))}
              </p>
            </div>
            {candidate ? (
              <div style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "right", background: colors.sand100, borderRadius: 16, padding: 12 }}>
                <Avatar name={candidate.name} src={candidate.avatar_url || undefined} size={48} ring={false} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: "block", fontSize: 14.5, color: colors.ink }}>{N(candidate.name)}</strong>
                  <span style={{ fontSize: 12, color: colors.inkMuted }}>
                    {priceLabel(candidate.price, lang, L)} · {timeLabelOf(call, lang, L)}
                  </span>
                </div>
              </div>
            ) : null}
            {actionError ? (
              <p role="alert" style={{ ...typography.bodySmall, padding: spacing.md, borderRadius: radii.md, background: colors.dangerBackground, color: colors.danger, margin: 0 }}>
                {L(actionError)}
              </p>
            ) : null}
            <Button fullWidth onClick={() => navigateApp("/sessions", config)}>{L("پرداخت دوباره از جلسات من")}</Button>
            {/* صرف‌نظر واقعی از رزرو awaiting — جای دکمهٔ مردهٔ «فراخوان جدید» که فقط محو می‌کرد؛
                اکنون POST /sessions/:id/abandon فراخوان را آزاد می‌کند و بن‌بست PENDING_CALL می‌شکند. */}
            <Button variant="danger" fullWidth loading={abandoning} onClick={() => void abandonAwaiting()}>
              {L("صرف‌نظر از این رزرو")}
            </Button>
            <button type="button" className="vodda-tappable" onClick={() => setRulesOpen(true)} style={linkQuiet}>
              <Icon name="shield" size={14} />
              {L("قوانین لغو")}
            </button>
          </Card>
          {rulesDialog}
        </div>
      );
    }
    return (
      <div className="vodda-screen" style={{ display: "grid", gap: spacing.xl }}>
        <Card elevated className="vodda-enter" style={{ display: "grid", gap: spacing.lg, textAlign: "center", padding: 22 }}>
          <div
            aria-hidden="true"
            style={{
              width: 76, height: 76, display: "grid", placeItems: "center", marginInline: "auto",
              borderRadius: "50%", color: colors.onOlive, background: gradients.hero, boxShadow: shadows.olive,
            }}
          >
            <Icon name="checkCircle" size={36} stroke={2.2} />
          </div>
          <div>
            <h2 style={{ ...typography.title, margin: 0 }}>{L("جلسه شما رزرو شد 🎉")}</h2>
            <p style={{ ...typography.body, color: colors.inkSecondary, marginBottom: 0, marginTop: 6 }}>
              {L("موضوع «{topic}» با استاد {name} ثبت شد و در انتظار تأیید نهایی استاد است.")
                .replace("{topic}", L(call.topic_title))
                .replace("{name}", N(candidate?.name ?? "انتخاب‌شده"))}
            </p>
          </div>
          {candidate ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "right", background: colors.sand100, borderRadius: 16, padding: 12 }}>
              <Avatar name={candidate.name} src={candidate.avatar_url || undefined} size={48} ring={false} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong style={{ display: "block", fontSize: 14.5, color: colors.ink }}>{N(candidate.name)}</strong>
                <span style={{ fontSize: 12, color: colors.inkMuted }}>
                  {priceLabel(candidate.price, lang, L)} · {timeLabelOf(call, lang, L)}
                </span>
              </div>
            </div>
          ) : null}
          <Button fullWidth onClick={() => navigateApp("/sessions", config)}>{L("پیگیری در جلسات من")}</Button>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              if (call) dismissedCallIdRef.current = call.id;
              setView({ call: null, candidates: [] });
              void refresh();
            }}
          >
            {L("فراخوان جدید")}
          </Button>
          {/* لغو رزرو جلسه — به جزئیات جلسه می‌رود که لغو پلکانی با پیش‌نمایش بازگشت وجه دارد؛
              پس از لغو آن‌جا، فراخوان سمت سرور آزاد و فراخوان جدید ممکن می‌شود. */}
          {call.session_id ? (
            <Button
              variant="danger"
              fullWidth
              onClick={() => navigateApp(`/session/${String(call.session_id)}`, config)}
            >
              {L("لغو رزرو جلسه")}
            </Button>
          ) : null}
          <button type="button" className="vodda-tappable" onClick={() => setRulesOpen(true)} style={linkQuiet}>
            <Icon name="shield" size={14} />
            {L("قوانین لغو")}
          </button>
        </Card>
        {rulesDialog}
      </div>
    );
  }

  // ── live searching state ──
  if (mode === "searching" && call) {
    return (
      <div className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
        <div
          className="vodda-enter"
          style={{
            position: "relative",
            overflow: "hidden",
            borderRadius: 22,
            padding: 20,
            color: colors.onOlive,
            background: gradients.deep,
            boxShadow: shadows.olive,
          }}
        >
          <span aria-hidden="true" className="vodda-dispatch-pulse" style={{ position: "absolute", insetInlineStart: 18, top: 18 }} />
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ display: "grid", placeItems: "center", width: 46, height: 46, borderRadius: 15, background: "rgba(255,255,255,.14)" }}>
              <TopicIcon icon={call.topic_icon} size={24} />
            </div>
            <div style={{ minWidth: 0 }}>
              <strong style={{ display: "block", fontSize: 16.5, fontWeight: 800 }}>{L(call.topic_title)}</strong>
              <span style={{ fontSize: 12.5, opacity: 0.85 }}>{timeLabelOf(call, lang, L)}</span>
            </div>
            <div style={{ marginInlineStart: "auto", textAlign: "center" }}>
              <strong dir="ltr" style={{ display: "block", fontSize: 19, fontVariantNumeric: "tabular-nums" }}>
                {countdownLabel(secondsLeft, lang)}
              </strong>
              <span style={{ fontSize: 11.5, opacity: 0.78 }}>{L("مهلت فراخوان")}</span>
            </div>
          </div>
          <p style={{ margin: "14px 0 0", fontSize: 13, lineHeight: 1.9, opacity: 0.92 }}>
            {L("درخواست شما بین همه اساتید این موضوع پخش شد. استادانی که زودتر اعلام آمادگی کنند، همین‌جا زنده نمایش داده می‌شوند.")}
          </p>
        </div>

        {/* صدای انتظار فراخوان — تلاوت قرآن تا رسیدن نخستین پاسخ؛ با قطعِ اختیاری */}
        <WaitingRecitation />

        {call.note ? (
          <Card style={{ padding: 14, borderRadius: 18, display: "flex", gap: 9, alignItems: "flex-start" }}>
            <Icon name="message" size={17} />
            <p style={{ margin: 0, fontSize: 13, color: colors.inkSecondary, lineHeight: 1.9 }}>{L(call.note)}</p>
          </Card>
        ) : null}

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <strong style={{ fontSize: 15, color: colors.ink }}>{L("استادهای آماده")}</strong>
          <span style={{ background: colors.olive600, color: colors.onOlive, borderRadius: 999, fontSize: 12, fontWeight: 800, padding: "2px 10px" }}>
            {fa((view?.candidates ?? []).length, lang)}
          </span>
          <span style={{ marginInlineStart: "auto", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.olive700 }}>
            <span aria-hidden="true" style={liveDotStyle} /> {L("زنده")}
          </span>
        </div>

        {(view?.candidates ?? []).length > 0 && (view?.candidates ?? []).every((item) => item.price === 0) ? (
          <div
            role="status"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              padding: "11px 13px",
              borderRadius: 16,
              background: colors.goldBackground,
              border: `1px solid ${colors.gold}`,
              color: colors.goldDark,
              fontSize: 12.5,
              fontWeight: 700,
              lineHeight: 1.8,
            }}
          >
            <Icon name="gift" size={17} stroke={2.2} style={{ flex: "0 0 auto" }} />
            <span>{L("همهٔ پاسخ‌های این فراخوان")} <b>{L("رایگان")}</b>{L("هستند؛ با انتخاب استاد، جلسه بدون پرداخت ثبت می‌شود.")}</span>
          </div>
        ) : (
          <div
            role="radiogroup"
            aria-label={L("روش پرداخت")}
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: 6, borderRadius: 16, border: `1px solid ${colors.border}`, background: colors.surface }}
          >
            {([
              ["gateway", L("پرداخت آنلاین (سامان)")],
              ["wallet", L("پرداخت از کیف پول")],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={payMethod === value}
                onClick={() => setPayMethod(value)}
                style={{
                  padding: "10px 8px",
                  borderRadius: 11,
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  color: payMethod === value ? colors.onOlive : colors.inkSecondary,
                  background: payMethod === value ? colors.olive600 : "transparent",
                  border: "none",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {(view?.candidates ?? []).length === 0 ? (
          <Card style={{ padding: 20, borderRadius: 20, textAlign: "center" }}>
            <div style={{ display: "grid", placeItems: "center", gap: 10 }}>
              <div
                aria-hidden="true"
                style={{
                  width: 58, height: 58, borderRadius: "50%", display: "grid", placeItems: "center",
                  background: colors.olive50, color: colors.olive600,
                }}
                className="vodda-dispatch-radar"
              >
                <Icon name="bell" size={24} />
              </div>
              <strong style={{ fontSize: 14.5, color: colors.ink }}>{L("در انتظار نخستین پاسخ…")}</strong>
              <p style={{ margin: 0, fontSize: 12.5, color: colors.inkMuted, lineHeight: 1.9 }}>
                {L("فراخوان شما برای اساتید «{topic}» ارسال شد. معمولاً نخستین پاسخ‌ها در چند دقیقه می‌رسند.").replace("{topic}", L(call.topic_title))}
              </p>
            </div>
          </Card>
        ) : (
          <div style={{ display: "grid", gap: spacing.md }}>
            {(view?.candidates ?? []).map((candidate, index) => (
              <CandidateCard
                key={candidate.offer_id}
                candidate={candidate}
                index={index}
                busy={busyOffer === candidate.offer_id}
                call={call}
                onChoose={() => void choose(candidate.offer_id)}
                onDecline={() => void decline(candidate.offer_id)}
              />
            ))}
          </div>
        )}

        {actionError ? (
          <p role="alert" style={{ ...typography.bodySmall, padding: spacing.md, borderRadius: radii.md, background: colors.dangerBackground, color: colors.danger, margin: 0 }}>
            {L(actionError)}
          </p>
        ) : null}

        <div style={{ position: "sticky", zIndex: 12, bottom: "calc(68px + env(safe-area-inset-bottom))", padding: "8px 0 12px", background: colors.sand50, display: "flex", gap: 10, alignItems: "center" }}>
          <button
            type="button"
            className="vodda-tappable"
            disabled={canceling}
            onClick={() => void cancel()}
            style={{ ...fancyGhost, minHeight: 50, flex: 1, opacity: canceling ? 0.65 : 1, cursor: canceling ? "wait" : "pointer" }}
          >
            {canceling ? L("در حال لغو…") : L("لغو فراخوان")}
          </button>
          {/* قوانین لغو — در کنار دکمهٔ چسبان لغو، بدون ترک صفحه */}
          <button type="button" className="vodda-tappable" onClick={() => setRulesOpen(true)} style={{ ...linkQuiet, flex: "0 0 auto" }}>
            <Icon name="shield" size={14} />
            {L("قوانین لغو")}
          </button>
        </div>
        {rulesDialog}
      </div>
    );
  }

  // ── idle: ویزارد مرحله‌ای فراخوان — موضوع → زمان → ثبت ──
  const topic = selectedTopic;
  const composerValid = (step: number): boolean => {
    switch (step) {
      case 0: return topic !== null;
      case 1: return whenMode === "later" ? isWhenInFuture(when) : true;
      default: return true;
    }
  };
  const whenLabelValue =
    whenMode === "now"
      ? L("جلسهٔ فوری — همین حالا")
      : (() => {
          const option = dayOptions.find((item) => item.value === when.localDate);
          return `${option?.label ?? when.localDate} · ${localizedDigits(String(when.hh).padStart(2, "0"), lang)}:${localizedDigits(String(when.mm).padStart(2, "0"), lang)}`;
        })();

  /* وضعیت هر مرحله روی ریل — پیشِ فعال «انجام‌شده»، فعلی «چراغ تپنده»، بعدی «خاموش» */
  const stepStatus = (index: number): VerticalStepStatus =>
    index < composerStep ? "done" : index === composerStep ? "active" : "todo";

  /* ویزارد عمودی چراغ سبز — مرحلهٔ کامل به ردیف فشردهٔ خلاصه‌دار جمع می‌شود و فقط
   * بدنهٔ مرحلهٔ فعلی رندر می‌شود؛ با تکمیل مراحل صفحه بلند نمی‌شود (فرم ثابت می‌ماند). */
  const wizardSteps: VerticalStep[] = [
    {
      key: composerSteps[0].key,
      title: composerSteps[0].title,
      icon: composerSteps[0].icon,
      status: stepStatus(0),
      summary: stepStatus(0) === "done" && topic ? L(topic.title) : undefined,
      body:
        composerStep === 0 ? (
          <div style={{ display: "grid", gap: 12 }}>
            {catalogLoading ? (
              <LoadingState label={L("در حال دریافت موضوعات…")} />
            ) : catalogError ? (
              <ErrorState
                title={L("دریافت موضوعات ناموفق بود")}
                description={L(catalogError)}
                action={<Button variant="secondary" onClick={() => void loadCatalog()}>{L("تلاش دوباره")}</Button>}
              />
            ) : catalog.length === 0 ? (
              <EmptyState
                illustration={<IllustrationDispatch size={150} />}
                title={L("موضوعی برای فراخوان نیست")}
                description={L("فهرست رسمی موضوعات خالی است.")}
              />
            ) : (
              <>
                <MenuSelect
                  ariaLabel={L("انتخاب موضوع آموزش")}
                  placeholder={L("موضوع را از فهرست رسمی وُدّا انتخاب کنید…")}
                  displayTitle={topic ? L(topic.title) : undefined}
                  displaySub={topic ? topic.category : undefined}
                  displayIcon={topic?.icon}
                  countLabel={L("موضوع")}
                  searchable
                  searchPlaceholder={L("جستجو در موضوعات؛ مثلاً تجوید، حفظ، صوت و لحن…")}
                  groups={topicGroups}
                  onPick={(key) => {
                    const picked = catalog.find((item) => String(item.id) === key);
                    if (!picked) return;
                    setSelectedTopic(picked);
                    setActionError("");
                  }}
                />
                {topic ? (
                  <div
                    role="status"
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "11px 13px",
                      borderRadius: 15,
                      background: colors.olive50,
                      border: `1px solid ${colors.olive100}`,
                    }}
                  >
                    <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 34, height: 34, flex: "0 0 34px", borderRadius: 11, background: colors.olive600, color: colors.onOlive }}>
                      <TopicIcon icon={topic.icon} size={17} />
                    </span>
                    <span style={{ minWidth: 0, flex: 1, fontSize: 12, color: colors.olive700, lineHeight: 1.9, fontWeight: 600 }}>
                      {topic.description}
                    </span>
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 12, color: colors.inkMuted, lineHeight: 1.9 }}>
                    {L("از فهرست رسمی خدمات وُدّا — {n} موضوع تأییدشده").replace("{n}", fa(catalog.length, lang))}
                  </p>
                )}
              </>
            )}
            {/* ادامه — تا انتخاب موضوع غیرفعال است؛ بدنه فقط برای مرحلهٔ فعلی باز می‌ماند */}
            <button
              type="button"
              className="vodda-tappable"
              disabled={!composerValid(0)}
              onClick={() => setComposerStep(1)}
              style={{ ...fancyPrimary, opacity: composerValid(0) ? 1 : 0.55, cursor: composerValid(0) ? "pointer" : "not-allowed" }}
            >
              {L("ادامه")}
              <Icon name="chevronL" size={15} />
            </button>
          </div>
        ) : undefined,
    },
    {
      key: composerSteps[1].key,
      title: composerSteps[1].title,
      icon: composerSteps[1].icon,
      status: stepStatus(1),
      summary: stepStatus(1) === "done" ? whenLabelValue : undefined,
      body:
        composerStep === 1 ? (
          <div style={{ display: "grid", gap: 12 }}>
            <strong style={{ fontSize: 13.5, color: colors.ink }}>{L("چه زمانی؟")}</strong>
            <div style={{ display: "flex", gap: spacing.sm, flexWrap: "wrap" }}>
              <button type="button" aria-pressed={whenMode === "now"} onClick={() => setWhenMode("now")} className="vodda-tappable" style={fancyWhen(whenMode === "now", true)}>
                <Icon name="sparkle" size={14} /> {L("جلسهٔ فوری — همین حالا")}
              </button>
              <button type="button" aria-pressed={whenMode === "later"} onClick={() => setWhenMode("later")} className="vodda-tappable" style={fancyWhen(whenMode === "later", false)}>
                <Icon name="calendar" size={14} /> {L("زمان مشخص")}
              </button>
            </div>
            {whenMode === "now" ? (
              <div
                role="note"
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 9,
                  marginTop: 2,
                  padding: "10px 12px",
                  borderRadius: 14,
                  border: `1px solid ${colors.goldSoft}`,
                  background: gradients.cream,
                }}
              >
                <span aria-hidden="true" style={{ width: 30, height: 30, display: "grid", placeItems: "center", flex: "0 0 30px", borderRadius: 10, background: "linear-gradient(145deg,#d8b869,#b8923c)", color: colors.onOlive }}>
                  <Icon name="sparkle" size={15} stroke={2.2} />
                </span>
                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: 12.5, fontWeight: 800, color: colors.goldInk }}>{L("فراخوان فوری فقط به اساتید آمادهٔ همین لحظه می‌رسد")}</strong>
                  <span style={{ display: "block", fontSize: 11.5, color: colors.goldInkSoft, lineHeight: 1.8, marginTop: 2 }}>
                    {L("این فراخوان فقط برای اساتیدی ارسال می‌شود که «جلسهٔ فوری» را فعال کرده‌اند و معمولاً در چند دقیقه پاسخ می‌گیرید؛ ساعت دقیق با توافق استاد مشخص می‌شود.")}
                  </span>
                </span>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: spacing.sm, marginTop: 2 }}>
                <SelectField
                  ariaLabel={L("روز جلسه")}
                  value={when.localDate}
                  onChange={(next) => setWhen((previous) => ({ ...previous, localDate: next }))}
                  options={dayOptions}
                />
                <SelectField
                  ariaLabel={L("ساعت جلسه")}
                  value={`${when.hh}:${when.mm}`}
                  onChange={(next) => {
                    const [hh, mm] = next.split(":").map(Number);
                    setWhen((previous) => ({ ...previous, hh, mm }));
                  }}
                  options={timeOptions}
                />
              </div>
            )}
            <p style={{ margin: 0, fontSize: 12, color: colors.inkMuted, lineHeight: 1.8 }}>
              {whenMode === "later"
                ? L("ساعت‌ها به وقت تهران است؛ زمان نهایی با تأیید استاد قطعی می‌شود.")
                : L("بعد از ثبت، اساتید آماده اعلام حضور می‌کنند و شما یکی را انتخاب می‌کنید.")}
            </p>
            {/* ناوبری مرحلهٔ زمان — بازگشت به موضوع یا ادامه به ثبت */}
            <div style={{ display: "flex", gap: spacing.sm }}>
              <button type="button" className="vodda-tappable" onClick={() => setComposerStep(0)} style={{ ...fancyGhost, flex: "0 0 auto", width: "auto", minWidth: 118 }}>
                {L("بازگشت")}
              </button>
              <button
                type="button"
                className="vodda-tappable"
                disabled={!composerValid(1)}
                onClick={() => setComposerStep(2)}
                style={{ ...fancyPrimary, flex: 1, opacity: composerValid(1) ? 1 : 0.55, cursor: composerValid(1) ? "pointer" : "not-allowed" }}
              >
                {L("ادامه")}
                <Icon name="chevronL" size={15} />
              </button>
            </div>
          </div>
        ) : undefined,
    },
    {
      key: composerSteps[2].key,
      title: composerSteps[2].title,
      icon: composerSteps[2].icon,
      status: stepStatus(2),
      body:
        composerStep === 2 ? (
          <div style={{ display: "grid", gap: 12 }}>
            <strong style={{ fontSize: 13.5, color: colors.ink }}>{L("بازبینی و ثبت فراخوان")}</strong>
            <div style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "10px 13px", borderRadius: 13, background: colors.sand50, border: `1px solid ${colors.sand150}` }}>
                <span style={{ fontSize: 12, color: colors.inkMuted }}>{L("موضوع")}</span>
                <strong style={{ fontSize: 12.5, textAlign: "left", minWidth: 0 }}>{topic ? L(topic.title) : "—"}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "10px 13px", borderRadius: 13, background: colors.sand50, border: `1px solid ${colors.sand150}` }}>
                <span style={{ fontSize: 12, color: colors.inkMuted }}>{L("زمان")}</span>
                <strong style={{ fontSize: 12.5, textAlign: "left", minWidth: 0 }}>{whenLabelValue}</strong>
              </div>
            </div>

            <div>
              <strong style={{ fontSize: 13.5, color: colors.ink, display: "block", marginBottom: 8 }}>{L("یادداشت برای اساتید (اختیاری)")}</strong>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value.slice(0, 300))}
                rows={2}
                placeholder={L("مثلاً: مبتدی هستم، برای شروع کمکم کنید…")}
                style={{ ...inputStyle, resize: "none", lineHeight: 1.9 }}
                aria-label={L("یادداشت فراخوان")}
              />
            </div>

            {actionError ? (
              <p role="alert" style={{ ...typography.bodySmall, padding: spacing.md, borderRadius: radii.md, background: colors.dangerBackground, color: colors.danger, margin: 0 }}>
                {L(actionError)}
              </p>
            ) : null}

            <button type="button" className="vodda-tappable" disabled={creating || !topic} onClick={() => void start()} style={{ ...fancyGold, opacity: creating || !topic ? 0.6 : 1, cursor: creating ? "wait" : !topic ? "not-allowed" : "pointer" }}>
              <Icon name="bell" size={16} />
              {creating ? L("در حال ارسال…") : L("ثبت فراخوان برای اساتید")}
            </button>
            <button type="button" className="vodda-tappable" onClick={() => navigateApp(topic ? `/search?topic=${topic.id}` : "/search", config)} style={{ ...fancyGhost, minHeight: 46 }}>
              <Icon name="search" size={15} />
              {L("یا مشاهدهٔ اساتید همین موضوع")}
            </button>
          </div>
        ) : undefined,
    },
  ];

  return (
    <div className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
      <div
        className="vodda-enter"
        style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: 22,
          padding: 22,
          color: colors.onOlive,
          background: gradients.hero,
          boxShadow: shadows.olive,
        }}
      >
        {/* تذهیب گوشه — هویت قرآنی روی هیروی فراخوان (فاز ۲) */}
        <CornerOrnament tone="light" size={124} style={{ insetInlineEnd: -32, top: -36, opacity: 0.9 }} />
        <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "grid", placeItems: "center", width: 46, height: 46, borderRadius: 15, background: "rgba(255,255,255,.15)" }}>
            <Icon name="bell" size={24} />
          </div>
          <div>
            <h1 className="vodda-display" style={{ margin: 0, fontSize: 23, lineHeight: 1.65 }}>{L("فراخوان اساتید")}</h1>
            <span style={{ fontSize: 12.5, opacity: 0.85 }}>{L("به‌سرعت و بدون تماس تلفنی؛ اساتید اعلام آمادگی می‌کنند و شما انتخاب می‌کنید")}</span>
          </div>
        </div>
        <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 16 }}>
          {[
            { icon: "search" as const, text: L("موضوع را انتخاب کنید") },
            { icon: "bell" as const, text: L("فراخوان را ثبت کنید") },
            { icon: "checkCircle" as const, text: L("از پاسخ‌ها انتخاب کنید") },
          ].map((step) => (
            <div key={step.text} style={{ background: "rgba(255,255,255,.1)", borderRadius: 13, padding: "10px 8px", textAlign: "center" }}>
              <Icon name={step.icon} size={18} style={{ opacity: 0.9 }} />
              <span style={{ display: "block", fontSize: 12, marginTop: 5, lineHeight: 1.6, opacity: 0.92 }}>{step.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ─── ویزارد مرحله‌ای فراخوان — هر مرحله چرخهٔ مستقل خودش، نه زیرشاخهٔ مراحل قبل ─── */}
      <Card className="vodda-enter vodda-enter-delay-1" style={{ padding: 18, borderRadius: 20, display: "grid", gap: spacing.md }}>
        {/* سرستون چرخه — عنوان + شمار مرحله (نوار پیشرفت افقی و چیپ‌های مراحل حذف شدند؛ ریل عمودی جای آن‌ها) */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 15.5, fontWeight: 900, color: colors.ink, minWidth: 0 }}>
            {L("چرخهٔ فراخوان اساتید")}
          </strong>
          <span style={chipStyle}>
            <Icon name="list" size={13} />
            {L("مرحلهٔ {n} از {m}")
              .replace("{n}", localizedDigits(composerStep + 1, lang))
              .replace("{m}", localizedDigits(composerSteps.length, lang))}
          </span>
        </div>

        <div style={{ height: 1, background: colors.sand150 }} />

        {/* ریل عمودی چراغ سبز — چراغ‌ها و خط ریل در انتهای درون‌خطی (چپِ دید RTL)؛
            مراحل کامل به ردیف فشردهٔ خلاصه‌دار جمع می‌شوند و فقط بدنهٔ مرحلهٔ فعلی باز است */}
        <VerticalStepRail
          steps={wizardSteps}
          onStepClick={(index) => setComposerStep(index)}
          editLabel={L("ویرایش")}
          ariaLabel={L("مراحل ثبت فراخوان")}
        />

      </Card>
      {rulesDialog}
    </div>
  );
}

/* دکمهٔ فانتزی زمان — گرادیانی/پیل به‌جای چیپ کادری */
const fancyWhen = (active: boolean, gold = false): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "11px 18px",
  borderRadius: 999,
  fontSize: 13,
  fontWeight: 800,
  cursor: "pointer",
  fontFamily: "inherit",
  color: active ? (gold ? "#fffaf0" : colors.onOlive) : colors.inkSecondary,
  background: active ? (gold ? "linear-gradient(145deg,#d8b869,#b8923c)" : gradients.hero) : colors.surface,
  border: `1.5px solid ${active ? "transparent" : colors.sand200}`,
  boxShadow: active ? (gold ? "0 10px 26px rgba(184,146,60,.38)" : shadows.olive) : "none",
  transition: "transform .18s ease, box-shadow .18s ease",
});

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "11px 13px",
  borderRadius: 14,
  border: `1px solid ${colors.sand200}`,
  background: colors.surface,
  color: colors.ink,
  fontSize: 13.5,
  fontFamily: "inherit",
  outline: "none",
  boxSizing: "border-box",
};

const liveDotStyle: React.CSSProperties = {
  width: 8,
  height: 8,
  borderRadius: "50%",
  background: colors.olive600,
  animation: "vodda-live-dot 1.6s ease-out infinite",
};

/* پیوند متنی کوچک «قوانین لغو» — بدون کادر، هم‌تراز دکمه‌های اصلی هر کارت */
const linkQuiet: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  background: "transparent",
  border: "none",
  padding: "6px 10px",
  borderRadius: 999,
  color: colors.olive700,
  fontSize: 12,
  fontWeight: 800,
  cursor: "pointer",
  fontFamily: typography.fontFamily,
};

/* شمارهٔ هر بند قوانین در پنجرهٔ دیالوگ — دایرهٔ زیتونی کوچک */
const ruleBadge: React.CSSProperties = {
  flex: "0 0 24px",
  width: 24,
  height: 24,
  display: "grid",
  placeItems: "center",
  borderRadius: "50%",
  background: colors.olive50,
  border: `1px solid ${colors.olive100}`,
  color: colors.olive700,
  fontSize: 11.5,
  fontWeight: 900,
  fontFamily: typography.fontFamily,
};

/* متن هر بند قوانین */
const ruleText: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  fontSize: 12.5,
  lineHeight: 1.95,
  color: colors.inkSecondary,
  fontWeight: 600,
  fontFamily: typography.fontFamily,
};
