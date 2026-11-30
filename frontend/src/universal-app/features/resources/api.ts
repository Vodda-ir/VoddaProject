/**
 * لایهٔ API حوزهٔ «کتابخانهٔ منابع» (بند ۹) — الگوی features/courses/api.ts:
 * مسیرهای نسبی روی BFF (وب: /api/backend با کوکی، نیتیو: دامنهٔ سرور با Bearer)
 * + پارس دفاعی پاسخ. قرارداد عیناً همان قرارداد بک‌اند است.
 */
import { asArray, asInteger, asRecord, type ApiEnvelope } from "../../platform/api";
import type { PlatformRuntime } from "../../platform/types";
import {
  parseResourceSummary,
  type ResourceKind,
  type ResourceLevel,
  type ResourceSummary,
} from "./types";

export type ResourceListFilters = {
  category?: string;
  kind?: ResourceKind | "";
  level?: ResourceLevel;
  q?: string;
  limit?: number;
};

function buildResourcesQuery(filters: ResourceListFilters): string {
  const search = new URLSearchParams();
  const category = filters.category?.trim();
  if (category) search.set("category", category);
  if (filters.kind) search.set("kind", filters.kind);
  if (filters.level && filters.level !== "all") search.set("level", filters.level);
  const q = filters.q?.trim();
  if (q) search.set("q", q);
  const limit = asInteger(filters.limit);
  if (limit > 0) search.set("limit", String(limit));
  return search.toString();
}

/** GET /resources — فهرست عمومی کتابخانهٔ منابع؛ خطا با پیام فارسی پرتاب می‌شود. */
export async function fetchResources(
  runtime: PlatformRuntime,
  filters: ResourceListFilters = {},
): Promise<ResourceSummary[]> {
  const query = buildResourcesQuery(filters);
  let response: ApiEnvelope<{ resources?: unknown }>;
  try {
    response = await runtime.request<ApiEnvelope<{ resources?: unknown }>>(
      `/resources${query ? `?${query}` : ""}`,
    );
  } catch {
    throw new Error("دریافت منابع ناموفق بود؛ اتصال را بررسی کنید و دوباره تلاش کنید.");
  }
  const data = asRecord(response.data);
  if (!data || data.resources === undefined) {
    throw new Error("پاسخ کتابخانهٔ منابع کامل نبود؛ دوباره تلاش کنید.");
  }
  return asArray(data.resources)
    .map(parseResourceSummary)
    .filter((row): row is ResourceSummary => row !== null);
}
