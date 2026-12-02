"use client";

// تلاوت انتظار فراخوان — صدای انتظارِ بخش فراخوان.
//
// وقتی کاربر فراخوان ثبت می‌کند و در حالت «جست‌وجوی استاد» منتظر می‌ماند تا
// اساتید اعلام آمادگی کنند، در این فاصله آیه‌هایی از قرآن کریم به‌صورت حلقه
// پخش می‌شود. کاربر هر لحظه می‌تواند با یک لمس آن را قطع کند و دوباره پخش؛
// انتخاب او در localStorage ثبت می‌شود تا در فراخوان‌های بعدی هم رعایت شود
// (پیش‌فرض: پخش).
//
// نکته‌های فنی:
//  * پخش در لحظهٔ سوارشدن کوشش می‌شود — کاربر با لمس «ثبت فراخوان» همین‌جا
//    رسیده، پس مجوز gesture معمولاً هنوز معتبر است؛ اگر مرورگر (سافاری)
//    جلوی autoplay را گرفت، کارت در حالت «قطع» می‌ماند و با لمس دکمه شروع
//    می‌شود تا هیچ‌وقت تجربهٔ مرده نداشته باشیم.
//  * پایان انتظار (پذیرش استاد یا لغو فراخوان) یعنی حذف سوارشدن این کارت،
//    پس پخش هم خودبه‌خود تمام می‌شود — صدا هیچ‌وقت بی‌صاحب نمی‌ماند.
//  * بازگشت از پس‌زمینهٔ موبایل: اگر انتخاب کاربر «پخش» بوده و مرورگر پخش را
//    در پس‌زمینه متوقف کرده، از نو شروع می‌شود؛ قطعِ دستی کاربر همیشه محترم
//    است و دوباره‌گویی نمی‌شود.

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../ui/Icon";
import { useAppearance } from "../../ui/appearance";
import { colors, gradients, shadows, typography } from "../../ui";

/** فایل تلاوت انتظار — آیه‌هایی از قرآن کریم (حلقه‌ای). */
const RECITE_SRC = "/audio/quran-waiting.mp3";
/** انتخاب کاربر: "on" پخش در فراخوان‌های بعدی هم ادامه دارد، "off" قطع می‌ماند. */
const LS_RECITE = "vodda:dispatch-waiting:recite";

function storedPreference(): boolean {
  try {
    return window.localStorage.getItem(LS_RECITE) !== "off";
  } catch {
    return true;
  }
}

function persistPreference(on: boolean): void {
  try {
    window.localStorage.setItem(LS_RECITE, on ? "on" : "off");
  } catch {
    // حافظهٔ محلی در دسترس نیست — انتخاب فقط برای همین انتظار است
  }
}

export function WaitingRecitation() {
  const { L } = useAppearance();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  /** قطعِ دستی کاربر — پس از آن بازگشت از پس‌زمینه نباید خودکار پخش کند. */
  const userStoppedRef = useRef(false);
  const prefRef = useRef(true);

  const tryPlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio
      .play()
      .then(() => setPlaying(true), () => setPlaying(false));
  }, []);

  // نخستین سوارشدن — رعایت انتخاب ثبت‌شدهٔ کاربر و کوشش پخش فوری
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const pref = storedPreference();
    prefRef.current = pref;
    userStoppedRef.current = !pref;
    if (!pref) return;
    tryPlay();
  }, [tryPlay]);

  // پایان انتظار → کارت حذف می‌شود → پخش هم تمام می‌شود (پاک‌سازی صدا)
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      try {
        audio?.pause();
      } catch {
        // بی‌اهمیت
      }
    };
  }, []);

  // بازگشت از پس‌زمینهٔ موبایل — ادامهٔ پخش در صورت رضایت کاربر
  useEffect(() => {
    const onVisible = () => {
      const audio = audioRef.current;
      if (!audio) return;
      if (document.visibilityState !== "visible") return;
      if (!prefRef.current || userStoppedRef.current) return;
      if (audio.paused) tryPlay();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [tryPlay]);

  /** یک لمس: قطع/پخش — همراه با ثبت انتخاب برای فراخوان‌های بعدی. */
  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      userStoppedRef.current = false;
      prefRef.current = true;
      persistPreference(true);
      tryPlay();
    } else {
      userStoppedRef.current = true;
      prefRef.current = false;
      persistPreference(false);
      audio.pause();
      setPlaying(false);
    }
  }, [tryPlay]);

  return (
    <section
      aria-label={L("تلاوت قرآن در انتظار پاسخ اساتید")}
      className="vodda-enter"
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: 18,
        padding: "13px 14px",
        display: "flex",
        alignItems: "center",
        gap: 12,
        background: "linear-gradient(145deg, #f2f5ea 0%, #fdf6e3 100%)",
        border: `1px solid ${colors.olive200}`,
        boxShadow: shadows.sm,
      }}
    >
      {/* هالهٔ آرام دایرهٔ تلاوت — فقط هنگام پخش زنده است */}
      <span
        aria-hidden="true"
        className={playing ? "vodda-recite-orb" : undefined}
        style={{
          flex: "0 0 46px",
          width: 46,
          height: 46,
          display: "grid",
          placeItems: "center",
          borderRadius: 16,
          color: colors.onOlive,
          background: gradients.goldRich,
          boxShadow: "0 6px 16px rgba(139,104,31,.30)",
        }}
      >
        <Icon name="quran" size={23} stroke={2} />
      </span>

      <div style={{ minWidth: 0, flex: 1, display: "grid", gap: 3 }}>
        <strong style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 800, color: colors.ink }}>
          <span>{L("تلاوت قرآن در انتظار پاسخ اساتید")}</span>
          {playing ? (
            <span aria-hidden="true" className="vodda-recite-eq" style={{ color: colors.gold }}>
              <i /><i /><i /><i />
            </span>
          ) : null}
        </strong>
        <span style={{ fontSize: 12, color: colors.inkSecondary, lineHeight: 1.8 }}>
          {playing
            ? L("تا اعلام آمادگی نخستین استاد، آیه‌هایی از قرآن کریم پخش می‌شود")
            : L("صدا قطع است؛ هر وقت بخواهید تلاوت را دوباره پخش کنید")}
        </span>
      </div>

      <button
        type="button"
        className="vodda-tappable"
        onClick={toggle}
        aria-pressed={playing}
        aria-label={playing ? L("قطع صدای تلاوت") : L("پخش تلاوت قرآن")}
        style={{
          flex: "0 0 auto",
          minHeight: 44,
          paddingInline: 14,
          borderRadius: 999,
          border: playing ? "none" : `1.5px solid ${colors.olive200}`,
          cursor: "pointer",
          fontFamily: typography.fontFamily,
          fontWeight: 800,
          fontSize: 12.5,
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          color: playing ? colors.onOlive : colors.olive700,
          background: playing ? colors.olive600 : colors.surface,
          boxShadow: playing ? shadows.olive : "none",
        }}
      >
        {playing ? (
          <>
            <Icon name="x" size={14} stroke={2.4} />
            {L("قطع صدا")}
          </>
        ) : (
          <>
            <Icon name="play" size={14} />
            {L("پخش تلاوت")}
          </>
        )}
      </button>

      {/* خود صدا — بی‌کنترل، حلقه‌ای؛ مدیریت کامل با دکمهٔ بالا */}
      <audio ref={audioRef} src={RECITE_SRC} loop preload="none" style={{ display: "none" }} />
    </section>
  );
}
