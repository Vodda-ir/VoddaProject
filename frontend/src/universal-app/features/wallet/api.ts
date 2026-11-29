import { asRecord, type ApiEnvelope } from "../../platform/api";
import type { AuthUser, PlatformRuntime } from "../../platform/types";
import { APP_LANDING_WALLET } from "../payments/landing";
import { parseWalletTransaction, type WalletTransaction } from "./types";

export async function getWalletSnapshot(runtime: PlatformRuntime): Promise<{ user: AuthUser; transactions: WalletTransaction[] }> {
  const [meResponse, transactionsResponse] = await Promise.all([
    runtime.request<ApiEnvelope<AuthUser>>("/me"),
    runtime.request<ApiEnvelope<unknown[]>>("/wallet/transactions"),
  ]);

  if (!meResponse.data) throw new Error("اطلاعات کیف پول دریافت نشد.");

  const transactions = (transactionsResponse.data ?? [])
    .map(parseWalletTransaction)
    .filter((item): item is WalletTransaction => item !== null);

  return { user: meResponse.data, transactions };
}

export type WalletTopup = { token: string; res_num: string; amount: number };

/** Opens a Saman Sep order for the wallet charge; the client posts the token form to OnlinePG. */
export async function createWalletTopup(runtime: PlatformRuntime, amount: number): Promise<WalletTopup> {
  const response = await runtime.request<ApiEnvelope<{ token?: string; res_num?: string; amount?: number }>>(
    "/wallet/topup",
    {
      method: "POST",
      body: JSON.stringify({
        amount,
        // بعد از راند‌تریپ درگاه، کاربر به کیف پول اپ یونیورسال برمی‌گردد
        // (نه پنل قدیمی) — قرارداد در backend: sanitizeReturnPath.
        return_to: APP_LANDING_WALLET,
      }),
    },
  );
  if (!response.data?.token) throw new Error("توکن درگاه پرداخت دریافت نشد.");
  return {
    token: response.data.token,
    res_num: response.data.res_num ?? "",
    amount: response.data.amount ?? 0,
  };
}

/* ═══ فاز ۱ — گزارش تسویه و شفافیت استاد (GET /teacher/settlement) ═══ */

export type TeacherSettlementBucket = {
  gross: number;
  commission: number;
  net: number;
  adjust: number;
};

export type TeacherSettlementData = {
  /** درصد کارمزد وُدّا (مثلاً ۱۵). */
  commissionPercent: number;
  thisMonth: TeacherSettlementBucket;
  allTime: TeacherSettlementBucket;
  withdrawals: {
    pendingAmount: number;
    pendingCount: number;
    paidLast30Days: number;
    paidCount30Days: number;
  };
  /** ساعت‌های بررسی درخواست برداشت. */
  withdrawalReviewHours: number;
  /** سقف روزهای کاری واریز پس از تأیید برداشت. */
  settlementMaxDays: number;
  walletBalance: number;
  generatedAt: string;
};

function settlementNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseSettlementBucket(value: unknown): TeacherSettlementBucket {
  const row = asRecord(value) ?? {};
  return {
    gross: settlementNumber(row.gross),
    commission: settlementNumber(row.commission),
    net: settlementNumber(row.net),
    adjust: settlementNumber(row.adjust),
  };
}

export async function getTeacherSettlement(runtime: PlatformRuntime): Promise<TeacherSettlementData> {
  const response = await runtime.request<ApiEnvelope>("/teacher/settlement");
  const row = asRecord(response.data);
  if (!row) throw new Error("گزارش تسویه دریافت نشد.");
  const withdrawals = asRecord(row.withdrawals) ?? {};
  return {
    commissionPercent: settlementNumber(row.commission_percent),
    thisMonth: parseSettlementBucket(row.this_month),
    allTime: parseSettlementBucket(row.all_time),
    withdrawals: {
      pendingAmount: settlementNumber(withdrawals.pending_amount),
      pendingCount: settlementNumber(withdrawals.pending_count),
      paidLast30Days: settlementNumber(withdrawals.paid_last_30_days),
      paidCount30Days: settlementNumber(withdrawals.paid_count_30_days),
    },
    withdrawalReviewHours: settlementNumber(row.withdrawal_review_hours),
    settlementMaxDays: settlementNumber(row.settlement_max_days),
    walletBalance: settlementNumber(row.wallet_balance),
    generatedAt: typeof row.generated_at === "string" ? row.generated_at : "",
  };
}
