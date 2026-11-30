/**
 * انواع و پارسرهای حوزهٔ «کتابخانهٔ منابع» (بند ۹).
 * قرارداد API دقیقاً همان GET /resources بک‌اند است؛ همهٔ پاسخ‌ها با
 * asRecord/asArray دفاعی پارس می‌شوند تا پاسخ ناقص هرگز اپ را نگذارد.
 */
import { asArray, asInteger, asRecord, asString } from "../../platform/api";

export type ResourceKind = "link" | "video" | "audio" | "pdf";
export type ResourceLevel = "all" | "beginner" | "intermediate" | "advanced";

/** انواع منبع به ترتیب چیپ‌های فیلتر نوع. */
export const RESOURCE_KINDS: ReadonlyArray<{ key: ResourceKind; label: string }> = [
  { key: "link", label: "لینک" },
  { key: "video", label: "ویدئو" },
  { key: "audio", label: "صوت" },
  { key: "pdf", label: "PDF" },
];

/** سطوح منبع — همان سطوح دوره به‌علاوهٔ «همه». */
export const RESOURCE_LEVELS: ReadonlyArray<{ key: ResourceLevel; label: string }> = [
  { key: "beginner", label: "مبتدی" },
  { key: "intermediate", label: "متوسط" },
  { key: "advanced", label: "پیشرفته" },
];

/** دسته‌های رسمی کتابخانه — همان ResourceCategories بک‌اند به ترتیب نمایش. */
export const RESOURCE_CATEGORIES: ReadonlyArray<string> = [
  "پایه و روخوانی",
  "صوت و لحن",
  "حفظ و مرور",
  "ترجمه و تفسیر",
  "ابزارهای وُدّا",
];

export function parseResourceKind(value: unknown): ResourceKind {
  const raw = asString(value).trim().toLowerCase();
  return raw === "video" || raw === "audio" || raw === "pdf" ? raw : "link";
}

export function parseResourceLevel(value: unknown): ResourceLevel {
  const raw = asString(value).trim().toLowerCase();
  return raw === "beginner" || raw === "intermediate" || raw === "advanced" ? raw : "all";
}

/** برچسب سطح برای نشان کارت — سطح «همه» نشان نمی‌گیرد. */
export function resourceLevelLabel(level: string): string {
  return RESOURCE_LEVELS.find((item) => item.key === level)?.label ?? level;
}

/** خلاصهٔ منبع روی کارت کتابخانه (GET /resources). */
export type ResourceSummary = {
  id: number;
  title: string;
  description: string;
  category: string;
  kind: ResourceKind;
  level: ResourceLevel;
  url: string;
  tags: string[];
  featured: boolean;
  sortOrder: number;
};

/** برچسب‌ها از بک‌اند CSV می‌آیند — به آرایهٔ برچسب پاک‌شده تبدیل می‌شوند. */
function parseResourceTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => asString(item).trim()).filter((tag) => tag.length > 0);
  }
  return asString(value)
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

export function parseResourceSummary(value: unknown): ResourceSummary | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = asInteger(row.id);
  if (id <= 0) return null;
  return {
    id,
    title: asString(row.title, "منبع بدون عنوان"),
    description: asString(row.description),
    category: asString(row.category),
    kind: parseResourceKind(row.kind),
    level: parseResourceLevel(row.level),
    url: asString(row.url),
    tags: parseResourceTags(row.tags),
    featured: row.featured === true,
    sortOrder: asInteger(row.sort_order),
  };
}
