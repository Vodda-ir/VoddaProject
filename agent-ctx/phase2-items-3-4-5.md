# فاز دو — بندهای ۳، ۴، ۵ (رکورد کار)

وضعیت: **کامل، صحت‌سنجی‌شده، کامیت محلی (بدون push)** — در انتظار تأیید کاربر برای دیپلوی.

## بند ۴ — آزمون تعیین سطح + پروفایل یادگیری
- بک‌اند: `domain/learning.go`، `usecase/learning.go`، `delivery/http/learning_handler.go`، `repository/learning_repo.go`، seed بستهٔ ۱۲ سؤالی (`seed/placement.go` — idempotent).
- مسیرها: `GET/POST /me/placement`، `GET/PUT /me/learning-profile`. نگاشت سطح: ≥۸۵ خبره / ≥۷۰ پیشرفته / ≥۵۵ متوسط / ≥۴۰ بنیادی / مبتدی. بازهٔ آزمون مجدد: ۷ روز.
- فرانت: `features/learning/` (PlacementTestScreen با جریان معرفی→سؤال→نتیجه؛ LearningProfileScreen کارنامه با اهداف/علایق/هدف هفتگی/تاریخچه) + فرگمنت `i18n/fragments/learning.ts`.
- ورودی: کارت «پروفایل یادگیری و تعیین سطح» در LearnerProfileScreen → `/app/placement` و `/app/learning`.

## بند ۳ — ساختار دوره
- بک‌اند: `domain/course.go`، `usecase/course.go`، `delivery/http/course_handler.go`، `repository/course_repo.go`. قاعدهٔ انتشار فقط برای استاد تأییدشده؛ ثبت‌نام idempotent؛ تیک درس + CompletedAt در ۱۰۰٪.
- مسیرها: عمومی `GET /courses`، `GET /courses/:id`؛ قرآن‌آموز `POST/DELETE /courses/:id/enroll`، `PUT /courses/:id/enrollments/progress`، `GET /me/enrollments`؛ استاد `GET/POST /t/courses`، `PUT/DELETE /t/courses/:id`، `GET /t/courses/:id/enrollments`.
- فرانت: `features/courses/` (CoursesBrowseScreen دوتب، CourseDetailScreen چک‌لیست پیشرفت، TeacherCoursesScreen ویرایشگر درس‌نامه + دید شرکت‌کنندگان) + فرگمنت `courses.ts`.
- ورودی‌ها: کارت «دوره‌های من» در داشبورد استاد؛ مسیرها `/app/courses`، `/app/course/:id`، `/app/t/courses`.

## بند ۵ — پروفایل استاد نسخهٔ ۲
- بک‌اند: فیلدهای جدید Teacher (education, certificates, experience_years, languages, intro_video_url, teaching_style) + `Normalize` + پذیرش در UpdateMine/BecomeTeacher + `stats` محاسباتی در `GET /teachers/:id` (میانگین سه عامل با NULLIF، member_since، نرخ تکمیل).
- فرانت: ۶ بخش جدید شرطی در LearnerTeacherProfileScreen (معرفی ویدئویی با گارد https، تحصیلات و مدارک، سابقه، زبان‌ها، سبک تدریس، آمار و اعتبار) + فیلدهای جدید در فرم ویرایش استاد + فرگمنت `teacher-v2.ts`.

## سیم‌کشی مشترک (هماهنگ‌کننده)
- `router.ts`: مسیرهای placement/learning/courses (استاتیک) + course (داینامیک `/course/:id`) + teacher-courses.
- `UniversalApp.tsx`: importها، routeTitleKeys، teacherRoutes، نقشهٔ مسیرها.
- `i18n/index.ts`: کلیدهای عنوان. `i18n/phrases.ts`: ثبت سه فرگمنت.
- `ui/shells.tsx`: فقط استثنای «course» در StaticTabTarget (یک خط، بدون تغییر بصری).

## پیش‌نمایش (فقط سندباکس)
- `preview-mock.ts`: mock بند ۳/۴/۵ (بانک ۱۲ سؤال، دوره‌های نمونه، ثبت‌نام/پیشرفت in-memory، فیلدهای v2 استاد + stats) — پشت همان گارد VODDA_PREVIEW_MOCK؛ تولید بی‌تأثیر.
- `public/videos/mock-intro.mp4`: کلیپ نمونهٔ ۹KB برای بخش ویدئو در mock.

## صحت‌سنجی
- `gofmt -l` = ۰ | `go vet` ۰ | `go build` ۰ | `go test -short` ok
- `npm run lint` ۰ (--max-warnings=0) | `npx tsc --noEmit` ۰
- اسکرین‌شات‌های تم: /tmp/f2-placement-intro.png، f2-placement-quiz.png، f2-learning.png، f2-courses.png، f2-course-detail.png، f2-course-enrolled.png (ثبت‌نام+پیشرفت ۸٪+تیک)، f2-teacher-v2b.png، f2-t-courses.png، f2-profile-entry.png
- تعامل آزمایش‌شده در مرورگر: شروع آزمون→جریان سؤال؛ ثبت‌نام دوره→CTA «ادامهٔ یادگیری»→تیک درس→نوار پیشرفت؛ کارت ورودی پروفایل.
