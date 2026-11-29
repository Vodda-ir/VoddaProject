/**
 * انواع و پارسرهای حوزهٔ «دوره‌ها» (فاز ۲ — بند ۳).
 * قرارداد API دقیقاً همان است که بک‌اند می‌سازد؛ همهٔ پاسخ‌ها با asRecord/asArray
 * دفاعی پارس می‌شوند تا پاسخ ناقص هرگز اپ را نگذارد.
 */
import { asArray, asInteger, asNumber, asRecord, asString } from "../../platform/api";

export type CourseLevel = "beginner" | "intermediate" | "advanced";

export const COURSE_LEVELS: ReadonlyArray<{ key: CourseLevel; label: string }> = [
  { key: "beginner", label: "مبتدی" },
  { key: "intermediate", label: "متوسط" },
  { key: "advanced", label: "پیشرفته" },
];

export function courseLevelLabel(level: string): string {
  return COURSE_LEVELS.find((item) => item.key === level)?.label ?? level;
}

export function parseCourseLevel(value: unknown): CourseLevel {
  const raw = asString(value);
  return raw === "intermediate" || raw === "advanced" ? raw : "beginner";
}

/** استاد خلاصهٔ روی کارت دوره (GET /courses و GET /courses/:id). */
export type CourseTeacher = {
  id: number;
  name: string;
  avatarUrl: string;
  tier: string;
  rating: number;
};

export type CourseSummary = {
  id: number;
  title: string;
  description: string;
  category: string;
  level: CourseLevel;
  published: boolean;
  price: number;
  lessonsCount: number;
  enrolledCount: number;
  teacher: CourseTeacher;
};

/** درس داخل دورهٔ استاد یا جزئیات دوره — مرتب بر اساس sort_order. */
export type CourseLesson = {
  id: number;
  title: string;
  description: string;
  durationMinutes: number;
  sortOrder: number;
};

/** استاد کامل در جزئیات دوره — level/city برای کارت استاد. */
export type CourseTeacherFull = CourseTeacher & {
  level: string;
  city: string;
};

/** ثبت‌نام قرآن‌آموز در دوره — چک‌لیست درس‌های تکمیل‌شده و درصد پیشرفت. */
export type CourseEnrollment = {
  completedLessonIds: number[];
  completedLessons: number;
  percent: number;
};

export type CourseDetail = {
  course: CourseSummary & {
    lessons: CourseLesson[];
    teacher: CourseTeacherFull;
  };
  enrollment: CourseEnrollment | null;
};

/** سطر «دوره‌های من» (GET /me/enrollments). */
export type MyCourseEnrollment = {
  course: {
    id: number;
    title: string;
    category: string;
    level: CourseLevel;
    lessonsCount: number;
    teacherName: string;
    teacherAvatarUrl: string;
  };
  completedLessons: number;
  lessonsCount: number;
  percent: number;
  completedAt: string | null;
};

/** دورهٔ سمت استاد (GET /t/courses، POST/PUT /t/courses) — با درس‌ها. */
export type TeacherCourse = CourseSummary & {
  lessons: CourseLesson[];
};

/** پیش‌نویس ذخیرهٔ دورهٔ استاد — بدنهٔ POST/PUT. */
export type TeacherCourseDraft = {
  title: string;
  description: string;
  category: string;
  level: CourseLevel;
  published: boolean;
  lessons: Array<{ title: string; description: string; duration_minutes: number }>;
};

/** شرکت‌کنندهٔ دوره از دید استاد (GET /t/courses/:id/enrollments). */
export type TeacherCourseEnrollment = {
  id: number;
  learner: { id: number; name: string; avatarUrl: string };
  completedLessonIds: number[];
  percent: number;
  enrolledAt: string;
};

function parseTeacher(value: unknown): CourseTeacher {
  const row = asRecord(value);
  return {
    id: row ? asInteger(row.id) : 0,
    name: row ? asString(row.name, "استاد وُدّا") : "استاد وُدّا",
    avatarUrl: row ? asString(row.avatar_url) : "",
    tier: row ? asString(row.tier) : "",
    rating: row ? asNumber(row.rating) : 0,
  };
}

export function parseCourse(value: unknown): CourseSummary | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = asInteger(row.id);
  if (id <= 0) return null;
  return {
    id,
    title: asString(row.title, "دورهٔ بدون عنوان"),
    description: asString(row.description),
    category: asString(row.category),
    level: parseCourseLevel(row.level),
    published: row.published === true,
    price: asInteger(row.price),
    lessonsCount: asInteger(row.lessons_count),
    enrolledCount: asInteger(row.enrolled_count),
    teacher: parseTeacher(row.teacher),
  };
}

export function parseCourseLessons(value: unknown): CourseLesson[] {
  return asArray(value)
    .map((item): CourseLesson | null => {
      const row = asRecord(item);
      if (!row) return null;
      return {
        id: asInteger(row.id),
        title: asString(row.title, "درس بدون عنوان"),
        description: asString(row.description),
        durationMinutes: asInteger(row.duration_minutes, 30),
        sortOrder: asInteger(row.sort_order),
      };
    })
    .filter((lesson): lesson is CourseLesson => lesson !== null)
    .sort((left, right) =>
      left.sortOrder !== right.sortOrder
        ? left.sortOrder - right.sortOrder
        : left.id - right.id,
    );
}

export function parseEnrollment(value: unknown): CourseEnrollment | null {
  const row = asRecord(value);
  if (!row) return null;
  return {
    completedLessonIds: asArray(row.completed_lesson_ids)
      .map((id) => asInteger(id))
      .filter((id) => id > 0),
    completedLessons: asInteger(row.completed_lessons),
    percent: Math.max(0, Math.min(100, asInteger(row.percent))),
  };
}

/** GET /courses/:id — دوره با درس‌ها + ثبت‌نام کاربر فعلی (یا null). */
export function parseCourseDetail(value: unknown): CourseDetail | null {
  const row = asRecord(value);
  if (!row) return null;
  const courseRow = asRecord(row.course);
  if (!courseRow) return null;
  const course = parseCourse(courseRow);
  if (!course) return null;
  const teacherRow = asRecord(courseRow.teacher);
  const teacherFull = parseTeacher(teacherRow);
  const lessons = parseCourseLessons(courseRow.lessons);
  return {
    course: {
      ...course,
      lessons,
      lessonsCount: lessons.length > 0 ? lessons.length : course.lessonsCount,
      teacher: {
        ...teacherFull,
        level: teacherRow ? asString(teacherRow.level) : "",
        city: teacherRow ? asString(teacherRow.city) : "",
      },
    },
    enrollment: parseEnrollment(row.enrollment),
  };
}

/** GET /me/enrollments */
export function parseMyEnrollment(value: unknown): MyCourseEnrollment | null {
  const row = asRecord(value);
  if (!row) return null;
  const courseRow = asRecord(row.course);
  const courseId = courseRow ? asInteger(courseRow.id) : 0;
  if (courseId <= 0) return null;
  return {
    course: {
      id: courseId,
      title: asString(courseRow?.title, "دورهٔ بدون عنوان"),
      category: asString(courseRow?.category),
      level: parseCourseLevel(courseRow?.level),
      lessonsCount: asInteger(courseRow?.lessons_count),
      teacherName: asString(courseRow?.teacher_name),
      teacherAvatarUrl: asString(courseRow?.teacher_avatar_url),
    },
    completedLessons: asInteger(row.completed_lessons),
    lessonsCount: asInteger(courseRow?.lessons_count, asInteger(row.lessons_count)),
    percent: Math.max(0, Math.min(100, asInteger(row.percent))),
    completedAt: row.completed_at == null ? null : asString(row.completed_at),
  };
}

/** دورهٔ استاد — همان دورهٔ خلاصه + درس‌ها. */
export function parseTeacherCourse(value: unknown): TeacherCourse | null {
  const row = asRecord(value);
  if (!row) return null;
  const course = parseCourse(row);
  if (!course) return null;
  const lessons = parseCourseLessons(row.lessons);
  return {
    ...course,
    lessons,
    lessonsCount: lessons.length > 0 ? lessons.length : course.lessonsCount,
  };
}

/** GET /t/courses/:id/enrollments */
export function parseTeacherCourseEnrollment(value: unknown): TeacherCourseEnrollment | null {
  const row = asRecord(value);
  if (!row) return null;
  const learnerRow = asRecord(row.learner);
  const learnerId = learnerRow ? asInteger(learnerRow.id) : 0;
  if (learnerId <= 0) return null;
  return {
    id: asInteger(row.id),
    learner: {
      id: learnerId,
      name: asString(learnerRow?.name, "قرآن‌آموز"),
      avatarUrl: asString(learnerRow?.avatar_url),
    },
    completedLessonIds: asArray(row.completed_lesson_ids)
      .map((id) => asInteger(id))
      .filter((id) => id > 0),
    percent: Math.max(0, Math.min(100, asInteger(row.percent))),
    enrolledAt: asString(row.enrolled_at),
  };
}
