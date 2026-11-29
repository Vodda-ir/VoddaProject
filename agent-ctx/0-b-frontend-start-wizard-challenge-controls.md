# Task 0-b — Phase 0: «مسیر شروع» in-app wizard + challenge publishing controls (visibility / report / redaction)

Agent: 0-b (frontend universal-app agent)
Scope: universal app only (`frontend/src/universal-app/`). Backend (Task 0-c) and web landing untouched.

## Files added

1. `frontend/src/universal-app/features/start/StartWizardScreen.tsx`
   - New 3-step wizard screen on one route:
     - Step 1 «هدف»: two big option cards — «می‌خواهم قرآن یاد بگیرم» (icon `quran`) / «می‌خواهم تدریس کنم» (icon `award`); tap selects (highlight + aria radiogroup) and advances.
     - Step 2 «دسته»: horizontal-wrapped chip grid of catalog categories from `getCatalog` (which has its own 5-min module cache; wizard also keeps state). Each chip shows category name + `{n} موضوع` count.
     - Step 3 «موضوع»: list of the chosen category's services (title + 1-line description) with a client-side `includes` filter input («جستجوی موضوع…»), EmptyState when no match.
   - Stepper header: progress dots (current = wide olive pill), «قدم {n} از ۳» label, step labels هدف/دسته/موضوع with check marks on done steps, and an in-screen circular back button (step 3→2, 2→1; step 1 relies on the shell header's history back).
   - Final CTA (enabled once goal+category+topic chosen):
     - learn branch: «مشاهدهٔ اساتید این خدمت» → `navigateApp("/category?name=<category>&topic=<serviceId>")` (deep-link, see CategoryScreen change).
     - teach branch: «ثبت‌نام تدریس در وُدّا» → `window.location.assign("/panel/teacher/register")` — the existing teacher-registration entry (web panel form; same cross-shell navigation pattern LearnerProfileScreen uses for external rows).
   - Catalog failure → error card with retry (reloadKey); loading via LoadingState; all styles use ui tokens (colors/gradients/radii/shadows/spacing/typography), `vodda-tappable`, min touch target 44px, no fixed widths beyond `minmax(0,1fr)` guards.

2. `frontend/src/universal-app/i18n/fragments/start.ts`
   - New fragment, 35 fa→en keys, registered in `i18n/phrases.ts` between sessions-booking and teacher-panel (challenge stays last so its overrides keep priority).

## Files changed

3. `frontend/src/universal-app/router.ts`
   - Added `"start"` to `AppRouteName` and `start: "/start"` to `appRoutePaths` (static route, same registration pattern as search/category).

4. `frontend/src/universal-app/UniversalApp.tsx`
   - Import `StartWizardScreen`; `routeTitleKeys.start = "start_title"`; render branch `route.name === "start"` in `UniversalAppShellContent` (learner shell picks it up automatically; not a tab route so ShellHeader renders title + history-back).

5. `frontend/src/universal-app/i18n/index.ts`
   - New dictionary key `start_title` («مسیر شروع» / "Get started") used by routeTitleKeys.

6. `frontend/src/universal-app/i18n/phrases.ts`
   - Imported + registered `areaStart` fragment.

7. `frontend/src/universal-app/i18n/fragments/challenge.ts`
   - +29 fa→en keys: visibility block («سطح نمایش اثر», «انتشار عمومی اثر», «فقط داوری و مدیریت», «انتشار عمومی», «فقط داوری», «اثر خصوصی — فقط داوری», one-line help, «سطح نمایش اثر شما: {state}», «تغییر سطح نمایش», success/failure toasts, deadline note) and report block («گزارش», «گزارش شد», «گزارش تخلف», «گزارش تخلف اثرِ «{name}»», «علت گزارش», 5 reasons «نامرتبط با موضوع / توهین یا محتوای نامناسب / نقض کپی‌رایت / نقض حریم خصوصی / سایر», «توضیح (اختیاری)», note placeholder, «ارسال گزارش», «گزارش شما ثبت شد», failure msg, «بستن»).

8. `frontend/src/universal-app/features/challenge/api.ts`
   - New types `SubmissionVisibility` (`"public" | "judges_only"`) and `SubmissionReportReason` (`unrelated | offensive | copyright | privacy | other`).
   - `ParticipantData`, `SubmissionViewData`, `RankRowData` gained `visibility`, parsed tolerantly via `visibilityOf()` (unknown/absent → `"public"` so an old backend can never break parsing).
   - `submitChallenge` accepts optional `visibility`; appended to the FormData **only when `judges_only`** so the default flow stays byte-compatible with the current backend (multipart handler ignores extra form fields; JSON DisallowUnknownFields not involved).
   - New `updateSubmissionVisibility(runtime, id, visibility)` → `PUT /challenges/:id/submission/visibility` body `{visibility}`.
   - New `reportSubmission(runtime, id, participantId, reason, note?)` → `POST /challenges/:id/submissions/:pid/report`; `note` omitted when empty.

9. `frontend/src/universal-app/features/challenge/ChallengeDetailScreen.tsx`
   - Submission editor (active phase): new «سطح نمایش اثر» block before the submit button — `VisibilitySelector` radiogroup with two options (megaphone/shield icons, min-height 56) + one-line help text; choice persisted into the participate call.
   - «اثر من» area: when a submission exists, a compact row shows current state (`سطح نمایش اثر شما: انتشار عمومی/فقط داوری`) + «تغییر سطح نمایش» button (44px) opening a Sheet with the same selector, deadline note, inline error area and a confirm button → `updateSubmissionVisibility`; success updates `detail.myParticipant.visibility` locally + success toast; failures (404/400 from pre-0-c backend) surface as the existing `messageOf`-based inline alert inside the sheet — no crash, no layout break.
   - `SubmissionRow` (voting list): renders `RedactedEntryBadge` («اثر خصوصی — فقط داوری», compact shield pill) **instead of** text/audio when `visibility === "judges_only"` and both text+audio are empty; for other participants a subtle footer text-button «گزارش» (44px, muted) opens `ReportSheet`; after a successful report the button becomes disabled «گزارش شد» (per-participant local rate-limit via `reportedIds` Set).
   - `ReportSheet`: 5 reason radio rows + optional note textarea (max 500) + submit; success → toast «گزارش شما ثبت شد», sheet closes; error → inline alert via `messageOf` fallback «گزارش تخلف انجام نشد.».
   - `RankingRow` (کارنامه): compact «اثر خصوصی — فقط داوری» badge next to the name when `row.visibility === "judges_only"`.

10. `frontend/src/universal-app/features/home/LearnerHomeScreen.tsx`
    - Prominent gold entry card inserted at the very top of the home content (immediately after the greeting header, before the Monafeseh banner), matching the established gold-card language (gradients.gold, goldInk token, IconBadge-style sparkle tile, 44px+ target): «شروع یادگیری در ۳ قدم» → `navigateAppRoute("start", config)`.

11. `frontend/src/universal-app/features/categories/CategoryScreen.tsx`
    - Header gains a «راهنمای شروع» gold chip button (44px) → start route.
    - Deep-link support: reads `?topic=<serviceId>` (alongside existing `?name=`); on catalog load, if the topic id exists in the matched category it preselects `activeTopicId` — this is the wizard's landing mechanism (CategoryScreen already filtered teachers by the active topic; no new state mechanism invented).

## i18n totals
- `fragments/start.ts`: 35 fa/en pairs (new).
- `fragments/challenge.ts`: +29 fa/en pairs.
- `i18n/index.ts`: 1 new key (`start_title`) in fa + en.
- Total ≈ 65 new bilingual pairs; every user-visible string in new UI goes through `L()` / `t()`.

## Screen registration approach
- Followed the existing pattern exactly: static route in `router.ts` (`AppRouteName` union + `appRoutePaths`), title mapping in `UniversalApp.tsx` `routeTitleKeys` (needs a `TranslationKey`, hence `start_title`), and a conditional render branch in `UniversalAppShellContent`. No changes needed in shells.tsx (start is not a bottom-nav tab; ShellHeader auto-renders for non-tab routes).

## Backend contract assumptions softened for resilience (0-c not deployed yet)
1. `visibility` is sent on submission **only when `judges_only`** — default/public flow unchanged, so the current backend (multipart, no JSON strictness on this path) cannot reject a submission.
2. `updateSubmissionVisibility` / `reportSubmission` failures (404/400 today) render the screens' existing error pattern (`messageOf` fallback → inline alert in the respective sheet); no toasts on error, success toasts only on confirmed success.
3. `visibility` on participant/submission/rank rows is parsed tolerantly and defaults to `"public"` when the field is missing.
4. Redaction badge logic is defensive: badge only when `judges_only` AND text+audio both empty — an old backend (never redacting) can never show the badge; a new backend that sends visibility without redaction still renders content normally.
5. Teacher-registration CTA uses the existing web-panel path `/panel/teacher/register` via `window.location.assign` (the app has no in-app teacher-registration route; LearnerProfileScreen already uses this cross-shell pattern).

## Verification
- `cd frontend && bun run lint` (eslint . --max-warnings=0): PASS, zero warnings/errors (fixed one self-inflicted error: removed an inline `react-hooks/exhaustive-deps` disable comment — that rule isn't registered in this repo's eslint config).
- `npx tsc --noEmit` (frontend): PASS, exit 0, no output.
- Dev server not run per task instructions; backend Go files and web landing files untouched.

## Notes for the next agent (0-c contract)
- Report reasons/visibility values are exactly `unrelated | offensive | copyright | privacy | other` and `public | judges_only`; submission multipart carries optional `visibility` field only for `judges_only`.
- PUT visibility expects `{ visibility }` JSON; POST report expects `{ reason, note? }`.
- Participants/submissions/results rows are expected to include `visibility`; frontend tolerates its absence.
