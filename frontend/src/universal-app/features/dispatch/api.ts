// API helpers for the فراخوان اساتید feature.
import { asArray, asRecord, type ApiEnvelope } from "../../platform/api";
import type { PlatformRuntime } from "../../platform/types";
import { APP_LANDING_SESSIONS } from "../payments/landing";
import type {
  ChooseOfferResult,
  DispatchCallView,
  OfficialService,
  TeacherInbox,
} from "./types";

function asObject(value: unknown): Record<string, unknown> & { id?: number; title?: string } {
  return (asRecord(value) ?? {}) as Record<string, unknown> & { id?: number; title?: string };
}

/** Public official service catalog (topic list) — grouped by category. */
// کش کوتاه‌مدت کاتالوگ — چند سازوکار (خانه، جستجو، فراخوان) در یک نما آن را
// صدا می‌زنند؛ بدون کش، هر جابجایی تب چند درخواست تکراری می‌سازد.
let catalogCache: { at: number; rows: OfficialService[] } | null = null;
const CATALOG_CACHE_TTL = 5 * 60 * 1000;

export async function getCatalog(runtime: PlatformRuntime): Promise<OfficialService[]> {
  if (catalogCache && Date.now() - catalogCache.at < CATALOG_CACHE_TTL) {
    return catalogCache.rows;
  }
  const response = await runtime.request<ApiEnvelope>("/catalog/services");
  const payload = asObject(response.data ?? {});
  const categories = asArray(payload.categories ?? []);
  const flat: OfficialService[] = [];
  for (const group of categories) {
    const row = asObject(group);
    const category = String(row.category ?? "");
    // خدمات حضوری قرآنی از فراخوان آنلاین حذف می‌شود — این موضوعات از مسیر
    // «مراسم» پیگیری می‌شوند و هیچ استادی برای فراخوان آنلاین آن‌ها آماده نیست؛
    // نمایش‌شان همیشه به خطای «هنوز استادی…» می‌رسید (باگ فراخوان).
    if (!category || category === "خدمات حضوری قرآنی") continue;
    for (const item of asArray(row.services)) {
      const entry = asObject(item);
      if (Number(entry.id) > 0 && entry.title) {
        flat.push({
          id: Number(entry.id),
          category,
          title: String(entry.title),
          description: String(entry.description ?? ""),
          icon: String(entry.icon ?? "book"),
        });
      }
    }
  }
  catalogCache = { at: Date.now(), rows: flat };
  return flat;
}

/** Learner's live call (null when none). */
export async function getCurrentDispatchCall(runtime: PlatformRuntime): Promise<DispatchCallView> {
  const response = await runtime.request<ApiEnvelope>("/dispatch/calls/current");
  const data = asObject(response.data ?? {});
  const call = asObject(data.call ?? null);
  const candidates = asArray(data.candidates);
  return {
    call:
      call && Number(call.id) > 0
        ? ({
            ...call,
            // session_id جلسهٔ رزروشده — پارس تدافعی؛ دکمه‌های «صرف‌نظر» و «لغو رزرو جلسه» به آن تکیه می‌کنند
            session_id: call.session_id == null ? null : Number(call.session_id) || null,
          } as unknown as DispatchCallView["call"])
        : null,
    candidates: candidates.map(asObject) as unknown as DispatchCallView["candidates"],
    topic_teachable: data.topic_teachable !== false,
    // وضعیت پرداخت جلسهٔ رزروشده — کلید تمایز موفقیت واقعی از پنجرهٔ درگاه رهاشده.
    payment_state: typeof data.payment_state === "string" ? data.payment_state : undefined,
  };
}

/** Broadcast a new call. */
export async function createDispatchCall(
  runtime: PlatformRuntime,
  input: { officialServiceId: number; note?: string; scheduledAt?: string | null; flexible?: boolean },
): Promise<DispatchCallView> {
  const response = await runtime.request<ApiEnvelope>("/dispatch/calls", {
    method: "POST",
    body: JSON.stringify({
      official_service_id: input.officialServiceId,
      note: input.note?.trim() ?? "",
      flexible: Boolean(input.flexible),
      scheduled_at: input.flexible ? undefined : input.scheduledAt,
    }),
  });
  const data = asObject(response.data ?? {});
  return {
    call: asObject(data.call ?? {}) as unknown as DispatchCallView["call"],
    candidates: asArray(data.candidates).map(asObject) as unknown as DispatchCallView["candidates"],
  };
}

/** Confirm a candidate → creates the booking. */
export async function chooseDispatchOffer(
  runtime: PlatformRuntime,
  callId: number,
  offerId: number,
  paymentMethod: "wallet" | "gateway" | "", // "" = پاسخ رایگان
): Promise<ChooseOfferResult> {
  const response = await runtime.request<ApiEnvelope>(`/dispatch/calls/${callId}/choose`, {
    method: "POST",
    body: JSON.stringify({
      offer_id: offerId,
      payment_method: paymentMethod,
      // لندینگ برگشت از درگاه: فهرست جلسات اپ یونیورسال (قرارداد backend).
      return_to: APP_LANDING_SESSIONS,
    }),
  });
  return asObject(response.data ?? {}) as unknown as ChooseOfferResult;
}

/** Remove one candidate and keep searching. */
export async function declineDispatchOffer(
  runtime: PlatformRuntime,
  callId: number,
  offerId: number,
): Promise<DispatchCallView> {
  const response = await runtime.request<ApiEnvelope>(`/dispatch/calls/${callId}/decline`, {
    method: "POST",
    body: JSON.stringify({ offer_id: offerId }),
  });
  const data = asObject(response.data ?? {});
  return {
    call: asObject(data.call ?? {}) as unknown as DispatchCallView["call"],
    candidates: asArray(data.candidates).map(asObject) as unknown as DispatchCallView["candidates"],
    payment_state: typeof data.payment_state === "string" ? data.payment_state : undefined,
  };
}

/** Cancel the whole broadcast. */
export async function cancelDispatchCall(runtime: PlatformRuntime, callId: number): Promise<void> {
  await runtime.request<ApiEnvelope>(`/dispatch/calls/${callId}/cancel`, { method: "POST" });
}

/** صرف‌نظر آگاهانه از رزرو در انتظار پرداخت — لغو بدون جابه‌جایی مالی؛ فراخوان آزاد می‌شود. */
export async function abandonAwaitingSession(runtime: PlatformRuntime, sessionId: number): Promise<void> {
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/abandon`, { method: "POST" });
}

/** Teacher inbox: open calls + my offers. */
export async function getTeacherDispatchInbox(runtime: PlatformRuntime): Promise<TeacherInbox> {
  const response = await runtime.request<ApiEnvelope>("/teacher/dispatch/inbox");
  const data = asObject(response.data ?? {});
  return {
    calls: asArray(data.calls).map(asObject) as unknown as TeacherInbox["calls"],
    offers: asArray(data.offers).map(asObject) as unknown as TeacherInbox["offers"],
  };
}

/** Teacher accepts a call (first-to-answer race). */
export async function acceptDispatchCall(
  runtime: PlatformRuntime,
  callId: number,
): Promise<{ id: number; status: string } | null> {
  const response = await runtime.request<ApiEnvelope>(`/teacher/dispatch/calls/${callId}/accept`, {
    method: "POST",
  });
  const data = asObject(response.data ?? {});
  return data && data.id ? ({ id: data.id, status: String(data.status ?? "waiting") } as { id: number; status: string }) : null;
}

/** Teacher dismisses a call. */
export async function rejectDispatchCall(runtime: PlatformRuntime, callId: number): Promise<void> {
  await runtime.request<ApiEnvelope>(`/teacher/dispatch/calls/${callId}/reject`, { method: "POST" });
}

/** Teacher pulls back a waiting offer. */
export async function withdrawDispatchOffer(runtime: PlatformRuntime, offerId: number): Promise<void> {
  await runtime.request<ApiEnvelope>(`/teacher/dispatch/offers/${offerId}/withdraw`, { method: "POST" });
}
