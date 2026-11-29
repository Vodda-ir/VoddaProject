"use client";

/* عناصر مشترک حوزهٔ یادگیری — نشان سطح، چیپ مهارت، چیپ منشأ سطح و نوار نمرهٔ مهارت.
 * همهٔ رنگ‌ها از توکن‌های تم (ui/theme.ts) و الگوهای موجود اپ گرفته شده‌اند:
 * چیپ مهارت = الگوی sessionModeChip در LearnerSessionsScreen،
 * نوار نمره = الگوی میلهٔ امتیاز چندعاملی در LearnerTeacherProfileScreen،
 * نشان سطح = پیل گرادیان hero با متن onOlive (سبک نشان «فوری» روی کارت جلسه). */

import { useAppearance } from "../../ui/appearance";
import { Icon } from "../../ui";
import { colors, gradients, radii, shadows, spacing, typography } from "../../ui/theme";
import { localizedDigits } from "../../ui/persian";

type IconName = Parameters<typeof Icon>[0]["name"];

/** برچسب فارسی سطوح آزمون — کلید بک‌اند → متن نمایش. */
const LEVEL_LABELS: Record<string, string> = {
  beginner: "مبتدی",
  elementary: "بنیادی",
  intermediate: "متوسط",
  advanced: "پیشرفته",
  expert: "خبره",
};

/** برچسب و آیکون فارسی مهارت‌های چهارگانه. */
const SKILL_META: Record<string, { label: string; icon: IconName }> = {
  recitation: { label: "روخوانی", icon: "book" },
  tajweed: { label: "تجوید", icon: "mic" },
  memorization: { label: "حفظ", icon: "headphones" },
  comprehension: { label: "مفاهیم", icon: "sparkle" },
};

export function levelLabelOf(level: string): string {
  return LEVEL_LABELS[level] ?? level;
}

export function skillLabelOf(skill: string): string {
  return SKILL_META[skill]?.label ?? skill;
}

/** نشان سطح — «lg» برای نتیجهٔ آزمون، «md» برای پروفایل یادگیری.
 * سطح خالی/نامعلوم به پیل خنثی «تعیین نشده» می‌رسد. */
export function LevelBadge({ level, size = "md" }: { level: string; size?: "md" | "lg" }) {
  const { L } = useAppearance();
  const large = size === "lg";
  if (!level) {
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: large ? 8 : 6,
          padding: large ? "10px 22px" : "6px 14px",
          borderRadius: radii.pill,
          background: colors.sand100,
          border: `1px solid ${colors.sand200}`,
          color: colors.inkSecondary,
          fontSize: large ? 17 : 13,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        <Icon name="quran" size={large ? 19 : 14} />
        {L("تعیین نشده")}
      </span>
    );
  }
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: large ? 9 : 6,
        padding: large ? "10px 22px" : "6px 14px",
        borderRadius: radii.pill,
        background: gradients.hero,
        color: colors.onOlive,
        fontSize: large ? 19 : 14,
        fontWeight: 900,
        boxShadow: shadows.olive,
        whiteSpace: "nowrap",
      }}
    >
      <Icon name="award" size={large ? 21 : 15} stroke={2} />
      {L(levelLabelOf(level))}
    </span>
  );
}

/** چیپ منشأ سطح — «بر پایهٔ آزمون تعیین سطح» یا «دستی»؛ مقدار نامعلوم پنهان می‌شود. */
export function LevelSourceChip({ source }: { source: string }) {
  const { L } = useAppearance();
  if (source !== "placement" && source !== "manual") return null;
  const fromPlacement = source === "placement";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "4px 11px",
        borderRadius: radii.pill,
        background: fromPlacement ? colors.olive100 : colors.sand100,
        border: `1px solid ${fromPlacement ? colors.olive200 : colors.sand200}`,
        color: fromPlacement ? colors.olive700 : colors.inkSecondary,
        fontSize: 11,
        fontWeight: 800,
        whiteSpace: "nowrap",
      }}
    >
      <Icon name={fromPlacement ? "award" : "edit"} size={12} stroke={2.1} />
      {L(fromPlacement ? "بر پایهٔ آزمون تعیین سطح" : "دستی")}
    </span>
  );
}

/** چیپ مهارت — همان زبان بصری چیپ نوع جلسه در LearnerSessionsScreen. */
export function SkillChip({ skill }: { skill: string }) {
  const { L } = useAppearance();
  const meta = SKILL_META[skill];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "3px 9px",
        borderRadius: radii.pill,
        background: colors.greenBackground,
        border: `1px solid ${colors.greenBorder}`,
        color: colors.greenInk,
        fontSize: 10,
        fontWeight: 800,
        whiteSpace: "nowrap",
      }}
    >
      <Icon name={meta?.icon ?? "quran"} size={11} stroke={2.2} />
      {L(meta ? meta.label : skill)}
    </span>
  );
}

/** ردیف نمرهٔ یک مهارت — برچسب + «X از Y پاسخ درست» + میلهٔ درصد (الگوی اپ). */
export function SkillScoreRow({
  skill,
  correct,
  total,
  percent,
}: {
  skill: string;
  correct: number;
  total: number;
  percent: number;
}) {
  const { L, lang } = useAppearance();
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const detail = L("{a} از {b} پاسخ درست")
    .replace("{a}", localizedDigits(correct, lang))
    .replace("{b}", localizedDigits(total, lang));
  return (
    <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: colors.inkSecondary }}>{L(skillLabelOf(skill))}</span>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: colors.olive700, whiteSpace: "nowrap" }}>{detail}</span>
      </div>
      <div
        role="img"
        aria-label={`${L(skillLabelOf(skill))} — ${detail}`}
        style={{ height: 8, borderRadius: 999, background: colors.sand150, overflow: "hidden" }}
      >
        <div
          style={{
            width: `${clamped}%`,
            height: "100%",
            borderRadius: 999,
            background: colors.olive600,
            transition: "width 400ms ease",
          }}
        />
      </div>
    </div>
  );
}

/** تیتر استاندارد کارت‌های این حوزه — آیکون + عنوان (الگوی کارت «امتیاز چندعاملی»). */
export function CardTitleRow({ icon, title, tone = "olive" }: { icon: IconName; title: string; tone?: "olive" | "gold" | "clay" }) {
  const { L } = useAppearance();
  const toneColor = tone === "gold" ? colors.gold : tone === "clay" ? colors.clay : colors.olive600;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: spacing.sm, minWidth: 0 }}>
      <Icon name={icon} size={17} style={{ color: toneColor, flex: "0 0 auto" }} />
      <strong style={{ ...typography.title, color: colors.ink }}>{L(title)}</strong>
    </div>
  );
}
