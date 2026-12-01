"use client";

/*
 * بنر تبلیغاتی «ربات وُدّا در بله» — دعوت کاربران و اساتید به ربات رسمی وُدّا در بله.
 *
 * هویت بصری، عیناً از آیکون رسمی پیام‌رسان بله گرفته شده است:
 *   • لوگو: آیکون رسمی بله (حباب پیام با تیک سفید) — همان چیزی که کاربر در فهرست
 *     اپ‌های گوشیِ خودش می‌بیند و بلافاصله می‌شناسد.
 *   • تم رنگ: گرادیان رسمی لوگو — نعنایی (#6BC1A6) → فیروزه‌ای (#4A8A95) →
 *     بنفشِ عمیق (#362569). هیچ رنگ قرمز یا آبیِ بی‌ربطی در کار نیست.
 *   • متن‌ها: تماماً فارسی، بدون حتی یک واژهٔ بیگانه.
 *
 * دو حالت هوشمند:
 *   • متصل نیست → دعوت کامل با «اتصال با یک لمس» (پیوند عمیق یک‌بارمصرف از سرور)
 *   • متصل است → حالت آرام «متصل» با دکمهٔ «ورود به ربات» — دعوت تکراری مزاحم نمی‌شود
 *
 * مسیر همیشه از سرور می‌آید (پایانهٔ ربات → پیوند عمیق یک‌بارمصرف؛ اگر رمز پیش از
 * باز شدن تمام شود، ربات پیام مهربان «لینک منقضی» با راهنمای اتصال می‌دهد) و در
 * خطا به آدرس ثابت ربات برمی‌گردیم.
 */

import { useCallback, useEffect, useState } from "react";

import { Icon, colors, typography } from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { usePlatform } from "../../platform/context";
import { resolveAssetUrl } from "../../platform/asset";
import { getBaleDeepLink, getBaleLinkStatus, openBaleLink } from "./api";

/** نقطهٔ ورود همیشگی — فقط پشتیبان؛ مسیر اصلی همیشه از سرور می‌آید. */
export const BLE_BOT_URL = "https://ble.ir/voddabot";

/* ─── پالت رسمی آیکون بله (برداشت مستقیم از لوگوی رسمی) ─── */
const BALE_MINT = "#6BC1A6";
const BALE_TEAL = "#4A8A95";
const BALE_PURPLE = "#362569";
const BALE_PURPLE_DEEP = "#2E125C";

/* ─── توکن‌های هم‌اندازگی با بنرهای تبلیغاتی خانه ─── */
const CARD_RADIUS = 22;
const ART_RADIUS = 13;
const GAP = 12;

type BaleBannerCopy = {
  desc: string;
  aria: string;
};

export function BaleBotBanner({
  role,
  wide,
}: {
  role: "learner" | "teacher";
  wide?: boolean;
}) {
  const { L } = useAppearance();
  const platform = usePlatform();
  const [linked, setLinked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getBaleLinkStatus(platform)
      .then((status) => {
        if (!cancelled) setLinked(status.linked);
      })
      .catch(() => {
        if (!cancelled) setLinked(false);
      });
    return () => {
      cancelled = true;
    };
  }, [platform]);

  const openBot = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const url = await getBaleDeepLink(platform);
      openBaleLink(url || BLE_BOT_URL);
      // پس از بازگشت از بله، وضعیت اتصال دوباره خوانده می‌شود
      setTimeout(() => {
        getBaleLinkStatus(platform)
          .then((status) => setLinked(status.linked))
          .catch(() => {});
      }, 4000);
    } catch {
      openBaleLink(BLE_BOT_URL);
    } finally {
      setBusy(false);
    }
  }, [busy, platform]);

  const copy: BaleBannerCopy =
    role === "teacher"
      ? linked
        ? {
            desc: L(
              "حساب شما به بله متصل است؛ گزارش‌ها، درخواست‌ها و یادآورهای وُدّا به‌صورت کارت به چت شما ارسال می‌شود. برای دیدن پیام‌های تازه، وارد ربات شوید.",
            ),
            aria: L("ربات وُدّا در بله — ورود به گفت‌وگوی ربات"),
          }
        : {
            desc: L(
              "گزارش صبحگاهی، گزارش هفتگی درآمد، صندوق درخواست‌ها و یادآور جلسات — همهٔ خبرهای وُدّا به‌صورت کارت در چت بلهٔ شما می‌رسد. با یک لمس، حساب خود را متصل کنید.",
            ),
            aria: L("ربات وُدّا در بله — اتصال حساب با یک لمس"),
          }
      : linked
        ? {
            desc: L(
              "حساب شما به بله متصل است؛ گزارش جلسات، یادآورها و کدهای ورود وُدّا به‌صورت کارت به چت شما ارسال می‌شود. برای دیدن پیام‌های تازه، وارد ربات شوید.",
            ),
            aria: L("ربات وُدّا در بله — ورود به گفت‌وگوی ربات"),
          }
        : {
            desc: L(
              "گزارش جلسات، یادآور پیش از کلاس، کد ورود سریع و پیگیری درخواست‌ها — همهٔ خبرهای وُدّا به‌صورت کارت در چت بلهٔ شما می‌رسد. با یک لمس وصل شوید.",
            ),
            aria: L("ربات وُدّا در بله — اتصال حساب با یک لمس"),
          };

  return (
    <button
      type="button"
      className="vodda-tappable vodda-enter"
      onClick={() => void openBot()}
      aria-label={copy.aria}
      style={{
        position: "relative",
        width: "100%",
        display: "flex",
        flexDirection: "row",
        gap: GAP,
        padding: 12,
        minHeight: wide ? 148 : 162,
        borderRadius: CARD_RADIUS,
        overflow: "hidden",
        cursor: "pointer",
        textAlign: "start",
        border: `1px solid rgba(54, 37, 105, .16)`,
        background:
          "linear-gradient(150deg, #f3fbf8 0%, #eef5f7 48%, #f3f0fa 100%)",
        boxShadow: `0 18px 40px ${hexToRgba(BALE_PURPLE, .13)}, 0 0 22px ${hexToRgba(BALE_MINT, .18)}`,
        fontFamily: typography.fontFamily,
        isolation: "isolate",
        minWidth: 0,
      }}
    >
      {/* هاله‌های گرادیان رسمی بله — نعنایی در آغاز، بنفشِ عمیق در پایان */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          top: -44,
          insetInlineStart: -38,
          width: 165,
          height: 165,
          borderRadius: "50%",
          zIndex: 0,
          background: `radial-gradient(circle, ${hexToRgba(BALE_MINT, .28)}, transparent 70%)`,
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          bottom: -50,
          insetInlineEnd: -36,
          width: 180,
          height: 180,
          borderRadius: "50%",
          zIndex: 0,
          background: `radial-gradient(circle, ${hexToRgba(BALE_PURPLE_DEEP, .16)}, transparent 70%)`,
        }}
      />

      {/* قاب لوگو — آیکون رسمی بله، با گوشهٔ گرد خودِ لوگو */}
      <span
        aria-hidden="true"
        style={{
          position: "relative",
          zIndex: 1,
          flex: `0 0 ${wide ? "30%" : "42%"}`,
          borderRadius: ART_RADIUS,
          overflow: "hidden",
          border: `1px solid ${hexToRgba(BALE_PURPLE, .12)}`,
          boxShadow: `0 8px 18px ${hexToRgba(BALE_PURPLE_DEEP, .14)}`,
          background: "#ffffff",
          minHeight: 116,
          display: "grid",
          placeItems: "center",
          padding: wide ? 12 : 8,
        }}
      >
        <img
          src={resolveAssetUrl("/banners/bale-logo.png")}
          alt={L("آیکون رسمی پیام‌رسان بله")}
          loading="lazy"
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      </span>

      {/* بدنه */}
      <span
        style={{
          position: "relative",
          zIndex: 2,
          flex: "1 1 auto",
          minWidth: 0,
          display: "grid",
          alignContent: "center",
          gap: 7,
          paddingInlineEnd: 4,
        }}
      >
        {/* ردیف وضعیت: برچسب پیام‌رسان + نشان «متصل» پس از اتصال */}
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              width: "fit-content",
              maxWidth: "100%",
              padding: "4px 11px",
              borderRadius: 999,
              ...typography.caption,
              fontSize: wide ? 12.5 : 11,
              fontWeight: 800,
              color: BALE_PURPLE,
              background: hexToRgba(BALE_PURPLE, .08),
              border: `1px solid ${hexToRgba(BALE_PURPLE, .24)}`,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            <Icon name="message" size={13} />
            {L("پیام‌رسان بله")}
          </span>
          {linked ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "4px 10px",
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                color: "#1F7A5C",
                background: hexToRgba(BALE_MINT, .22),
                border: "1px solid rgba(31, 122, 92, .30)",
                whiteSpace: "nowrap",
              }}
            >
              <Icon name="checkCircle" size={13} />
              {L("متصل")}
            </span>
          ) : null}
        </span>

        <strong
          style={{
            fontSize: wide ? 26 : 22,
            fontWeight: 900,
            lineHeight: 1.25,
            color: colors.ink,
          }}
        >
          {L("ربات وُدّا در بله")}
        </strong>

        <span
          style={{
            ...typography.caption,
            fontSize: wide ? 12.5 : 11,
            lineHeight: 1.75,
            color: "rgba(56, 47, 77, .85)",
            display: "-webkit-box",
            WebkitLineClamp: wide ? 3 : 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {copy.desc}
        </span>

        {/* دکمهٔ قرصی — گرادیان رسمی بله: نعنایی → فیروزه‌ای → بنفشِ عمیق */}
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            width: "fit-content",
            maxWidth: "100%",
            marginTop: 4,
            padding: "9px 18px",
            borderRadius: 999,
            fontSize: wide ? 13.5 : 12.5,
            fontWeight: 900,
            lineHeight: 1,
            whiteSpace: "nowrap",
            color: "#ffffff",
            background: busy
              ? "linear-gradient(120deg, #3E8F7C 0%, #3E7482 55%, #362569 100%)"
              : linked
                ? "linear-gradient(135deg, #2E9A77 0%, #1F7A5C 100%)"
                : `linear-gradient(120deg, #3E9C81 0%, ${BALE_TEAL} 48%, ${BALE_PURPLE} 100%)`,
            boxShadow: linked
              ? "0 6px 16px rgba(31, 122, 92, .38), inset 0 1px 0 rgba(255, 255, 255, .30)"
              : `0 6px 16px ${hexToRgba(BALE_PURPLE, .38)}, inset 0 1px 0 rgba(255, 255, 255, .30)`,
          }}
        >
          {busy
            ? L("در حال آماده‌سازی…")
            : linked
              ? L("ورود به ربات")
              : L("اتصال با یک لمس")}
          <Icon name={linked ? "arrowUpRight" : "arrowL"} size={14} />
        </span>
      </span>
    </button>
  );
}

/** تبدیل رنگ شش‌دهدهی به رنگ شفاف — برای هاله‌ها و سایه‌های هم‌خانوادهٔ لوگو. */
function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
