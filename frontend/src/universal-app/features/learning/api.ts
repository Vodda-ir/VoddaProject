import type { ApiEnvelope } from "../../platform/api";
import type { PlatformRuntime } from "../../platform/types";
import {
  parseLearningProfile,
  parsePlacementAccess,
  parsePlacementAttempt,
  type LearningProfilePatch,
  type LearningProfilePayload,
  type PlacementAccess,
  type PlacementAnswerInput,
  type PlacementAttempt,
} from "./types";

/* ═══ لایهٔ API حوزهٔ یادگیری (فاز دو — بند ۴) ═══
 * مسیرها نسبت به BFF هستند (در وب /api/backend با کوکی HttpOnly و در نیتیو با
 * Bearer) — دقیقاً با الگوی features/sessions/api.ts. بدنهٔ ارسالی دقیقاً
 * مطابق قرارداد بک‌اند است و هیچ فیلد اضافه‌ای فرستاده نمی‌شود. */

/** GET /me/placement — وضعیت دسترسی، پرسش‌های آزمون و آخرین نتیجه. */
export async function getPlacementAccess(runtime: PlatformRuntime): Promise<PlacementAccess> {
  const response = await runtime.request<ApiEnvelope>("/me/placement");
  return parsePlacementAccess(response.data);
}

/** POST /me/placement — ثبت پاسخ‌ها و گرفتن نتیجهٔ سطح. */
export async function submitPlacement(
  runtime: PlatformRuntime,
  answers: PlacementAnswerInput[],
): Promise<PlacementAttempt> {
  const cleanAnswers = answers.filter(
    (answer) =>
      Number.isInteger(answer.questionId) &&
      answer.questionId > 0 &&
      Number.isInteger(answer.choice) &&
      answer.choice >= 0 &&
      answer.choice <= 3,
  );
  const response = await runtime.request<ApiEnvelope>("/me/placement", {
    method: "POST",
    body: JSON.stringify({
      answers: cleanAnswers.map((answer) => ({
        question_id: answer.questionId,
        choice: answer.choice,
      })),
    }),
  });
  const parsed = parsePlacementAttempt(response.data);
  if (!parsed) throw new Error("پاسخ نتیجهٔ آزمون نامعتبر بود.");
  return parsed;
}

/** GET /me/learning-profile — کارنامهٔ یادگیری قرآن‌آموز. */
export async function getLearningProfile(runtime: PlatformRuntime): Promise<LearningProfilePayload> {
  const response = await runtime.request<ApiEnvelope>("/me/learning-profile");
  return parseLearningProfile(response.data);
}

/** PUT /me/learning-profile — ذخیرهٔ اهداف، علاقه‌مندی‌ها و هدف هفتگی.
 * فقط فیلدهای تغییرکرده در بدنه می‌رود (قرارداد: همهٔ فیلدها اختیاری). */
export async function updateLearningProfile(
  runtime: PlatformRuntime,
  patch: LearningProfilePatch,
): Promise<LearningProfilePayload> {
  const body: Record<string, unknown> = {};
  if (patch.goals !== undefined) body.goals = patch.goals;
  if (patch.interests !== undefined) body.interests = patch.interests;
  if (patch.weeklyTargetMinutes !== undefined) {
    body.weekly_target_minutes = patch.weeklyTargetMinutes;
  }
  const response = await runtime.request<ApiEnvelope>("/me/learning-profile", {
    method: "PUT",
    body: JSON.stringify(body),
  });
  return parseLearningProfile(response.data);
}
