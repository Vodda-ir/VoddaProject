# Task 2-b — Vodda Frontend فاز دو — بند ۴: آزمون تعیین سطح + پروفایل یادگیری (learning feature)

Agent: 2-b (learning/placement frontend agent)
Scope: 6 files — 4 new under `features/learning/`, 1 new i18n fragment, 1 minimal entry-card insert in `LearnerProfileScreen.tsx`. Backend untouched, no git commands, no package installs, no build runs.

## Files created

### 1. `frontend/src/universal-app/features/learning/types.ts`
- Contract types for the whole learning area: `PlacementSkill` (recitation/tajweed/memorization/comprehension), `PlacementQuestion`, `SkillScore`, `PlacementAttempt` (level/score/total/percent/skillScores/createdAt), `PlacementAccess` (eligible/nextAllowedAt/questions/lastAttempt), `PlacementAnswerInput`, `LearningProfileInfo`, `LearningProfilePayload` (profile/latestAttempt/history/stats), `LearningProfilePatch`.
- Tolerant parsers in the codebase style (`asRecord/asArray/asInteger/asString/asNumber` from `platform/api`): accept the wire contract's snake_case (`skill_scores`, `created_at`, `next_allowed_at`, `level_source`, `weekly_target_minutes`, `sessions_done`, `total_minutes`, `last_attempt`, `latest_attempt`) with camelCase fallbacks; invalid question rows (id<=0) are dropped; empty option strings filtered.

### 2. `frontend/src/universal-app/features/learning/api.ts`
- Exact contract conformance over `runtime.request<ApiEnvelope>` (BFF `/api/backend/...`, cookies/Bearer handled by the platform runtime — same pattern as `features/sessions/api.ts`):
  - `getPlacementAccess` → GET `/me/placement`
  - `submitPlacement` → POST `/me/placement` body `{ answers: [{ question_id, choice }] }` (choice = 0-based index, clamped 0..3, invalid answers filtered) → parsed `PlacementAttempt`
  - `getLearningProfile` → GET `/me/learning-profile`
  - `updateLearningProfile` → PUT `/me/learning-profile` with ONLY the provided optional fields (`goals` / `interests` / `weekly_target_minutes`).

### 3. `frontend/src/universal-app/features/learning/elements.tsx`
Shared native visuals, built 1:1 from existing app patterns (no new colors):
- `LevelBadge` (size md/lg) — pill with `gradients.hero` + `colors.onOlive` + `shadows.olive` (same language as the instant-session chip); empty/unknown level → neutral sand pill «تعیین نشده».
- `LevelSourceChip` — «بر پایهٔ آزمون تعیین سطح» (olive tones) / «دستی» (sand tones); unknown source hidden.
- `SkillChip` — exact copy of `sessionModeChip` from `LearnerSessionsScreen` (`greenBackground/greenBorder/greenInk`, fontSize 10, fontWeight 800) with per-skill icons (book/mic/headphones/sparkle).
- `SkillScoreRow` — exact copy of the rating-breakdown bar from `LearnerTeacherProfileScreen` (track `height: 8, borderRadius: 999, sand150, overflow hidden`, fill `olive600` with width %) + label + «X از Y پاسخ درست» via `localizedDigits`.
- `CardTitleRow` — icon + `typography.title` heading row (pattern of the multi-factor rating card).
- `levelLabelOf/skillLabelOf` — backend key → Persian display maps (beginner=مبتدی, elementary=بنیادی, intermediate=متوسط, advanced=پیشرفته, expert=خبره).

### 4. `frontend/src/universal-app/features/learning/PlacementTestScreen.tsx`
Props `{ config: UniversalAppConfig }` ("use client", section `vodda-screen`). Phases: `loading | intro | blocked | quiz | result | error`.
- Loads GET `/me/placement` on mount with the stale-generation ref guard (same as LearnerSessionsScreen); `LoadingState` «در حال آماده‌سازی آزمون…», `ErrorState` + retry.
- **intro**: `SectionHeader` «آزمون تعیین سطح»; Card with `IconBadge award` + «سنجش سطح قرآنی شما» + the exact required copy «۱۲ پرسش چهارگزینه‌ای دربارهٔ روخوانی، تجوید، حفظ و مفاهیم قرآن — حدود ۳ دقیقه» + dashed divider + 3 tip rows (checkCircle icons: «پاسخ اشتباه نمرهٔ منفی ندارد», «با تأیید هر پاسخ می‌توانید جلو بروید», «پس از آزمون، سطح شما در پروفایل یادگیری ثبت می‌شود»); primary full-width «شروع آزمون» (play icon) + secondary «بازگشت» (history.back with /profile fallback).
- **blocked** (eligible=false): gold `IconBadge clock` card «فعلاً امکان آزمون مجدد نیست» + «آزمون بعدی از {date} باز می‌شود» with `formatAppDateTime(nextAllowedAt, lang, {withTime:false})` (jalali helper, same as existing screens); embedded last-attempt panel (LevelBadge + «دقت کل: {n}٪» + «X از Y پاسخ درست» + date) + secondary CTA to `/learning`.
- **quiz**: one question per screen — counter «پرسش {a} از {b}» + `SkillChip`; progressbar (aria-valuenow) using the app's bar pattern with `gradients.oliveBtn` fill; Card with prompt + `role="radiogroup"` of 4 selectable option rows (exact selectable-card language of StartWizardScreen TopicList: active → `1.5px olive600` border + `olive50` bg + filled radio circle with check icon; `aria-checked`); answers kept in local `Record<questionId, choice>`; footer grid «قبلی» (secondary, disabled at q1/while submitting) / «بعدی» (disabled until a choice selected) → on last question «پایان آزمون» with `loading={submitting}` (built-in vodda spinner); submit errors shown as danger alert row.
- **result**: `SectionHeader` «نتیجهٔ آزمون» / «سطح شما در پروفایل یادگیری ثبت شد»; big Card with `IconBadge award gold` + `LevelBadge size="lg"` + «دقت کل: {n}٪» heading + «X از Y پاسخ درست»; per-skill `SkillScoreRow` card «عملکرد هر مهارت»; primary «مشاهدهٔ پروفایل یادگیری» → `navigateApp("/learning", config)`, secondary «جستجوی استاد مناسب» → `navigateApp("/search", config)`.
- No mocks anywhere — all states call the real endpoints.

### 5. `frontend/src/universal-app/features/learning/LearningProfileScreen.tsx`
Props `{ config: UniversalAppConfig }`. Loads GET `/me/learning-profile` (stale-guard), full loading/error/empty handling.
- h1 «پروفایل یادگیری» + caption «سطح، اهداف و کارنامهٔ یادگیری شما» (same h1 pattern as LearnerProfileScreen).
- **Header card**: `IconBadge quran gold` + «سطح فعلی» + `LevelBadge` + `LevelSourceChip`; «آخرین آزمون: {date}» caption; CTA «آزمون تعیین سطح» → `/placement`; when latest attempt < 7 days old, cooldown computed client-side from `latest_attempt.created_at` (the learning-profile GET has no next_allowed_at in the contract) → gold hint «آزمون تعیین سطح جدید از {date} فعال می‌شود» + disabled secondary button.
- **Skill bars card** from `latest_attempt.skill_scores` («نتایج آخرین آزمون» + date + SkillScoreRows + «دقت کل» percent row); **no attempt** → Card wrapping `EmptyState` with `IllustrationQalam` «هنوز آزمونی نگرفته‌اید» / «با آزمون تعیین سطح، مسیر یادگیری‌تان دقیق‌تر می‌شود.».
- **Goals card**: multi-select chips (aria-pressed) over the fixed set روخوانی / تجوید / حفظ / فهم و مفاهیم / مصحح‌خوانی / تلاوت (values stored verbatim in backend; chip visual = StartWizardScreen CategoryChips).
- **Interests card**: chip list (gold chip tone) with per-chip «حذف {n}» x-button; `Input` + «افزودن» button (plus icon), Enter adds too; trim + case-insensitive dedupe + duplicate hint «این علاقه‌مندی قبلاً اضافه شده است»; max 10 (`MAX_INTERESTS`) enforced on both controls + «حداکثر ۱۰ علاقه‌مندی می‌توانید اضافه کنید.» hint.
- **Weekly target card**: pill radiogroup over 30/60/120/240/480 rendered as «{n} دقیقه در هفته».
- **Stats card** «کارنامهٔ یادگیری»: two `MetricTile`s («جلسات انجام‌شده», «مجموع دقیقه‌های یادگیری») + «سابقهٔ سطوح» rows (level + jalali date `formatAppDateTime(..., {withTime:false})` + percent).
- **Save**: single in-flow save block appears only when dirty (JSON-diff against server profile); PUT sends only changed fields; success → `showToast(L("پروفایل یادگیری ذخیره شد"))` (same toast pattern as the profile-edit form); failure → danger alert row with `messageOf` fallback.

### 6. `frontend/src/universal-app/i18n/fragments/learning.ts` (NEW)
- `const f: Record<string,string>` + `export default f` — exact format of `session-lifecycle.ts`. ~75 entries; key = exact Persian string rendered by the three touched files (placement intro/quiz/blocked/result, levels, skills, goals, interests, weekly target, stats, save flows, entry card). NOT registered in `phrases.ts` (coordinator wires it) — L() falls back to Persian until then, so nothing breaks.

## File modified

### 7. `frontend/src/universal-app/features/profile/LearnerProfileScreen.tsx` (minimal, additive)
- ONE new visually-native entry card inserted between the teacher-mode button block and the InstaQuran points card: exact copy of the existing teacher-mode entry row structure (full-width `vodda-tappable vodda-enter` button, `olive50` bg, `olive100` border, radius 24, 46px `olive600` icon tile with Icon "quran", bold title + caption subtitle, trailing chevron) — title `L("پروفایل یادگیری و تعیین سطح")`, subtitle `L("سطح، اهداف و کارنامهٔ یادگیری شما")`, onClick `navigateApp("/learning", config)`. No other restructuring; existing imports suffice (L, navigateApp, Icon, typography, colors already imported in this file).

## Verification

- `npm run lint` (eslint . --max-warnings=0) → **exit 0**.
- `npx tsc --noEmit` → **exit 0, zero errors** (verified twice; a transient error in the parallel-owned `features/courses/CourseDetailScreen.tsx` was seen mid-task and resolved by that agent — never touched from here).
- dev.log: no compile errors related to these files (only pre-existing unrelated proxy noise).

## Notes for the coordinator

- Routes `/placement` and `/learning` are NOT wired (per instructions) — wire `<PlacementTestScreen config={config}/>` and `<LearningProfileScreen config={config}/>` in `UniversalApp.tsx` (both are learner-shell screens; plain content sections like other learner screens).
- Register `areaLearning from "./fragments/learning"` in `i18n/phrases.ts` fragments array for English mode.
- Learning-profile cooldown: contract's GET `/me/learning-profile` has no `next_allowed_at`, so the 7-day lock is derived client-side from `latest_attempt.created_at`; POST/GET `/me/placement` still uses the API's `next_allowed_at` verbatim.
- Goal values are persisted as the exact Persian strings («روخوانی» … «تلاوت»), matching what the backend stores/echoes.
