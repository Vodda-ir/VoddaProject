"use client";

// API صفحهٔ جزئیات جلسه — نقش‌آگاه (قرآن‌آموز / استاد)، شامل چت هماهنگی
// و کلیدهای تأیید، رد، پایان جلسه و شمارندهٔ جلسات دیده‌نشدهٔ استاد.
// فاز ۱ — پیش‌نمایش لغو پلکانی، جابجایی جلسه (پیشنهاد/پاسخ/پس‌گرفتن)،
// لغو از سوی استاد و اعتراض‌های جلسه (disputes).

import { asArray, asRecord, type ApiEnvelope } from "../../platform/api";
import type { PlatformRuntime } from "../../platform/types";

export type SessionViewerRole = "learner" | "teacher" | "admin";

/** نوع میزبان جلسه — صوتی/متنی/تصویری؛ خالی یعنی جلسهٔ معمولی وُدّا. */
export type SessionHostingMode = "voice" | "text" | "video" | "";

export type SessionDetailData = {
  id: number;
  learnerId: number;
  teacherId: number;
  /** شناسهٔ کاربری استاد — فرستندهٔ پیام‌های او در چت همین است. */
  teacherUserId: number;
  learnerName: string;
  learnerAvatar: string;
  teacherName: string;
  teacherAvatar: string;
  service: string;
  scheduledAt: string;
  localDate: string;
  localStart: string;
  localEnd: string;
  duration: number;
  price: number;
  status: string;
  note: string;
  rejectNote: string;
  instant: boolean;
  rated: boolean;
  /** نوع جلسهٔ آنلاین: تلفنی (تماس صوتی داخل اپ)، متنی (چت) یا تصویری. */
  mode: SessionHostingMode;
  viewerRole: SessionViewerRole;
  /** پیشنهاد جابجایی جلسه — زمان جدید (ISO) یا null. */
  rescheduleNewAt: string | null;
  /** لحظهٔ ثبت پیشنهاد جابجایی (ISO) یا null. */
  rescheduleProposedAt: string | null;
  /** پیشنهاددهندهٔ جابجایی — "learner" | "teacher" | خالی. */
  rescheduleProposedBy: "learner" | "teacher" | "";
  /** برگزاری جلسه در بله — نوع تماس پیشنهادی: صوتی/تصویری یا خالی. */
  baleCallKind: "voice" | "video" | "";
  /** وضعیت پیشنهاد جلسه در بله: در انتظار/پذیرفته/رد/پس‌گرفته یا خالی. */
  baleCallStatus: "pending" | "accepted" | "rejected" | "canceled" | "";
  /** پیشنهاددهندهٔ جلسه در بله — "learner" | "teacher" | خالی. */
  baleCallProposedBy: "learner" | "teacher" | "";
};

export type SessionMessageKind = "text" | "audio" | "image";

export type SessionMessageData = {
  id: number;
  sessionId: number;
  senderId: number;
  body: string;
  kind: SessionMessageKind;
  mediaUrl: string;
  /** طول پیام صوتی به میلی‌ثانیه. */
  durationMs: number;
  createdAt: string;
};

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function integer(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

/** عدد اعشاری‌پذیر — برای درصد و مبالغی که ممکن است اعشاری بیایند. */
function decimal(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const parsed = Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseSessionDetail(value: unknown): SessionDetailData | null {
  const row = record(value);
  if (!row) return null;
  const id = integer(row.id);
  if (id <= 0) return null;
  const learner = record(row.learner);
  const teacher = record(row.teacher);
  const teacherUser = record(teacher?.user);
  const role = text(row.viewer_role, "learner");
  const rawMode = text(row.mode);
  const mode = rawMode === "voice" || rawMode === "text" || rawMode === "video" ? rawMode : "";
  return {
    id,
    learnerId: integer(row.learner_id),
    teacherId: integer(row.teacher_id ?? teacher?.id),
    teacherUserId: integer(teacher?.user_id),
    learnerName: text(learner?.name, "قرآن‌آموز"),
    learnerAvatar: text(learner?.avatar_url),
    teacherName: text(teacherUser?.name, "استاد"),
    teacherAvatar: text(teacherUser?.avatar_url),
    service: text(row.service ?? row.title),
    scheduledAt: text(row.scheduled_at),
    localDate: text(row.local_date),
    localStart: text(row.local_start),
    localEnd: text(row.local_end),
    duration: integer(row.duration, 30),
    price: integer(row.price),
    status: text(row.status, "pending"),
    note: text(row.note),
    rejectNote: text(row.reject_note),
    instant: row.instant === true,
    rated: row.rated === true,
    mode,
    viewerRole: role === "teacher" ? "teacher" : role === "admin" ? "admin" : "learner",
    rescheduleNewAt: text(row.reschedule_new_at) || null,
    rescheduleProposedAt: text(row.reschedule_proposed_at) || null,
    rescheduleProposedBy:
      row.reschedule_proposed_by === "learner" || row.reschedule_proposed_by === "teacher"
        ? row.reschedule_proposed_by
        : "",
    baleCallKind:
      row.bale_call_kind === "voice" || row.bale_call_kind === "video" ? row.bale_call_kind : "",
    baleCallStatus:
      row.bale_call_status === "pending" ||
      row.bale_call_status === "accepted" ||
      row.bale_call_status === "rejected" ||
      row.bale_call_status === "canceled"
        ? row.bale_call_status
        : "",
    baleCallProposedBy:
      row.bale_call_proposed_by === "learner" || row.bale_call_proposed_by === "teacher"
        ? row.bale_call_proposed_by
        : "",
  };
}

function assertValidSessionId(sessionId: number) {
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    throw new Error("شناسه جلسه نامعتبر است.");
  }
}

export async function getSessionDetail(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<SessionDetailData> {
  assertValidSessionId(sessionId);
  const response = await runtime.request<ApiEnvelope>(`/sessions/${sessionId}`);
  const detail = parseSessionDetail(response.data);
  if (!detail) throw new Error("جزئیات جلسه دریافت نشد.");
  return detail;
}

function parseSessionMessage(value: unknown): SessionMessageData | null {
  const row = record(value);
  if (!row) return null;
  const id = integer(row.id);
  if (id <= 0) return null;
  const rawKind = text(row.kind, "text");
  const kind: SessionMessageKind = rawKind === "audio" || rawKind === "image" ? rawKind : "text";
  return {
    id,
    sessionId: integer(row.session_id),
    senderId: integer(row.sender_id),
    body: text(row.body),
    kind,
    mediaUrl: text(row.media_url),
    durationMs: integer(row.duration_ms),
    createdAt: text(row.created_at),
  };
}

export async function getSessionMessages(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<SessionMessageData[]> {
  assertValidSessionId(sessionId);
  const response = await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/messages`);
  return asArray(response.data)
    .map(parseSessionMessage)
    .filter((item): item is SessionMessageData => item !== null);
}

export async function sendSessionMessage(
  runtime: PlatformRuntime,
  sessionId: number,
  body: string,
): Promise<SessionMessageData | null> {
  assertValidSessionId(sessionId);
  const response = await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/messages`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
  return parseSessionMessage(response.data);
}

/** پیام صوتی (ویس) یا تصویر چت جلسه — آپلود multipart با progress واقعی. */
export async function sendSessionMediaMessage(
  runtime: PlatformRuntime,
  sessionId: number,
  input: { file: Blob; filename: string; kind: "audio" | "image"; durationMs?: number; caption?: string },
): Promise<SessionMessageData | null> {
  assertValidSessionId(sessionId);
  const form = new FormData();
  form.append("kind", input.kind);
  form.append("file", input.file, input.filename);
  if (input.kind === "audio" && input.durationMs) {
    form.append("duration_ms", String(Math.max(1, Math.round(input.durationMs))));
  }
  if (input.caption?.trim()) {
    form.append("body", input.caption.trim().slice(0, 1000));
  }
  const response = await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/messages`, {
    method: "POST",
    body: form,
  });
  return parseSessionMessage(response.data);
}

/** اعلام آماده‌باش شروع جلسه — طرف مقابل اعلان «آمادهٔ جلسه» می‌گیرد. */
export async function announceSessionStart(runtime: PlatformRuntime, sessionId: number): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/announce`, { method: "POST" });
}

/** اطلاعات اتصال به کلاس بیگ‌بلوباتن — URL امضاشده فقط سمت سرور ساخته می‌شود. */
export type BbbJoinData = {
  joinUrl: string;
  meetingId: string;
  role: "moderator" | "viewer";
};

export async function getBbbJoin(runtime: PlatformRuntime, sessionId: number): Promise<BbbJoinData> {
  assertValidSessionId(sessionId);
  const response = await runtime.request<ApiEnvelope>(`/bbb/sessions/${sessionId}/join`);
  const row = record(response.data);
  const joinUrl = text(row?.join_url);
  if (!joinUrl) throw new Error("لینک ورود به بیگ‌بلوباتن دریافت نشد.");
  const rawRole = text(row?.role, "viewer");
  return {
    joinUrl,
    meetingId: text(row?.meeting_id),
    role: rawRole === "moderator" ? "moderator" : "viewer",
  };
}

/** آیا پیام، ارسالِ خودِ نمایشگر است؟ (پیام استاد با user_id او ثبت می‌شود) */
export function isMyMessage(message: SessionMessageData, detail: SessionDetailData): boolean {
  if (detail.viewerRole === "teacher" || detail.viewerRole === "admin") {
    return message.senderId === detail.teacherUserId;
  }
  return message.senderId === detail.learnerId;
}

export async function acceptTeacherSession(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/teacher/sessions/${sessionId}/accept`, { method: "POST" });
}

export async function rejectTeacherSession(
  runtime: PlatformRuntime,
  sessionId: number,
  reason: string,
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/teacher/sessions/${sessionId}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason: reason.trim() }),
  });
}

export async function completeTeacherSession(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/teacher/sessions/${sessionId}/complete`, { method: "POST" });
}

export async function cancelSessionAsLearner(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/cancel`, { method: "POST" });
}

/* ═══ فاز ۱ — لغو پلکانی، جابجایی جلسه، لغو استاد و اعتراض‌ها ═══ */

/** سطح سیاست لغو — full/half = بازگشت کامل/نصف، none = بدون بازگشت، free = جلسهٔ رایگان. */
export type RefundTier = "full" | "half" | "none" | "free";

/** پیش‌نمایش سیاست لغو پلکانی — خروجی GET /sessions/:id/refund-preview. */
export type RefundPreviewData = {
  /** درصد بازگشت وجه به قرآن‌آموز (۰..۱۰۰). */
  percent: number;
  /** مبلغ بازگشتی به کیف پول قرآن‌آموز (تومان). */
  refundAmount: number;
  /** سهم استاد پس از لغو (تومان). */
  teacherShare: number;
  /** کارمزد سامانه پس از لغو (تومان). */
  commission: number;
  tier: RefundTier;
  /** عنوان فارسی سطح سیاست از بک‌اند (مثلاً «لغو دیرهنگام»). */
  title: string;
};

export function parseRefundPreview(value: unknown): RefundPreviewData {
  const row = asRecord(value) ?? {};
  const rawTier = text(row.tier, "full");
  const tier: RefundTier =
    rawTier === "half" || rawTier === "none" || rawTier === "free" ? rawTier : "full";
  return {
    percent: decimal(row.percent),
    refundAmount: decimal(row.refund_amount),
    teacherShare: decimal(row.teacher_share),
    commission: decimal(row.commission),
    tier,
    title: text(row.title),
  };
}

export async function getRefundPreview(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<RefundPreviewData> {
  assertValidSessionId(sessionId);
  const response = await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/refund-preview`);
  return parseRefundPreview(response.data);
}

/** پیشنهاد جابجایی جلسه — هر دو نقش؛ قطعی شدن فقط با تأیید طرف مقابل. */
export async function proposeSessionReschedule(
  runtime: PlatformRuntime,
  sessionId: number,
  newAtIso: string,
): Promise<void> {
  assertValidSessionId(sessionId);
  const newAt = newAtIso.trim();
  if (!newAt || Number.isNaN(Date.parse(newAt))) {
    throw new Error("زمان جدید نامعتبر است.");
  }
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/reschedule`, {
    method: "POST",
    body: JSON.stringify({ new_at: newAt }),
  });
}

/** پاسخ به پیشنهاد جابجایی — فقط طرف غیرِ پیشنهاددهنده مجاز است. */
export async function respondSessionReschedule(
  runtime: PlatformRuntime,
  sessionId: number,
  accept: boolean,
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/reschedule/respond`, {
    method: "POST",
    body: JSON.stringify({ accept }),
  });
}

/** پس گرفتن پیشنهاد جابجایی توسط خودِ پیشنهاددهنده. */
export async function withdrawSessionReschedule(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/reschedule/withdraw`, {
    method: "POST",
  });
}

// ── برگزاری جلسه در بله (تماس صوتی/تصویری پیام‌رسان) ─────────────────────

/** پیشنهاد برگزاری جلسه در بله از سمت هر دو نقش؛ قطعی فقط با پذیرش طرف مقابل. */
export async function proposeBaleCall(
  runtime: PlatformRuntime,
  sessionId: number,
  kind: "voice" | "video",
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/bale-call`, {
    method: "POST",
    body: JSON.stringify({ kind }),
  });
}

/** پذیرش یا رد پیشنهاد جلسه در بله — فقط طرف غیرِ پیشنهاددهنده. */
export async function answerBaleCall(
  runtime: PlatformRuntime,
  sessionId: number,
  accept: boolean,
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/bale-call/answer`, {
    method: "POST",
    body: JSON.stringify({ accept }),
  });
}

/** پس گرفتن پیشنهاد در انتظار توسط خودِ پیشنهاددهنده. */
export async function withdrawBaleCall(runtime: PlatformRuntime, sessionId: number): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/bale-call/withdraw`, {
    method: "POST",
  });
}

/** وضعیت لحظه‌ای پیشنهاد جلسه در بله — برای polling صفحهٔ جلسه. */
export async function getBaleCallStatus(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<"pending" | "accepted" | "rejected" | "canceled" | ""> {
  assertValidSessionId(sessionId);
  try {
    const response = await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/bale-call`);
    const row = record(response.data);
    const status = text(row?.status);
    return status === "pending" || status === "accepted" || status === "rejected" || status === "canceled"
      ? status
      : "";
  } catch {
    return "";
  }
}

/** لغو جلسه از سوی استاد — قرآن‌آموز همیشه بازگشت کامل وجه می‌گیرد. */
export async function cancelSessionAsTeacher(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<void> {
  assertValidSessionId(sessionId);
  await runtime.request<ApiEnvelope>(`/teacher/sessions/${sessionId}/cancel`, { method: "POST" });
}

export type DisputeStatus = "open" | "in_review" | "resolved" | "rejected";

export type DisputeReason =
  | "teacher_absent"
  | "learner_absent"
  | "quality_issue"
  | "refund_request"
  | "other";

/** اعتراض/گزارش مشکل جلسه — خروجی GET /sessions/:id/disputes و GET /disputes. */
export type SessionDisputeData = {
  id: number;
  reason: string;
  status: DisputeStatus;
  description: string;
  /** پاسخ رسیدگی — خالی یعنی هنوز پاسخی ثبت نشده. */
  resolution: string;
  /** مبلغ بازگشتی به قرآن‌آموز (تومان) در نتیجهٔ رسیدگی. */
  refundAmount: number;
  /** کمک‌هزینهٔ مستقیم به گزارش‌دهنده (تومان). */
  compensation: number;
  /** سهم استاد در نتیجهٔ رسیدگی (تومان). */
  teacherShare: number;
  openedByRole: string;
  openedByName: string;
  createdAt: string;
};

export function parseSessionDispute(value: unknown): SessionDisputeData | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = integer(row.id);
  if (id <= 0) return null;
  const rawStatus = text(row.status, "open");
  const status: DisputeStatus =
    rawStatus === "in_review" || rawStatus === "resolved" || rawStatus === "rejected"
      ? rawStatus
      : "open";
  return {
    id,
    reason: text(row.reason, "other"),
    status,
    description: text(row.description),
    resolution: text(row.resolution),
    refundAmount: decimal(row.refund_amount),
    compensation: decimal(row.compensation),
    teacherShare: decimal(row.teacher_share),
    openedByRole: text(row.opened_by_role),
    openedByName: text(row.opened_by_name),
    createdAt: text(row.created_at),
  };
}

export async function openSessionDispute(
  runtime: PlatformRuntime,
  sessionId: number,
  reason: DisputeReason,
  description: string,
): Promise<void> {
  assertValidSessionId(sessionId);
  const trimmed = description.trim();
  if (trimmed.length < 5) throw new Error("شرح مشکل باید حداقل ۵ نویسه باشد.");
  if (trimmed.length > 1000) throw new Error("شرح مشکل حداکثر ۱۰۰۰ نویسه است.");
  await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/dispute`, {
    method: "POST",
    body: JSON.stringify({ reason, description: trimmed }),
  });
}

export async function getSessionDisputes(
  runtime: PlatformRuntime,
  sessionId: number,
): Promise<SessionDisputeData[]> {
  assertValidSessionId(sessionId);
  const response = await runtime.request<ApiEnvelope>(`/sessions/${sessionId}/disputes`);
  return asArray(response.data)
    .map(parseSessionDispute)
    .filter((item): item is SessionDisputeData => item !== null);
}

/** اعتراض‌های من (قرآن‌آموز یا استاد) — فهرست سراسری با سقف تعداد. */
export async function getMyDisputes(
  runtime: PlatformRuntime,
  limit = 30,
): Promise<SessionDisputeData[]> {
  const search = new URLSearchParams({ limit: String(Math.min(100, Math.max(1, limit))) });
  const response = await runtime.request<ApiEnvelope>(`/disputes?${search.toString()}`);
  return asArray(response.data)
    .map(parseSessionDispute)
    .filter((item): item is SessionDisputeData => item !== null);
}

/** شمارندهٔ قرمز جلسات ثبت‌شده و دیده‌نشدهٔ استاد. */
export async function getTeacherUnseenSessionCount(runtime: PlatformRuntime): Promise<number> {
  const response = await runtime.request<ApiEnvelope>("/teacher/sessions/unseen-count");
  const row = record(response.data);
  const count = integer(row?.count);
  return count > 0 ? count : 0;
}
