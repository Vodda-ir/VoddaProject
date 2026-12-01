"use client";

/*
 * بنر تبلیغاتی «ربات بله وُدّا» — دعوت کاربران و اساتید به ربات رسمی وُدّا در بله.
 * آناتومی هم‌اندازهٔ بنرهای تبلیغاتی خانه (گوشهٔ ۲۲ / قاب هنر ۱۳ / هالهٔ برند / دکمهٔ قرصی)،
 * اما با هویت رسمی بله (لوگوی رسمی اپ + قرمز/آبی برند) و دو حالت هوشمند:
 *   • متصل نیست → دعوت کامل با «اتصال با یک لمس» (deep link یک‌بارمصرف از سرور)
 *   • متصل است → حالت آرام «متصل» با دکمهٔ «ورود به ربات» — دعوت تکراری و مزاحم نمی‌شود
 * مسیر همیشه از سرور می‌آید (/bot/deep-link → ble.ir/<bot>?start=LNK-…؛ اگر رمز پیش از
 * باز شدن تمام شود، ربات پیام مهربان «لینک منقضی» با راهنمای اتصال می‌دهد) و در خطا
 * به آدرس ثابت ربات برمی‌گردیم.
 */

import { useCallback, useEffect, useState } from "react";

import { Icon, colors, typography } from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { usePlatform } from "../../platform/context";
import { resolveAssetUrl } from "../../platform/asset";
import { getBaleDeepLink, getBaleLinkStatus, openBaleLink } from "./api";

/** نقطهٔ ورود همیشگی — فقط fallback؛ مسیر اصلی همیشه از سرور می‌آید. */
export const BLE_BOT_URL = "https://ble.ir/voddabot";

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
              "حساب شما متصل است؛ صندوق درخواست‌ها، یادآور جلسات و گزارش‌های شما به‌صورت کارت در بله می‌رسد.",
            ),
            aria: L("ربات وُدّا در بله — ورود به چت ربات"),
          }
        : {
            desc: L(
              "صندوق درخواست‌ها، گزارش صبحگاهی، گزارش هفتگی درآمد و یادآور جلسات — همه به‌صورت کارت در چت بله شما. با یک لمس متصل شوید.",
            ),
            aria: L("ربات وُدّا در بله — اتصال حساب با یک لمس"),
          }
      : linked
        ? {
            desc: L(
              "حساب شما متصل است؛ گزارش جلسات، یادآور پیش از کلاس و کد ورود به‌صورت کارت به بله شما ارسال می‌شود.",
            ),
            aria: L("ربات وُدّا در بله — ورود به چت ربات"),
          }
        : {
            desc: L(
              "گزارش جلسات، یادآور پیش از کلاس، کد ورود سریع و پیگیری درخواست‌ها — همه به‌صورت کارت در چت بله شما. همین حالا با یک لمس وصل شوید.",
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
        border: "1px solid rgba(224,45,32,.24)",
        background: "linear-gradient(150deg, #fff6f2 0%, #fdeceb 45%, #eef3fe 100%)",
        boxShadow: "0 18px 40px rgba(190,40,30,.13), 0 0 22px rgba(0,87,255,.10)",
        fontFamily: typography.fontFamily,
        isolation: "isolate",
        minWidth: 0,
      }}
    >
      {/* هاله‌های برند بله — قرمز لوگوی «balé» در آغاز، آبی «btn» در پایان */}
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
          background: "radial-gradient(circle, rgba(255,45,32,.16), transparent 70%)",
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
          background: "radial-gradient(circle, rgba(0,87,255,.13), transparent 70%)",
        }}
      />

      {/* قاب لوگو — لوگوی رسمی اپ بله (balé by btn) با گوشهٔ گرد خودِ لوگو */}
      <span
        aria-hidden="true"
        style={{
          position: "relative",
          zIndex: 1,
          flex: `0 0 ${wide ? "30%" : "42%"}`,
          borderRadius: ART_RADIUS,
          overflow: "hidden",
          border: "1px solid rgba(224,45,32,.20)",
          boxShadow: "0 8px 18px rgba(190,40,30,.16)",
          background: "#ffffff",
          minHeight: 116,
          display: "grid",
          placeItems: "center",
          padding: wide ? 14 : 10,
        }}
      >
        <img
          src={resolveAssetUrl("/banners/bale-logo.png")}
          alt={L("لوگوی رسمی پیام‌رسان بله")}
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
              color: "#c52416",
              background: "rgba(224,45,32,.10)",
              border: "1px solid rgba(224,45,32,.30)",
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
                color: "#3f7a33",
                background: "rgba(76,140,64,.14)",
                border: "1px solid rgba(76,140,64,.30)",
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
            color: "rgba(74,52,46,.85)",
            display: "-webkit-box",
            WebkitLineClamp: wide ? 3 : 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {copy.desc}
        </span>

        {/* دکمهٔ قرصی — قرمز برند بله؛ پس از اتصال سبزِ تأیید */}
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
            color: linked ? "#ffffff" : "#ffffff",
            background: busy
              ? "linear-gradient(135deg, #ff5f52 0%, #e6271c 100%)"
              : linked
                ? "linear-gradient(135deg, #4c8c40 0%, #3f7a33 100%)"
                : "linear-gradient(135deg, #ff3b2f 0%, #e6271c 55%, #cf1d13 100%)",
            boxShadow: linked
              ? "0 6px 16px rgba(76,140,64,.38), inset 0 1px 0 rgba(255,255,255,.30)"
              : "0 6px 16px rgba(224,45,32,.38), inset 0 1px 0 rgba(255,255,255,.30)",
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
