"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  SectionHeader,
  WalletHero,
  colors,
  spacing,
  typography,
} from "../../ui";
import { messageOf } from "../../ui/errorMessage";
import { useAppearance } from "../../ui/appearance";
import { localizedDigits } from "../../ui/persian";
import { getTeacherSettlement, getWalletSnapshot } from "../wallet/api";
import type { TeacherSettlementData } from "../wallet/api";
import type { WalletTransaction } from "../wallet/types";
import { formatWalletAmount, WalletTransactionCard } from "../wallet/WalletTransactionCard";

function amountLabel(value: number, lang: "fa" | "en"): string {
  return lang === "en"
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.max(0, value))
    : formatWalletAmount(value, lang);
}

export function TeacherWalletScreen({ config }: { config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang } = useAppearance();
  const [balance, setBalance] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  // فاز ۱ — گزارش تسویه و شفافیت؛ اختیاری است و با خطا پنهان می‌شود
  const [settlement, setSettlement] = useState<TeacherSettlementData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // باگ refresh-loop: اجرای دوم StrictMode یا فراخوانی دیرهنگام نباید state را با دادهٔ کهنه بازنویسی کند.
  const loadGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setLoading(true);
    setError(null);
    try {
      const snapshot = await getWalletSnapshot(runtime);
      if (isStale()) return;
      setBalance(snapshot.user.wallet);
      setTransactions(snapshot.transactions);
    } catch (loadError) {
      if (isStale()) return;
      setBalance(null);
      setTransactions([]);
      setError(messageOf(loadError));
    } finally {
      if (!isStale()) setLoading(false);
    }
    // گزارش تسویه جدا گرفته می‌شود — خطایش فقط کارت را پنهان می‌کند، نه صفحه را
    getTeacherSettlement(runtime)
      .then((value) => {
        if (!isStale()) setSettlement(value);
      })
      .catch(() => {
        if (!isStale()) setSettlement(null);
      });
  }, [runtime]);

  useEffect(() => {
    void load();
  }, [load]);

  const income = useMemo(
    () => transactions.filter((item) => item.amount > 0).reduce((sum, item) => sum + item.amount, 0),
    [transactions],
  );

  // کارمزد واقعی از گزارش تسویه — پیش از رسیدن گزارش، مقدار رایج نمایش داده می‌شود
  const commissionLabel = settlement
    ? lang === "en"
      ? `${settlement.commissionPercent}%`
      : `${localizedDigits(settlement.commissionPercent, lang)}٪`
    : L("۱۵٪");

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.xl }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0 }}>{L("کیف پول استاد")}</h1>
      <WalletHero label={L("موجودی قابل برداشت")} amount={balance === null ? "—" : amountLabel(balance, lang)}>
        <Button
          fullWidth
          onClick={() => navigateApp("/t/withdraw", config)}
          style={{
            minHeight: 48,
            color: colors.olive700,
            background: colors.surface,
            borderColor: colors.surface,
            boxShadow: "none",
          }}
        >
          <Icon name="download" size={18} />
          {L("درخواست برداشت وجه")}
        </Button>
      </WalletHero>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
        {[
          [L("درآمد کل"), amountLabel(income, lang), colors.olive700],
          [L("تراکنش‌ها"), localizedDigits(transactions.length, lang), colors.ink],
          [L("کارمزد وُدّا"), commissionLabel, colors.ink],
        ].map(([label, value, valueColor]) => (
          <div
            key={label}
            style={{
              minWidth: 0,
              padding: "14px 6px",
              textAlign: "center",
              borderRadius: 18,
              background: colors.surface,
              boxShadow: "0 0 4px rgba(46,54,34,.04)",
            }}
          >
            <strong style={{ display: "block", fontSize: 18, fontWeight: 800, color: valueColor }}>{value}</strong>
            <span style={{ ...typography.caption, display: "block", marginTop: 4, color: colors.inkMuted }}>{label}</span>
          </div>
        ))}
      </div>

      {/* فاز ۱ — گزارش تسویه و شفافیت؛ اختیاری: با خطای دریافت پنهان می‌شود */}
      {!loading && settlement ? (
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
                background: colors.olive50,
                border: `1px solid ${colors.olive100}`,
                color: colors.olive700,
              }}
            >
              <Icon name="doc" size={21} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ display: "block", fontSize: 13.5, fontWeight: 800, color: colors.ink }}>
                {L("گزارش تسویه و شفافیت")}
              </strong>
              <span style={{ display: "block", fontSize: 11.5, color: colors.inkMuted, marginTop: 1 }}>
                {L("کارمزد وُدّا {n}٪").replace(
                  "{n}",
                  lang === "en" ? String(settlement.commissionPercent) : localizedDigits(settlement.commissionPercent, lang),
                )}
              </span>
            </div>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: colors.inkMuted }}>{L("این ماه")}</span>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
              {([
                ["درآمد ناخالص", settlement.thisMonth.gross],
                ["کارمزد", settlement.thisMonth.commission],
                ["درآمد خالص", settlement.thisMonth.net],
              ] as const).map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    minWidth: 0,
                    padding: "10px 8px",
                    textAlign: "center",
                    borderRadius: 14,
                    background: colors.sand50,
                    border: `1px solid ${colors.sand150}`,
                  }}
                >
                  <strong style={{ display: "block", fontSize: 13, fontWeight: 800, color: colors.ink }}>
                    {amountLabel(value, lang)}
                  </strong>
                  <span style={{ ...typography.caption, display: "block", marginTop: 2, color: colors.inkMuted }}>{L(label)}</span>
                </div>
              ))}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "10px 12px",
              borderRadius: 14,
              background: colors.sand50,
              border: `1px solid ${colors.sand150}`,
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: colors.inkSecondary }}>{L("برداشت در انتظار")}</span>
            <strong style={{ fontSize: 12.5, fontWeight: 800, color: colors.clay }}>
              {amountLabel(settlement.withdrawals.pendingAmount, lang)}{" "}
              {L("({n} مورد)").replace("{n}", localizedDigits(settlement.withdrawals.pendingCount, lang))}
            </strong>
          </div>
          <span style={{ ...typography.caption, color: colors.inkMuted, lineHeight: 1.9 }}>
            {L("بررسی درخواست برداشت تا {n} ساعت؛ واریز تا {m} روز کاری")
              .replace("{n}", localizedDigits(settlement.withdrawalReviewHours, lang))
              .replace("{m}", localizedDigits(settlement.settlementMaxDays, lang))}
          </span>
        </Card>
      ) : null}

      <SectionHeader title={L("تراکنش‌ها")} />

      {loading ? <LoadingState label={L("در حال دریافت کیف پول استاد…")} /> : null}
      {!loading && error ? (
        <ErrorState
          title={L("دریافت کیف پول ناموفق بود")}
          description={L(error)}
          action={<Button onClick={() => void load()}>{L("تلاش دوباره")}</Button>}
        />
      ) : null}
      {!loading && !error && transactions.length === 0 ? (
        <EmptyState
          icon={<Icon name="wallet" size={30} />}
          title={L("تراکنشی ثبت نشده")}
          description={L("تراکنش‌های درآمد و برداشت شما در این بخش نمایش داده می‌شوند.")}
        />
      ) : null}
      {!loading && !error && transactions.length > 0 ? (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: spacing.sm }}>
          {transactions.map((transaction) => (
            <WalletTransactionCard key={transaction.id} transaction={transaction} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
