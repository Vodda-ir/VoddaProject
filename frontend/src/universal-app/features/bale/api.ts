import { asString, asRecord, type ApiEnvelope } from "../../platform/api";
import type { PlatformRuntime } from "../../platform/types";

// ── اتصال اپ وُدّا به ربات بله (فاز گزارش‌محور) ──────────────────────────
// GET /bot/my-link — وضعیت اتصال
// POST /bot/deep-link — لینک عمق یک‌بارمصرف (ble.ir/<bot>?start=LNK-…)
// POST /bot/vc-link — لینک جلسهٔ فوری (ble.ir/<bot>?start=VC-…)
// POST /bot/mini-link — توکن مینی‌اپ

export type BaleLinkStatus = {
  linked: boolean;
};

/** نقطهٔ ورود همیشگی ربات — فقط پشتیبان؛ مسیر اصلی همیشه از سرور می‌آید. */
export const BLE_BOT_URL = "https://ble.ir/voddabot";

export async function getBaleLinkStatus(runtime: PlatformRuntime): Promise<BaleLinkStatus> {
  try {
    const response = await runtime.request<ApiEnvelope>("/bot/my-link");
    // خوانش بخشندار و مقاوم: پاسخ بک‌اند پاکت {data:{linked}} است؛ نسخه‌های
    // قدیمی‌تر بدون پاکت جواب می‌دادند — هر دو شکل پشتیبانی می‌شود تا وضعیت
    // اتصال در پروفایل اساتید و کاربران هرگز به‌اشتباه «متصل نیست» نشان ندهد.
    const data = asRecord(response.data) ?? asRecord(response) ?? {};
    return { linked: data.linked === true };
  } catch {
    return { linked: false };
  }
}

export async function getBaleDeepLink(runtime: PlatformRuntime): Promise<string> {
  const response = await runtime.request<ApiEnvelope>("/bot/deep-link", { method: "POST" });
  const data = asRecord(response.data) ?? asRecord(response) ?? {};
  return asString(data.url);
}

export async function getBaleVCLink(runtime: PlatformRuntime, sessionId: number): Promise<string> {
  const response = await runtime.request<ApiEnvelope>("/bot/vc-link", {
    method: "POST",
    body: JSON.stringify({ session_id: sessionId }),
  });
  const data = asRecord(response.data) ?? asRecord(response) ?? {};
  return asString(data.url);
}

export async function getBaleMiniToken(runtime: PlatformRuntime): Promise<string> {
  const response = await runtime.request<ApiEnvelope>("/bot/mini-link", { method: "POST" });
  const data = asRecord(response.data) ?? asRecord(response) ?? {};
  return asString(data.token);
}

export function openBaleLink(url: string): void {
  if (!url) return;
  window.open(url, "_blank", "noopener,noreferrer");
}
