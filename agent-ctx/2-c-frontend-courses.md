# Task 2-c — Vodda Frontend فاز دو — بند ۳: ساختار دوره (Courses screens)

Agent: 2-c (frontend, features/courses)
Scope: 6 new files + 1 new i18n fragment + 1 additive entry card. No git commands, no package installs, no `next build`.

## Files created (all under frontend/)

1. `src/universal-app/features/courses/types.ts`
   - Contract types: `CourseLevel` (+ `COURSE_LEVELS` fa labels مبتدی/متوسط/پیشرفته), `CourseTeacher`, `CourseSummary`, `CourseLesson`, `CourseTeacherFull`, `CourseEnrollment`, `CourseDetail`, `MyCourseEnrollment`, `TeacherCourse`, `TeacherCourseDraft`, `TeacherCourseEnrollment`.
   - Defensive parsers (asRecord/asArray/asInteger/asString from platform/api): `parseCourse`, `parseCourseLessons` (sorts by sort_order), `parseEnrollment`, `parseCourseDetail`, `parseMyEnrollment`, `parseTeacherCourse`, `parseTeacherCourseEnrollment`, `parseCourseLevel`, `courseLevelLabel`.

2. `src/universal-app/features/courses/api.ts`
   - BFF pattern copied from `features/sessions/api.ts` + `features/teacher/TeacherServicesScreen.tsx` (relative `runtime.request<ApiEnvelope>` paths → web base `/api/backend`, cookie credentials; native uses server domain + Bearer).
   - Endpoints exactly per contract:
     - `GET /courses?category=&level=&teacher_id=` → `getCourses`
     - `GET /courses/:id` → `getCourseDetail`
     - `POST /courses/:id/enroll` → `enrollInCourse` (returns `{courseId} & CourseEnrollment`)
     - `DELETE /courses/:id/enroll` → `leaveCourse`
     - `PUT /courses/:id/enrollments/progress {lesson_id, done}` → `updateLessonProgress`
     - `GET /me/enrollments` → `getMyEnrollments`
     - `GET /t/courses` → `getTeacherCourses`
     - `POST /t/courses` → `createTeacherCourse` (body `{title, description, category, level, published, lessons:[{title,description,duration_minutes}]}`)
     - `PUT /t/courses/:id` → `updateTeacherCourse` (same body)
     - `DELETE /t/courses/:id` → `deleteTeacherCourse`
     - `GET /t/courses/:id/enrollments` → `getTeacherCourseEnrollments`
   - `getCourseCategories` reuses the exact official catalog source used elsewhere: `GET /catalog/services` → `data.categories[].category` (same call TeacherServicesScreen/dispatch make), deduped.
   - Server error messages (409/400 teacher-not-approved etc.) surface verbatim through `PlatformHttpError.message` → `messageOf()`.

3. `src/universal-app/features/courses/shared.tsx`
   - `CategoryChip` (sand chipStyle like TeacherDispatchScreen chips), `LevelChip` (success/gold/clay tones = StatusPill token family), `PublishedBadge` (منتشرشده olive / پیش‌نویس gold, StatusPill visual), `ProgressBar` (exact role=progressbar + gradient-fill pattern of the teacher-dashboard CompletionChecklist), `RatingStars` (verbatim copy of LearnerTeacherProfileScreen star pattern: 5× `Icon name="star" fill` gold, ltr, aria «امتیاز {n} از ۵»), `lessonsLabel` («۷ از ۱۲ درس»), `minutesLabel` («۴۵ دقیقه»), `percentLabel` («۸۳٪»).

4. `src/universal-app/features/courses/CoursesBrowseScreen.tsx` — props `{config: UniversalAppConfig}`
   - Two tabs «همهٔ دوره‌ها» / «دوره‌های من» in the exact TeacherDispatchScreen tab visual language (2-col grid, 1.4px border, radius 14, selected olive600 + icon, aria-pressed).
   - Browse tab: horizontally scrollable category filter chips (from official catalog) + level chips (مبتدی/متوسط/پیشرفته, quickChipStyle of TeacherServicesScreen); course cards: title, CategoryChip+LevelChip, teacher line (Avatar + name + TierBadge + rating), «۱۲ درس · n شرکت‌کننده» sand strip, CTA «مشاهده» → `navigateApp("/course/{id}", config)`. Loading/ErrorState(retry)/EmptyState(IllustrationQalam) states; generation-guarded loads.
   - Mine tab: `GET /me/enrollments` rows with ProgressBar, «۷ از ۱۲ درس» + «۸۳٪», finished pill «تکمیل شد» (gold tone), CTA «ادامهٔ یادگیری»/«مرور دوره» → `/course/{id}`; empty state «هنوز در دوره‌ای شرکت نکرده‌اید» with «دیدن دوره‌ها» action switching tab.

5. `src/universal-app/features/courses/CourseDetailScreen.tsx` — props `{courseId: string, config: UniversalAppConfig}`
   - Header: title (typography.heading), CategoryChip/LevelChip, unpublished info pill, description, «n درس · n شرکت‌کننده».
   - Teacher card: Avatar(tier ring) + name + TierBadge + level/city caption + RatingStars + numeric rating (LearnerTeacherProfileScreen pattern).
   - Sticky progress bar directly under header when enrolled (`position: sticky`): «۸۳٪ — ۱۰ از ۱۲ درس» + ProgressBar.
   - Lesson checklist: ordered rows with number badge, title, description, «۴۵ دقیقه»; enrolled rows are toggle buttons (aria-pressed) doing optimistic `PUT /courses/:id/enrollments/progress` with revert-on-error + info toast; per-lesson spinner; gold highlight flash.
   - CTA zone: not enrolled → primary «شرکت در دوره» (POST enroll, success switches to enrolled + toast; disabled + note if unpublished); enrolled → «ادامهٔ یادگیری» scrolls to first incomplete lesson (scrollIntoView + flash); teacher-of-course detected via `runtime.restoreSession()` id match → info note + «مدیریت دوره» → `/t/courses`.
   - Leave: subtle danger text «خروج از دوره» + confirm Dialog (same pattern as session-cancel dialog in LearnerSessionsScreen) → DELETE enroll → enrollment cleared.
   - Loading / ErrorState(retry) / invalid-id states.

6. `src/universal-app/features/courses/TeacherCoursesScreen.tsx` — props `{config: UniversalAppConfig}`
   - List of own courses (`GET /t/courses`): title + PublishedBadge («منتشرشده»/«پیش‌نویس»), CategoryChip+LevelChip, «n درس · n شرکت‌کننده», «ویرایش» + «دیدن شرکت‌کنندگان» (secondary buttons) + subtle danger «حذف دوره» with confirm Dialog (pattern of حذف خدمت in TeacherServicesScreen).
   - Course editor inside Dialog (TeacherServicesScreen edit UX exactly): title input, description textarea, category MenuSelect (searchable, fed by `getCourseCategories` — the same official catalog list), level quick-chips, published role="switch" toggle (switch visual copied from online-service editor; server 409/400 message shown verbatim via `formError`), ordered lessons editor rows (title input, description textarea, duration presets ۱۵/۳۰/۴۵/۶۰/۹۰ + numeric input, move up/down chevrons, remove trash, dashed «افزودن درس» row), «ذخیره» → POST create / PUT update with the full lessons array; toasts «دورهٔ جدید ساخته شد»/«دوره ذخیره شد».
   - Enrollees view: bottom Sheet (title «شرکت‌کنندگان «{title}»») listing learners (Avatar + name) with percent + «۷ از ۱۲ درس» + ProgressBar; tap expands read-only per-lesson checkmarks matched against course lessons; explicit read-only note (teacher toggling NOT in v1 per contract); empty/error states.

7. `src/universal-app/i18n/fragments/courses.ts` (NEW — NOT registered in phrases.ts)
   - `const f: Record<string,string> = {}` + `f["..."]` assignments, `export default f` — identical format to `session-lifecycle.ts`. Keys = exact Persian literals used via `L()` in the three screens + shared helpers + api error strings; ~110 keys. Automated cross-check confirms 0 missing keys, 0 duplicate keys.

## File modified

8. `src/universal-app/features/teacher/TeacherDashboardScreen.tsx` — ONE additive change only: a full-width entry card inserted after the «مدیریت سریع» section, visually identical to the sibling «فراخوان‌ها»/«داوری چالش‌ها» entry cards (42×42 rounded icon square olive100/olive700 with Icon "book", strong 14/800 title «دوره‌های من», 11.5 subtitle «ساخت درس‌نامه و پیگیری یادگیرندگان», trailing chevronL, radius 20, `shadows.sm`, `vodda-tappable vodda-enter`) navigating via `navigateApp("/t/courses", config)` — the same call pattern as sibling entries. No other line of the file touched.

## Route wiring (NOT done here, per instructions)
- `/courses` → `CoursesBrowseScreen`, `/course/:id` → `CourseDetailScreen`, `/t/courses` → `TeacherCoursesScreen` are left to the coordinator (router.ts / UniversalApp.tsx untouched). Fragment registration in phrases.ts also left to coordinator.

## Verification
- `npx tsc --noEmit` → exit 0, no output.
- `npm run lint` (`eslint . --max-warnings=0`) → exit 0, no warnings/errors.
- Dev log: no compile errors related to courses files.
- No git commands run; no packages installed; no `next build`.

## Forbidden files — confirmed untouched
`router.ts`, `UniversalApp.tsx`, `i18n/phrases.ts`, `i18n/index.ts`, `ui/**` (read-only usage), `globals.css`, tailwind config, `package.json`, `features/learning/**`, `features/teachers/**` (TierBadge imported read-only), `features/teacher/TeacherProfileScreen.tsx`, `features/profile/**`.

## Theme-preservation notes
- Only existing theme tokens used: colors (olive/sand/success/gold/clay/danger/info/green family + onOlive), radii, shadows, spacing, typography — no new colors, no blue/indigo, no new frameworks.
- Primitives/patterns reused: Button, Card, Dialog, Sheet, EmptyState, ErrorState, LoadingState, SectionHeader, Avatar, Icon, MenuSelect, showToast, messageOf, localizedDigits/digitsOnly, IllustrationQalam, TierBadge, avatarSrc/uploadsOriginOf.
