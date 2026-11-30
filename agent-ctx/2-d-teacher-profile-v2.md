# Task 2-d — Vodda Frontend فاز دو — بند ۵: پروفایل استاد نسخهٔ ۲ (work record)

## Scope
Upgraded public teacher profile + teacher edit screen with v2 fields. Worked ONLY inside
`frontend/src/universal-app/`, touched only owned files.

## Files created/modified
1. **NEW** `src/universal-app/i18n/fragments/teacher-v2.ts` — fa→en fragment (session-lifecycle format, `const f: Record<string,string>` + `export default f`). NOT registered in phrases.ts (coordinator wires it).
2. `src/universal-app/features/teachers/types.ts` — added `TeacherProfileStats` type; `Teacher` gained `education, certificates, experienceYears, languages, introVideoUrl, teachingStyle, profileStats?`. `parseTeacher` parses `education, certificates, experience_years, languages, intro_video_url, teaching_style, stats{factor_averages, member_since, completion_rate}` — all defaulted so old payloads never crash (profileStats stays undefined when `stats` absent).
3. `src/universal-app/features/teachers/LearnerTeacherProfileScreen.tsx` — public profile. 6 new conditional sections inserted between «دربارهٔ استاد» and «خدمات تأییدشده»:
   - معرفی ویدئویی (Card + native `<video controls preload="metadata" playsInline>`, only for https URLs, 16:9, sand100 fallback background)
   - تحصیلات و مدارک (text + gold certificate chips = exact BioBlocks "meta" chip style)
   - سابقهٔ تدریس (existing stat-row tile pattern: «۱۲ / سال سابقهٔ تدریس», only if years > 0)
   - زبان‌ها (olive chips = exact BioBlocks chips style; fa/ar/en/ur mapped, other codes as-is)
   - سبک تدریس (text Card, only if non-empty)
   - آمار و اعتبار (existing stat-row tile pattern: کیفیت آموزش / رعایت وقت / تعامل و برخورد from stats.factor_averages with ReviewFactorStars labels, نرخ تکمیل جلسات «۹۲٪» if > 0, «عضویت از» jalali date via formatAppDate/formatAppDateTime with createdAt fallback). Empty data ⇒ section hidden, never empty boxes.
4. `src/universal-app/features/teacher/TeacherProfileScreen.tsx` — edit screen. Local `TeacherProfile`/`TeacherForm`/`parseTeacher`/`toForm` extended with the 6 new fields; `validate()` gained: education ≤255, certificates ≤20×50, experience integer 0..70, intro URL must match `https://` (+≤500), teaching_style ≤500. `saveProfile` PUT `/teacher/me` payload extended with `education, certificates, experience_years, languages, intro_video_url, teaching_style` (same "send only filled fields" convention; loading/toast/error flow untouched). New form fields in the existing Sheet between مهارت‌ها and تعرفه‌ها, copying existing components: `Input` (تحصیلات, مدارک و افتخارات comma-separated like skills, سابقهٔ تدریس with `digitsOnly(value,2)` + inputMode numeric, ویدئوی معرفی with https hint), multi-select toggle chips (زبان‌ها fa/ar/en/ur, aria-pressed, olive selected style), bio-style `vodda-textarea` for سبک تدریس with `{n}/۵۰۰` counter.

## API files identified
- Public teacher detail: consumed via `features/teachers/api.ts` → `getTeacherDetail()` → `runtime.request('/teachers/:id')` (path unchanged); types parsed in `features/teachers/types.ts` (extended).
- Teacher update: PUT `/teacher/me` called inline in `TeacherProfileScreen.tsx` (no separate teacher/api.ts exists); payload extended there.

## Verification
- `npm run lint` → exit 0 (`eslint . --max-warnings=0` clean).
- `npx tsc --noEmit` → 0 errors in all files I own. Remaining 4 errors are in parallel agents' in-flight files (NOT mine, forbidden to me): `features/learning/types.ts` ×3 (expects 2-arg `asNumber` — platform/api.ts not mine), `features/courses/CourseDetailScreen.tsx` ×1 (missing Avatar import, mid-edit).
- No Teacher-literal constructors break (verified all consumers import type only; `as Teacher[]` casts remain legal).
- No git commands, no package installs, no build run. Forbidden files untouched (router.ts, UniversalApp.tsx, i18n/phrases.ts, i18n/index.ts, ui/**, globals.css, tailwind config, package.json, features/learning/**, features/courses/**, TeacherDashboardScreen, features/profile/**, backend).
