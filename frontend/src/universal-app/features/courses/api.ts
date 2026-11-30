/**
 * لایهٔ API حوزهٔ «دوره‌ها» — الگوی features/sessions/api.ts:
 * مسیرهای نسبی روی BFF (وب: /api/backend با کوکی، نیتیو: دامنهٔ سرور با Bearer)
 * + پارس دفاعی پاسخ و اعتبارسنجی شناسه‌ها. قرارداد عیناً همان قرارداد بک‌اند است.
 */
import {
  asArray,
  asInteger,
  asRecord,
  asString,
  type ApiEnvelope,
} from "../../platform/api";
import type { PlatformRuntime } from "../../platform/types";
import {
  parseCourse,
  parseCourseDetail,
  parseCourseLevel,
  parseMyEnrollment,
  parseTeacherCourse,
  parseTeacherCourseEnrollment,
  type CourseDetail,
  type CourseEnrollment,
  type CourseLevel,
  type CourseSummary,
  type MyCourseEnrollment,
  type TeacherCourse,
  type TeacherCourseDraft,
  type TeacherCourseEnrollment,
} from "./types";

function assertValidCourseId(courseId: number) {
  if (!Number.isInteger(courseId) || courseId <= 0) {
    throw new Error("شناسه دوره نامعتبر است.");
  }
}

type CourseListFilters = {
  category?: string;
  level?: CourseLevel | "";
  teacherId?: number;
};

function buildCoursesQuery(filters: CourseListFilters): string {
  const search = new URLSearchParams();
  const category = filters.category?.trim();
  if (category) search.set("category", category);
  if (filters.level) search.set("level", filters.level);
  if (filters.teacherId && filters.teacherId > 0) {
    search.set("teacher_id", String(filters.teacherId));
  }
  return search.toString();
}

/** GET /courses?category=&level=&teacher_id= — فهرست عمومی دوره‌ها. */
export async function getCourses(
  runtime: PlatformRuntime,
  filters: CourseListFilters = {},
): Promise<CourseSummary[]> {
  const query = buildCoursesQuery(filters);
  const response = await runtime.request<ApiEnvelope<{ courses?: unknown }>>(
    `/courses${query ? `?${query}` : ""}`,
  );
  return asArray(asRecord(response.data)?.courses)
    .map(parseCourse)
    .filter((course): course is CourseSummary => course !== null);
}

/** GET /courses/:id — جزئیات دوره با درس‌ها و ثبت‌نام کاربر فعلی. */
export async function getCourseDetail(
  runtime: PlatformRuntime,
  courseId: number,
): Promise<CourseDetail> {
  assertValidCourseId(courseId);
  const response = await runtime.request<ApiEnvelope<unknown>>(`/courses/${courseId}`);
  const detail = parseCourseDetail(response.data);
  if (!detail) throw new Error("اطلاعات دوره دریافت نشد.");
  return detail;
}

/** POST /courses/:id/enroll — ثبت‌نام قرآن‌آموز در دوره. */
export async function enrollInCourse(
  runtime: PlatformRuntime,
  courseId: number,
): Promise<CourseEnrollment & { courseId: number }> {
  assertValidCourseId(courseId);
  const response = await runtime.request<ApiEnvelope<unknown>>(
    `/courses/${courseId}/enroll`,
    { method: "POST" },
  );
  const enrollment = parseEnrollmentOf(response.data);
  return { courseId, ...enrollment };
}

/** DELETE /courses/:id/enroll — خروج از دوره. */
export async function leaveCourse(runtime: PlatformRuntime, courseId: number) {
  assertValidCourseId(courseId);
  return runtime.request<ApiEnvelope<unknown>>(`/courses/${courseId}/enroll`, {
    method: "DELETE",
  });
}

/** PUT /courses/:id/enrollments/progress {lesson_id, done} — ثبت پیشرفت درس. */
export async function updateLessonProgress(
  runtime: PlatformRuntime,
  courseId: number,
  lessonId: number,
  done: boolean,
): Promise<CourseEnrollment> {
  assertValidCourseId(courseId);
  if (!Number.isInteger(lessonId) || lessonId <= 0) {
    throw new Error("شناسه درس نامعتبر است.");
  }
  const response = await runtime.request<ApiEnvelope<unknown>>(
    `/courses/${courseId}/enrollments/progress`,
    {
      method: "PUT",
      body: JSON.stringify({ lesson_id: lessonId, done }),
    },
  );
  return parseEnrollmentOf(response.data);
}

/** GET /me/enrollments — دوره‌های من (سنتز پیشرفت یادگیرنده). */
export async function getMyEnrollments(
  runtime: PlatformRuntime,
): Promise<MyCourseEnrollment[]> {
  const response = await runtime.request<ApiEnvelope<{ enrollments?: unknown }>>(
    "/me/enrollments",
  );
  return asArray(asRecord(response.data)?.enrollments)
    .map(parseMyEnrollment)
    .filter((row): row is MyCourseEnrollment => row !== null);
}

/** GET /t/courses — دوره‌های استاد فعلی (با درس‌ها). */
export async function getTeacherCourses(runtime: PlatformRuntime): Promise<TeacherCourse[]> {
  const response = await runtime.request<ApiEnvelope<{ courses?: unknown }>>("/t/courses");
  return asArray(asRecord(response.data)?.courses)
    .map(parseTeacherCourse)
    .filter((course): course is TeacherCourse => course !== null);
}

/** POST /t/courses — ساخت دورهٔ جدید با کل آرایهٔ درس‌ها. */
export async function createTeacherCourse(
  runtime: PlatformRuntime,
  draft: TeacherCourseDraft,
): Promise<TeacherCourse> {
  const response = await runtime.request<ApiEnvelope<unknown>>("/t/courses", {
    method: "POST",
    body: JSON.stringify(draft),
  });
  const course = parseTeacherCourse(asRecord(response.data)?.course ?? response.data);
  if (!course) throw new Error("ثبت دوره انجام نشد.");
  return course;
}

/** PUT /t/courses/:id — ویرایش دوره با کل آرایهٔ درس‌ها. */
export async function updateTeacherCourse(
  runtime: PlatformRuntime,
  courseId: number,
  draft: TeacherCourseDraft,
): Promise<TeacherCourse> {
  assertValidCourseId(courseId);
  const response = await runtime.request<ApiEnvelope<unknown>>(`/t/courses/${courseId}`, {
    method: "PUT",
    body: JSON.stringify(draft),
  });
  const course = parseTeacherCourse(asRecord(response.data)?.course ?? response.data);
  if (!course) throw new Error("ذخیرهٔ دوره انجام نشد.");
  return course;
}

/** DELETE /t/courses/:id — حذف دوره. */
export async function deleteTeacherCourse(runtime: PlatformRuntime, courseId: number) {
  assertValidCourseId(courseId);
  return runtime.request<ApiEnvelope<unknown>>(`/t/courses/${courseId}`, {
    method: "DELETE",
  });
}

/** GET /t/courses/:id/enrollments — یادگیرندگان دوره از دید استاد. */
export async function getTeacherCourseEnrollments(
  runtime: PlatformRuntime,
  courseId: number,
): Promise<TeacherCourseEnrollment[]> {
  assertValidCourseId(courseId);
  const response = await runtime.request<ApiEnvelope<{ enrollments?: unknown }>>(
    `/t/courses/${courseId}/enrollments`,
  );
  return asArray(asRecord(response.data)?.enrollments)
    .map(parseTeacherCourseEnrollment)
    .filter((row): row is TeacherCourseEnrollment => row !== null);
}

/** دستهٔ رسمی کاتالوگ — همان منبعی که خدمات اساتید از آن می‌خواند (GET /catalog/services). */
export async function getCourseCategories(runtime: PlatformRuntime): Promise<string[]> {
  const response = await runtime.request<ApiEnvelope<unknown>>("/catalog/services");
  const categories: string[] = [];
  for (const group of asArray(asRecord(response.data)?.categories)) {
    const category = asString(asRecord(group)?.category).trim();
    if (category) categories.push(category);
  }
  return Array.from(new Set(categories));
}

/** سطح دوره به کلید API — برای چیپ‌های فیلتر. */
export function levelKeyOf(value: string): CourseLevel | "" {
  const raw = asString(value).trim();
  if (!raw) return "";
  return parseCourseLevel(raw);
}

function parseEnrollmentOf(value: unknown): CourseEnrollment {
  const row = asRecord(value);
  const enrollmentRow = asRecord(row?.enrollment);
  if (!enrollmentRow) {
    return { completedLessonIds: [], completedLessons: 0, percent: 0 };
  }
  return {
    completedLessonIds: asArray(enrollmentRow.completed_lesson_ids)
      .map((id) => asInteger(id))
      .filter((id) => id > 0),
    completedLessons: asInteger(enrollmentRow.completed_lessons),
    percent: Math.max(0, Math.min(100, asInteger(enrollmentRow.percent))),
  };
}
