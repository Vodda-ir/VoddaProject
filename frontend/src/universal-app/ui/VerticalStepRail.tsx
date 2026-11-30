/**
 * VerticalStepRail — ریل عمودی مراحل با چراغ سبز (بازطراحی فراخوان).
 *
 * طراحی درخواستی کاربر: هر مرحله یک کادر است؛ بالای کادر (سمت چپ) چراغ وضعیت
 * هست و چراغ‌ها با یک خط ریل عمودی به هم وصل‌اند:
 *   • انجام‌شده → چراغ سبز (＋ خلاصهٔ انتخاب در ردیف فشرده)
 *   • مرحلهٔ فعلی → چراغ کهربایی تپنده ＋ بدنهٔ فرم همان مرحله باز می‌شود
 *   • بعدی → چراغ خاکستری خاموش
 * فرم «ثابت» می‌ماند: فقط بدنهٔ مرحلهٔ فعلی باز است و با تکمیل هر مرحله،
 * همان کادر جمع و خلاصه‌دار می‌شود — هیچ محتوایی به پایین صفحه اضافه نمی‌شود.
 * در prefers-reduced-motion تپش چراغ ایستا می‌شود (بازنشانی سراسری).
 */
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "./Icon";
import type { IconName } from "../../components/Icon";
import { colors, shadows, typography } from "./theme";

export type VerticalStepStatus = "done" | "active" | "todo";

export type VerticalStep = {
  key: string;
  title: string;
  icon?: string;
  status: VerticalStepStatus;
  /** خلاصهٔ انتخاب کاربر — فقط برای مراحل انجام‌شده زیر عنوان ردیف فشرده نشان داده می‌شود. */
  summary?: ReactNode;
  /** بدنهٔ فرم مرحله — فقط برای مرحلهٔ فعلی رندر می‌شود. */
  body?: ReactNode;
};

type VerticalStepRailProps = {
  steps: VerticalStep[];
  /** کلیک روی مراحل انجام‌شده برای بازگشت/ویرایش (تمام‌شده‌ها فقط). */
  onStepClick?: (index: number) => void;
  editLabel: string;
  ariaLabel: string;
};

/** چراغ وضعیت هر مرحله — بالای کادر، سمت چپ (insetInlineEnd در RTL). */
function stepDotStyle(status: VerticalStepStatus): CSSProperties {
  if (status === "done") {
    return {
      background: "linear-gradient(145deg,#3f9e63,#2e7d4f)",
      boxShadow: "0 0 0 3px rgba(63,158,99,.18), 0 0 12px rgba(63,158,99,.45)",
      color: "#f2fff6",
    };
  }
  if (status === "active") {
    return {
      background: "linear-gradient(145deg,#d8b869,#b8923c)",
      boxShadow: "0 0 0 3px rgba(191,149,64,.18), 0 0 14px rgba(191,149,64,.5)",
      color: "#fffaf0",
      animation: "vodda-steprail-pulse 1.6s ease-in-out infinite",
    };
  }
  return {
    background: colors.sand150,
    boxShadow: "none",
    color: colors.inkMuted,
  };
}

export function VerticalStepRail({ steps, onStepClick, editLabel, ariaLabel }: VerticalStepRailProps) {
  return (
    <div role="list" aria-label={ariaLabel} style={{ display: "grid", gap: 10 }}>
      {steps.map((step, index) => {
        const clickable = step.status === "done" && typeof onStepClick === "function";
        return (
          <div
            key={step.key}
            role="listitem"
            style={{ position: "relative", display: "grid" }}
          >
            {/* ریل عمودی — خط اتصال چراغ این مرحله به چراغ مرحلهٔ بعد */}
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  insetInlineEnd: 21,
                  top: 40,
                  bottom: -14,
                  width: 2,
                  background: step.status === "done" ? "rgba(63,158,99,.4)" : colors.sand150,
                  borderRadius: 999,
                }}
              />
            ) : null}
            <div
              style={{
                display: "grid",
                gap: step.status === "active" ? 12 : 0,
                padding: "13px 15px",
                borderRadius: 18,
                background: step.status === "active" ? colors.olive50 : colors.surface,
                border: `1px solid ${step.status === "active" ? colors.olive100 : step.status === "done" ? "rgba(63,158,99,.35)" : colors.border}`,
                boxShadow: step.status === "active" ? shadows.olive : "none",
                transition: "background .25s ease, border-color .25s ease",
              }}
            >
              {/* سرصفحهٔ مرحله — چراغ بالای کادر سمت چپ + عنوان + وضعیت */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <span
                  aria-hidden="true"
                  style={{
                    flex: "0 0 26px",
                    width: 26,
                    height: 26,
                    display: "grid",
                    placeItems: "center",
                    borderRadius: "50%",
                    ...stepDotStyle(step.status),
                  }}
                >
                  {step.status === "done" ? (
                    <Icon name="check" size={14} stroke={2.6} />
                  ) : step.status === "active" ? (
                    <Icon name={(step.icon ?? "clock") as IconName} size={13} stroke={2.2} />
                  ) : (
                    <span style={{ fontSize: 11.5, fontWeight: 900, fontFamily: typography.fontFamily }}>
                      {index + 1}
                    </span>
                  )}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong
                    style={{
                      display: "block",
                      fontSize: 14,
                      fontWeight: 900,
                      color: step.status === "todo" ? colors.inkMuted : colors.ink,
                      fontFamily: typography.fontFamily,
                    }}
                  >
                    {step.title}
                  </strong>
                  {step.status === "done" && step.summary ? (
                    <span
                      style={{
                        display: "block",
                        fontSize: 12,
                        color: colors.inkMuted,
                        lineHeight: 1.7,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {step.summary}
                    </span>
                  ) : null}
                </div>
                {clickable ? (
                  <button
                    type="button"
                    onClick={() => onStepClick?.(index)}
                    aria-label={`${editLabel} — ${step.title}`}
                    className="vodda-tappable"
                    style={{
                      flex: "0 0 auto",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "5px 10px",
                      borderRadius: 999,
                      border: `1px solid ${colors.olive100}`,
                      background: colors.surface,
                      color: colors.olive700,
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: "pointer",
                      fontFamily: typography.fontFamily,
                    }}
                  >
                    <Icon name="edit" size={12} />
                    {editLabel}
                  </button>
                ) : step.status === "done" ? (
                  <span
                    style={{
                      flex: "0 0 auto",
                      fontSize: 10.5,
                      fontWeight: 800,
                      color: "#2e7d4f",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Icon name="checkCircle" size={13} />
                    کامل شد
                  </span>
                ) : null}
              </div>
              {/* بدنهٔ فرم — فقط مرحلهٔ فعلی؛ کادر ثابت می‌ماند و محتوا درجا عوض می‌شود */}
              {step.status === "active" && step.body ? <div>{step.body}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
