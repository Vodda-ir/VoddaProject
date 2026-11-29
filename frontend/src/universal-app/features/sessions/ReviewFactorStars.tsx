"use client";

// ردیف امتیازدهی چندعاملی نظررسانی جلسه — سه معیار الزامی:
// «کیفیت آموزش»، «رعایت وقت» و «تعامل و برخورد» (هر کدام ۱..۵).
// POST /reviews بدون این سه امتیاز خطای اعتبارسنجی می‌دهد؛ رابط کاربری
// ثبت را تا انتخاب هر سه معیار قفل می‌کند.

import { colors, radii, spacing } from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { localizedDigits } from "../../ui/persian";

export type ReviewFactorScores = {
  qualityScore: number;
  punctualityScore: number;
  interactionScore: number;
};

const FACTORS: Array<{ key: keyof ReviewFactorScores; label: string }> = [
  { key: "qualityScore", label: "کیفیت آموزش" },
  { key: "punctualityScore", label: "رعایت وقت" },
  { key: "interactionScore", label: "تعامل و برخورد" },
];

function FactorStars({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const { L, lang } = useAppearance();
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>{L(label)}</span>
      <div role="group" aria-label={L(label)} style={{ display: "flex", gap: 2, direction: "ltr" }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            aria-label={L("{n} ستاره").replace("{n}", localizedDigits(star, lang))}
            aria-pressed={star <= value}
            onClick={() => onChange(star)}
            disabled={disabled}
            style={{
              border: 0,
              padding: 2,
              background: "transparent",
              color: star <= value ? colors.gold : colors.sand200,
              fontSize: 24,
              lineHeight: 1,
              cursor: disabled ? "not-allowed" : "pointer",
            }}
          >
            ★
          </button>
        ))}
      </div>
    </div>
  );
}

export function ReviewFactorStars({
  scores,
  onChange,
  disabled,
}: {
  scores: ReviewFactorScores;
  onChange: (scores: ReviewFactorScores) => void;
  disabled?: boolean;
}) {
  const { L } = useAppearance();
  return (
    <div
      role="group"
      aria-label={L("امتیاز معیارهای جلسه")}
      style={{
        display: "grid",
        gap: spacing.md,
        padding: spacing.md,
        background: colors.sand50,
        border: `1px solid ${colors.sand150}`,
        borderRadius: radii.md,
      }}
    >
      {FACTORS.map((factor) => (
        <FactorStars
          key={factor.key}
          label={factor.label}
          value={scores[factor.key]}
          disabled={disabled}
          onChange={(value) => onChange({ ...scores, [factor.key]: value } as ReviewFactorScores)}
        />
      ))}
      <span style={{ fontSize: 10.5, lineHeight: 1.9, color: colors.inkMuted }}>
        {L("معیارها: ۵ عالی · ۴ خوب · ۳ متوسط · ۲ ضعیف · ۱ ناکافی — امتیازها فقط از جلسات واقعی ثبت‌شده پذیرفته می‌شود")}
      </span>
    </div>
  );
}

/** آیا هر سه معیار انتخاب شده‌اند؟ ثبت امتیاز فقط پس از آن مجاز است. */
export function reviewFactorsComplete(scores: ReviewFactorScores): boolean {
  return scores.qualityScore >= 1 && scores.punctualityScore >= 1 && scores.interactionScore >= 1;
}

export const EMPTY_REVIEW_FACTOR_SCORES: ReviewFactorScores = {
  qualityScore: 0,
  punctualityScore: 0,
  interactionScore: 0,
};
