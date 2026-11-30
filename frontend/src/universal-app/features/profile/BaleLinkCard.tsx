"use client";

// کارت «اتصال به بله» — اتصال حساب وُدّا به ربات بله با یک لمس
// (فاز گزارش‌محور: همهٔ گزارش‌ها، یادآور جلسات و کد ورود از بله می‌آید)

import { useCallback, useEffect, useState } from "react";
import { Icon, colors, typography } from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { usePlatform } from "../../platform/context";
import {
  getBaleDeepLink,
  getBaleLinkStatus,
  openBaleLink,
} from "../bale/api";

export function BaleLinkCard({ delay = 2 }: { delay?: number }) {
  const platform = usePlatform();
  const { L } = useAppearance();
  const [linked, setLinked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const connect = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const url = await getBaleDeepLink(platform);
      if (!url) throw new Error("empty deep link");
      openBaleLink(url);
      // پس از بازگشت از بله، وضعیت دوباره خوانده می‌شود
      setTimeout(() => {
        getBaleLinkStatus(platform)
          .then((status) => setLinked(status.linked))
          .catch(() => {});
      }, 4000);
    } catch {
      setError(L("ساخت لینک اتصال ممکن نشد؛ دوباره تلاش کنید."));
    } finally {
      setBusy(false);
    }
  }, [busy, platform, L]);

  const badge = linked
    ? { text: L("متصل"), bg: "rgba(76,140,64,.14)", fg: "#3f7a33" }
    : { text: L("متصل نیست"), bg: "rgba(191,149,64,.14)", fg: colors.goldDark };

  return (
    <div
      className={delay <= 2 ? "vodda-enter vodda-enter-delay-2" : "vodda-enter"}
      style={{
        borderRadius: 24,
        overflow: "hidden",
        border: `1px solid ${colors.sand200}`,
        background: colors.surface,
      }}
    >
      <div
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "14px 16px",
          borderBottom: !linked ? `1px solid ${colors.sand100}` : "none",
        }}
      >
        <span
          aria-hidden
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 38,
            height: 38,
            borderRadius: 12,
            background: colors.olive50,
            fontSize: 19,
            flexShrink: 0,
          }}
        >
          💬
        </span>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 14.5, fontWeight: 800, color: colors.ink }}>
            {L("اتصال به ربات بله وُدّا")}
          </span>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 600,
              color: colors.inkMuted,
              lineHeight: 1.9,
            }}
          >
            {linked
              ? L("گزارش‌ها، یادآور جلسات و کد ورود به همین چت بله شما ارسال می‌شود.")
              : L("با یک لمس متصل شوید؛ جلسات، پرداخت‌ها و یادآورها به‌صورت کارت در بله می‌آید.")}
          </span>
        </div>
        <span
          style={{
            padding: "4px 10px",
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 800,
            background: badge.bg,
            color: badge.fg,
            flexShrink: 0,
          }}
        >
          {badge.text}
        </span>
      </div>
      {!linked ? (
        <div style={{ padding: "12px 16px" }}>
          <button
            type="button"
            onClick={connect}
            disabled={busy}
            className="vodda-tappable"
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              padding: "11px 16px",
              borderRadius: 14,
              border: 0,
              cursor: busy ? "wait" : "pointer",
              fontFamily: typography.fontFamily,
              fontSize: 13.5,
              fontWeight: 800,
              color: colors.onOlive,
              background: busy ? colors.olive500 : colors.olive600,
            }}
          >
            <Icon name="arrowUpRight" size={16} />
            {busy ? L("در حال آماده‌سازی…") : L("اتصال با یک لمس در بله")}
          </button>
          {error ? (
            <div style={{ marginTop: 8, fontSize: 11.5, fontWeight: 700, color: colors.goldDark }}>
              {error}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
