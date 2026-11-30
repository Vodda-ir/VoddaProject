"use client";

/**
 * قطعه‌های مشترک بصری حوزهٔ «دوره‌ها» — همه با توکن‌های موجود ui/theme.ts
 * تا زبان بصری اپ حفظ شود: چیپ سطح با تناژهای success/gold/clay (همان خانوادهٔ
 * StatusPill/IconBadge)، نوار پیشرفت به سبک چک‌لیست داشبورد استاد و ستاره‌های
 * امتیاز عیناً به الگوی LearnerTeacherProfileScreen.
 */
import type { CSSProperties } from "react";
import { Icon } from "../../ui/Icon";
import { colors, radii, typography } from "../../ui/theme";
import { localizedDigits } from "../../ui/persian";
import { useAppearance } from "../../ui/appearance";
import { courseLevelLabel } from "./types";

type Translate = (text: string) => string;

/** چیپ دستهٔ دوره — خنثی، به سبک chipStyle صفحات فراخوان. */
export function CategoryChip({ category }: { category: string }) {
  const { L, lang } = useAppearance();
  if (!category) return null;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        fontSize: 11.5,
        color: colors.inkSecondary,
        background: colors.sand100,
        border: `1px solid ${colors.sand200}`,
        borderRadius: radii.pill,
        padding: "3px 9px",
        whiteSpace: "nowrap",
      }}
    >
      <Icon name="book" size={12} stroke={2} style={{ color: colors.olive500 }} />
      {lang === "en" ? L(category) : category}
    </span>
  );
}

const LEVEL_TONES = {
  beginner: { fg: colors.success, bg: colors.successBackground },
  intermediate: { fg: colors.goldDark, bg: colors.goldBackground },
  advanced: { fg: colors.clay, bg: colors.clayBackground },
} as const;

/** چیپ سطح دوره — مبتدی سبز، متوسط طلایی، پیشرفته کِلِی (توکن‌های StatusPill). */
export function LevelChip({ level }: { level: string }) {
  const { L } = useAppearance();
  const tone = LEVEL_TONES[level as keyof typeof LEVEL_TONES] ?? {
    fg: colors.inkSecondary,
    bg: colors.sand100,
  };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        minHeight: 22,
        padding: "3px 10px",
        borderRadius: radii.pill,
        color: tone.fg,
        background: tone.bg,
        fontSize: 11,
        fontWeight: 800,
        whiteSpace: "nowrap",
      }}
    >
      {L(courseLevelLabel(level))}
    </span>
  );
}

/** نشان وضعیت انتشار دورهٔ استاد — «منتشرشده» زیتونی، «پیش‌نویس» طلایی. */
export function PublishedBadge({ published }: { published: boolean }) {
  const { L } = useAppearance();
  const tone = published
    ? { fg: colors.olive700, bg: colors.olive100, dot: colors.olive700 }
    : { fg: colors.goldDark, bg: colors.goldBackground, dot: colors.goldDark };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        minHeight: 28,
        padding: "4px 10px",
        borderRadius: radii.pill,
        color: tone.fg,
        background: tone.bg,
        ...typography.caption,
        fontWeight: 800,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: tone.dot }} />
      {published ? L("منتشرشده") : L("پیش‌نویس")}
    </span>
  );
}

/**
 * نوار پیشرفت — عیناً به الگوی چک‌لیست داشبورد استاد (role=progressbar،
 * عرض درصدی با انتقال نرم و گرادیان سبز/طلایی توکن‌محور).
 */
export function ProgressBar({
  percent,
  tone = "olive",
  height = 6,
  style,
}: {
  percent: number;
  tone?: "olive" | "gold";
  height?: number;
  style?: CSSProperties;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      style={{
        height,
        borderRadius: radii.pill,
        background: colors.sand100,
        overflow: "hidden",
        ...style,
      }}
    >
      <span
        style={{
          display: "block",
          height: "100%",
          borderRadius: radii.pill,
          width: `${clamped}%`,
          background:
            tone === "gold"
              ? "linear-gradient(90deg, #b8923c, #d8b869)"
              : "linear-gradient(90deg, #5f7a48, #8fa873)",
          transition: "width 420ms cubic-bezier(.2,.9,.3,1)",
        }}
      />
    </div>
  );
}

/**
 * ستاره‌های امتیاز — کپی دقیق الگوی نمایش امتیاز در LearnerTeacherProfileScreen
 * (5 ستارهٔLTR با fill توکن طلایی).
 */
export function RatingStars({ rating }: { rating: number }) {
  const { L, lang } = useAppearance();
  const stars = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span
      aria-label={L("امتیاز {n} از ۵").replace("{n}", localizedDigits(stars, lang))}
      style={{ display: "inline-flex", gap: 1, direction: "ltr", color: colors.gold }}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <Icon key={index} name="star" size={14} fill={index < stars} stroke={1.7} />
      ))}
    </span>
  );
}

/** «۱۲ درس» / «۷ از ۱۲ درس» — اعداد متناسب با زبان اپ. */
export function lessonsLabel(
  done: number,
  total: number,
  lang: "fa" | "en",
  L: (text: string) => string,
): string {
  return L("{n} از {m} درس")
    .replace("{n}", localizedDigits(done, lang))
    .replace("{m}", localizedDigits(total, lang));
}

export function minutesLabel(minutes: number, lang: "fa" | "en", L: Translate): string {
  return L("{n} دقیقه").replace("{n}", localizedDigits(minutes, lang));
}

/** برچسب درصد — «۸۳٪» با ارقام متناسب با زبان اپ. */
export function percentLabel(percent: number, lang: "fa" | "en"): string {
  return `${localizedDigits(Math.max(0, Math.min(100, Math.round(percent))), lang)}٪`;
}
