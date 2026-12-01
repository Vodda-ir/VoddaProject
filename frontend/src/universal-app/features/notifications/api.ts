import { asArray, asInteger, asRecord, asString, type ApiEnvelope } from "../../platform/api";
import type { PlatformRuntime } from "../../platform/types";

export type AppNotification = {
  id: number;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  /* برچسب بخش‌محور اعلان‌های ادمین (disputes/withdrawals/support/…) — عادی‌ها خالی */
  type?: string;
};

/* اعلان‌های بخش‌محور مدیریت — با پیشوند «مدیریت:» یا فیلد type متمایز می‌شوند */
export function isAdminNotification(title: string, type?: string): boolean {
  return Boolean(type) || title.includes("مدیریت:");
}

/* برچسب فارسی بخش برای نشان اعلان ادمین */
export function adminNotificationSectionLabel(type?: string): string {
  switch (type) {
    case "disputes": return "اختلاف جلسات";
    case "withdrawals": return "برداشت‌ها";
    case "finance": return "گزارش مالی";
    case "support": return "پشتیبانی";
    case "teachers": return "اساتید";
    case "services": return "خدمات";
    case "users": return "کاربران";
    case "sessions": return "جلسات";
    case "challenges": return "چالش‌ها";
    case "blog": return "بلاگ";
    case "reviews": return "نظرات";
    default: return "مدیریت";
  }
}

function parseNotification(value: unknown): AppNotification {
  const data = asRecord(value) ?? {};
  return {
    id: asInteger(data.id),
    title: asString(data.title, "اعلان"),
    body: asString(data.body),
    read: data.read === true,
    createdAt: asString(data.created_at),
    type: asString(data.type) || undefined,
  };
}

export async function getNotifications(runtime: PlatformRuntime): Promise<AppNotification[]> {
  const response = await runtime.request<ApiEnvelope>("/notifications?limit=30");
  const rows = asArray(response.data);
  return rows.map(parseNotification).filter((notification) => notification.id > 0);
}

export async function markNotificationRead(runtime: PlatformRuntime, notificationId: number): Promise<void> {
  await runtime.request<ApiEnvelope>(`/notifications/${notificationId}/read`, {
    method: "POST",
  });
}
