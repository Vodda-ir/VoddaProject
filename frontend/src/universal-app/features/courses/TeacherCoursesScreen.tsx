"use client";

/**
 * TeacherCoursesScreen — مدیریت دوره‌های استاد (فاز ۲ — بند ۳).
 * فهرست دوره‌ها + ویرایشگر کامل (متن، دسته/سطح از کاتالوگ رسمی، کلید انتشار و
 * ویرایشگر مرتب درس‌ها) به همان UX ویرایش خدمات استاد (Dialog + ذخیره با کل
 * آرایهٔ درس‌ها) + نمای شرکت‌کنندگان با چک‌لیست فقط‌خواندنی هر یادگیرنده.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { avatarSrc, uploadsOriginOf } from "@/lib/avatarImage";
import {
  Avatar,
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  MenuSelect,
  SectionHeader,
  Sheet,
  colors,
  radii,
  spacing,
  typography,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { messageOf } from "../../ui/errorMessage";
import { digitsOnly, localizedDigits } from "../../ui/persian";
import { showToast } from "../../ui/toast";
import {
  createTeacherCourse,
  deleteTeacherCourse,
  getCourseCategories,
  getTeacherCourseEnrollments,
  getTeacherCourses,
  updateTeacherCourse,
} from "./api";
import { CategoryChip, LevelChip, PublishedBadge, ProgressBar, lessonsLabel, percentLabel } from "./shared";
import { COURSE_LEVELS, type CourseLevel, type TeacherCourse, type TeacherCourseEnrollment } from "./types";

/* ── پیش‌نویس ویرایشگر ─────────────────────────────────────────────────── */

type LessonDraft = { key: string; title: string; description: string; duration: string };

type CourseDraft = {
  title: string;
  description: string;
  category: string;
  level: CourseLevel;
  published: boolean;
  lessons: LessonDraft[];
};

const DURATION_PRESETS = [15, 30, 45, 60, 90] as const;
const DURATION_MIN = 5;
const DURATION_MAX = 600;

function emptyLesson(): LessonDraft {
  return { key: `lesson-${Math.random().toString(36).slice(2, 9)}`, title: "", description: "", duration: "30" };
}

function emptyDraft(): CourseDraft {
  return {
    title: "",
    description: "",
    category: "",
    level: "beginner",
    published: false,
    lessons: [emptyLesson()],
  };
}

function draftFromCourse(course: TeacherCourse): CourseDraft {
  return {
    title: course.title,
    description: course.description,
    category: course.category,
    level: course.level,
    published: course.published,
    lessons: course.lessons.length > 0
      ? course.lessons.map((lesson) => ({
          key: `lesson-${lesson.id > 0 ? lesson.id : Math.random().toString(36).slice(2, 9)}`,
          title: lesson.title,
          description: lesson.description,
          duration: String(lesson.durationMinutes),
        }))
      : [emptyLesson()],
  };
}

/** چیپ سریع — همان سبک چیپ‌های مدت/قیمت TeacherServicesScreen. */
function quickChipStyle(active: boolean): CSSProperties {
  return {
    minHeight: 38,
    padding: "0 13px",
    borderRadius: 999,
    fontSize: 12.5,
    fontWeight: active ? 800 : 600,
    cursor: "pointer",
    fontFamily: typography.fontFamily,
    color: active ? colors.onOlive : colors.inkSecondary,
    background: active ? colors.olive600 : colors.surface,
    border: `1px solid ${active ? colors.olive600 : colors.sand200}`,
  };
}

const fieldLabelStyle: CSSProperties = { fontWeight: 700, display: "block" };

const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "11px 13px",
  border: `1px solid ${colors.sand200}`,
  borderRadius: radii.md,
  background: colors.surface,
  color: colors.ink,
  fontFamily: typography.fontFamily,
  fontSize: 13.5,
  outline: "none",
};

const subtleButtonStyle: CSSProperties = {
  border: 0,
  background: "transparent",
  fontWeight: 700,
  fontSize: 12,
  cursor: "pointer",
  fontFamily: typography.fontFamily,
  padding: "6px 10px",
};

/* ── سطر درس در ویرایشگر ─────────────────────────────────────────────── */

function LessonEditorRow({
  lesson,
  index,
  total,
  saving,
  lang,
  L,
  onChange,
  onMove,
  onRemove,
}: {
  lesson: LessonDraft;
  index: number;
  total: number;
  saving: boolean;
  lang: "fa" | "en";
  L: (text: string) => string;
  onChange: (next: LessonDraft) => void;
  onMove: (direction: "up" | "down") => void;
  onRemove: () => void;
}) {
  return (
    <div
      style={{
        display: "grid",
        gap: 8,
        padding: 12,
        borderRadius: 16,
        border: `1px solid ${colors.sand150}`,
        background: colors.surface,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span
          aria-hidden="true"
          style={{
            width: 28,
            height: 28,
            display: "grid",
            placeItems: "center",
            flex: "0 0 28px",
            borderRadius: "50%",
            background: colors.olive100,
            color: colors.olive700,
            fontSize: 12,
            fontWeight: 800,
          }}
        >
          {localizedDigits(index + 1, lang)}
        </span>
        <strong style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: colors.inkSecondary }}>
          {L("درس {n}").replace("{n}", localizedDigits(index + 1, lang))}
        </strong>
        <button
          type="button"
          disabled={saving || index === 0}
          onClick={() => onMove("up")}
          aria-label={L("انتقال به بالا")}
          style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: `1px solid ${colors.sand200}`, borderRadius: 10, background: colors.surface, color: colors.inkSecondary, cursor: index === 0 || saving ? "not-allowed" : "pointer", opacity: index === 0 ? 0.4 : 1 }}
        >
          <Icon name="chevronUp" size={15} />
        </button>
        <button
          type="button"
          disabled={saving || index === total - 1}
          onClick={() => onMove("down")}
          aria-label={L("انتقال به پایین")}
          style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: `1px solid ${colors.sand200}`, borderRadius: 10, background: colors.surface, color: colors.inkSecondary, cursor: index === total - 1 || saving ? "not-allowed" : "pointer", opacity: index === total - 1 ? 0.4 : 1 }}
        >
          <Icon name="chevronUp" size={15} style={{ transform: "rotate(180deg)" }} />
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onRemove}
          aria-label={L("حذف درس {n}").replace("{n}", localizedDigits(index + 1, lang))}
          style={{ width: 34, height: 34, display: "grid", placeItems: "center", border: `1px solid rgba(166,81,81,.35)`, borderRadius: 10, background: colors.dangerBackground, color: colors.danger, cursor: saving ? "not-allowed" : "pointer" }}
        >
          <Icon name="trash" size={15} />
        </button>
      </div>

      <input
        value={lesson.title}
        disabled={saving}
        onChange={(event) => onChange({ ...lesson, title: event.target.value })}
        placeholder={L("عنوان درس — مثلاً: آشنایی با مخارج حروف")}
        aria-label={L("عنوان درس {n}").replace("{n}", localizedDigits(index + 1, lang))}
        style={inputStyle}
      />
      <textarea
        value={lesson.description}
        disabled={saving}
        onChange={(event) => onChange({ ...lesson, description: event.target.value })}
        rows={2}
        placeholder={L("توضیح کوتاه درس (اختیاری)…")}
        aria-label={L("توضیح درس {n}").replace("{n}", localizedDigits(index + 1, lang))}
        style={{ ...inputStyle, resize: "vertical", lineHeight: 1.9 }}
      />

      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        {DURATION_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-pressed={lesson.duration === String(preset)}
            disabled={saving}
            onClick={() => onChange({ ...lesson, duration: String(preset) })}
            style={quickChipStyle(lesson.duration === String(preset))}
          >
            {L("{n} دقیقه").replace("{n}", localizedDigits(preset, lang))}
          </button>
        ))}
        <input
          inputMode="numeric"
          value={localizedDigits(lesson.duration, lang)}
          disabled={saving}
          onChange={(event) => onChange({ ...lesson, duration: digitsOnly(event.target.value, 3) })}
          placeholder={L("مدت دلخواه")}
          aria-label={L("مدت درس {n} به دقیقه").replace("{n}", localizedDigits(index + 1, lang))}
          style={{ ...inputStyle, width: 110, flex: "0 0 auto", minHeight: 38, padding: "8px 10px" }}
        />
      </div>
    </div>
  );
}

/* ── نمای شرکت‌کنندگان ───────────────────────────────────────────────── */

function EnrolleesSheet({
  course,
  onClose,
}: {
  course: TeacherCourse;
  onClose: () => void;
}) {
  const runtime = usePlatform();
  const { L, lang, N } = useAppearance();
  const [enrollees, setEnrollees] = useState<TeacherCourseEnrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadGeneration = useRef(0);
  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setLoading(true);
    setError(null);
    try {
      const rows = await getTeacherCourseEnrollments(runtime, course.id);
      if (isStale()) return;
      setEnrollees(rows);
    } catch (loadError) {
      if (isStale()) return;
      setEnrollees([]);
      setError(messageOf(loadError));
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [runtime, course.id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Sheet open title={L("شرکت‌کنندگان «{title}»").replace("{title}", N(course.title))} onClose={onClose}>
      <div style={{ display: "grid", gap: spacing.md }}>
        <span style={{ ...typography.caption, color: colors.inkMuted, lineHeight: 1.8 }}>
          {L("پیشرفت هر یادگیرنده فقط‌خواندنی است — ثبت تکمیل درس‌ها در دست خود قرآن‌آموز است.")}
        </span>

        {loading ? <LoadingState label={L("در حال دریافت شرکت‌کنندگان…")} style={{ minHeight: 120 }} /> : null}
        {!loading && error ? (
          <ErrorState
            title={L("دریافت شرکت‌کنندگان ناموفق بود")}
            description={L(error)}
            action={<Button variant="secondary" onClick={() => void load()}>{L("تلاش دوباره")}</Button>}
          />
        ) : null}
        {!loading && !error && enrollees.length === 0 ? (
          <EmptyState
            icon={<Icon name="users" size={26} />}
            title={L("هنوز کسی ثبت‌نام نکرده است")}
            description={L("با انتشار دوره، قرآن‌آموزان می‌توانند در آن ثبت‌نام کنند.")}
          />
        ) : null}

        {!loading && !error && enrollees.length > 0 ? (
          <div style={{ display: "grid", gap: 10 }}>
            {enrollees.map((row) => {
              const expanded = expandedId === row.id;
              const done = row.completedLessonIds.length;
              return (
                <div
                  key={row.id}
                  style={{
                    display: "grid",
                    gap: 10,
                    padding: 12,
                    borderRadius: 16,
                    border: `1px solid ${expanded ? colors.olive200 : colors.sand150}`,
                    background: expanded ? colors.olive50 : colors.surface,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : row.id)}
                    aria-expanded={expanded}
                    style={{ display: "flex", alignItems: "center", gap: 11, width: "100%", textAlign: "right", border: 0, background: "transparent", padding: 0, cursor: "pointer", fontFamily: typography.fontFamily }}
                  >
                    <Avatar src={avatarSrc(row.learner.avatarUrl || undefined, undefined, uploadsOriginOf(runtime.apiBaseUrl))} name={row.learner.name} size={40} ring={false} />
                    <span style={{ minWidth: 0, flex: 1, display: "grid", gap: 4 }}>
                      <strong style={{ fontSize: 13.5, fontWeight: 800, color: colors.ink }}>{N(row.learner.name)}</strong>
                      <span style={{ ...typography.caption, color: colors.inkSecondary }}>
                        {lessonsLabel(done, course.lessons.length, lang, L)} · {percentLabel(row.percent, lang)}
                      </span>
                    </span>
                    <span style={{ color: colors.inkFaint, display: "grid", transform: expanded ? "rotate(180deg)" : "none", transition: "transform .18s ease" }}>
                      <Icon name="chevronUp" size={16} />
                    </span>
                  </button>

                  <ProgressBar percent={row.percent} height={5} />

                  {expanded ? (
                    <div style={{ display: "grid", gap: 6 }}>
                      {course.lessons.map((lesson) => {
                        const doneLesson = row.completedLessonIds.includes(lesson.id);
                        return (
                          <div
                            key={lesson.id > 0 ? lesson.id : lesson.title}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              padding: "8px 11px",
                              borderRadius: 12,
                              background: doneLesson ? colors.surface : colors.sand50,
                              border: `1px solid ${doneLesson ? colors.olive100 : colors.sand150}`,
                              fontSize: 12,
                              color: doneLesson ? colors.olive700 : colors.inkMuted,
                              fontWeight: doneLesson ? 700 : 500,
                            }}
                          >
                            <span
                              aria-hidden="true"
                              style={{
                                width: 22,
                                height: 22,
                                display: "grid",
                                placeItems: "center",
                                flex: "0 0 22px",
                                borderRadius: "50%",
                                background: doneLesson ? colors.olive600 : colors.sand100,
                                color: doneLesson ? colors.onOlive : colors.inkFaint,
                              }}
                            >
                              <Icon name={doneLesson ? "check" : "clock"} size={12} stroke={2.4} />
                            </span>
                            <span style={{ minWidth: 0, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{lesson.title}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}

/* ── صفحهٔ اصلی استاد ─────────────────────────────────────────────────── */

export function TeacherCoursesScreen({ config }: { config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang, N } = useAppearance();

  // فهرست دوره‌ها
  const [courses, setCourses] = useState<TeacherCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadGeneration = useRef(0);

  // دسته‌های رسمی کاتالوگ (همان منبع خدمات اساتید)
  const [categories, setCategories] = useState<string[]>([]);

  // ویرایشگر
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [draft, setDraft] = useState<CourseDraft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // حذف
  const [deleteTarget, setDeleteTarget] = useState<TeacherCourse | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // شرکت‌کنندگان
  const [enrolleesTarget, setEnrolleesTarget] = useState<TeacherCourse | null>(null);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setLoading(true);
    setError(null);
    try {
      const rows = await getTeacherCourses(runtime);
      if (isStale()) return;
      setCourses(rows);
    } catch (loadError) {
      if (isStale()) return;
      setCourses([]);
      setError(messageOf(loadError));
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [runtime]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    getCourseCategories(runtime)
      .then(setCategories)
      .catch(() => setCategories([]));
  }, [runtime]);

  function openCreate() {
    setEditingId(null);
    setEditingTitle("");
    setDraft(emptyDraft());
    setFormError(null);
    setEditorOpen(true);
  }

  function openEdit(course: TeacherCourse) {
    setEditingId(course.id);
    setEditingTitle(course.title);
    setDraft(draftFromCourse(course));
    setFormError(null);
    setEditorOpen(true);
  }

  function closeEditor() {
    if (saving) return;
    setEditorOpen(false);
    setFormError(null);
  }

  function updateLesson(key: string, next: LessonDraft) {
    setDraft((current) => ({
      ...current,
      lessons: current.lessons.map((lesson) => (lesson.key === key ? next : lesson)),
    }));
  }

  function moveLesson(key: string, direction: "up" | "down") {
    setDraft((current) => {
      const lessons = [...current.lessons];
      const index = lessons.findIndex((lesson) => lesson.key === key);
      const swapWith = direction === "up" ? index - 1 : index + 1;
      if (index < 0 || swapWith < 0 || swapWith >= lessons.length) return current;
      const moved = lessons[index];
      lessons[index] = lessons[swapWith];
      lessons[swapWith] = moved;
      return { ...current, lessons };
    });
  }

  function removeLesson(key: string) {
    setDraft((current) => {
      const lessons = current.lessons.filter((lesson) => lesson.key !== key);
      return { ...current, lessons: lessons.length > 0 ? lessons : [emptyLesson()] };
    });
  }

  async function saveCourse() {
    if (saving) return;
    const title = draft.title.trim();
    if (title.length < 2) {
      setFormError(L("عنوان دوره را کامل بنویسید."));
      return;
    }
    if (!draft.category.trim()) {
      setFormError(L("دستهٔ دوره را از فهرست رسمی انتخاب کنید."));
      return;
    }
    const lessons = draft.lessons.map((lesson) => ({
      title: lesson.title.trim(),
      description: lesson.description.trim(),
      durationMinutes: Number.parseInt(lesson.duration || "0", 10),
    }));
    if (lessons.some((lesson) => lesson.title.length === 0)) {
      setFormError(L("عنوان همهٔ درس‌ها را بنویسید."));
      return;
    }
    if (lessons.some((lesson) => !Number.isFinite(lesson.durationMinutes) || lesson.durationMinutes < DURATION_MIN || lesson.durationMinutes > DURATION_MAX)) {
      setFormError(L("مدت هر درس باید بین {a} تا {b} دقیقه باشد.").replace("{a}", localizedDigits(DURATION_MIN, lang)).replace("{b}", localizedDigits(DURATION_MAX, lang)));
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        title,
        description: draft.description.trim(),
        category: draft.category.trim(),
        level: draft.level,
        published: draft.published,
        lessons: lessons.map((lesson) => ({
          title: lesson.title,
          description: lesson.description,
          duration_minutes: lesson.durationMinutes,
        })),
      };
      if (editingId !== null) {
        const updated = await updateTeacherCourse(runtime, editingId, payload);
        setCourses((current) => current.map((course) => (course.id === editingId ? { ...updated, enrolledCount: course.enrolledCount } : course)));
        showToast(L("دوره ذخیره شد"));
      } else {
        const created = await createTeacherCourse(runtime, payload);
        setCourses((current) => [created, ...current]);
        showToast(L("دورهٔ جدید ساخته شد"));
      }
      setEditorOpen(false);
    } catch (saveError) {
      // پیام دقیق سرور (۴۰۹/۴۰۰ استاد تأییدنشده و…) عیناً نمایش داده می‌شود
      setFormError(messageOf(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function removeCourse() {
    if (!deleteTarget || busyId !== null) return;
    const target = deleteTarget;
    setBusyId(target.id);
    setDeleteTarget(null);
    setError(null);
    try {
      await deleteTeacherCourse(runtime, target.id);
      setCourses((current) => current.filter((course) => course.id !== target.id));
      if (editingId === target.id) setEditorOpen(false);
      showToast(L("دوره حذف شد"), "info");
    } catch (removeError) {
      setError(messageOf(removeError));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
      <SectionHeader
        title={L("دوره‌های من")}
        description={L("درس‌نامهٔ منظّم بسازید و پیشرفت یادگیرندگان را درس‌به‌درس دنبال کنید")}
        action={L("دورهٔ جدید")}
        onAction={openCreate}
      />

      <Button fullWidth onClick={openCreate} style={{ background: colors.olive600 }}>
        <Icon name="plus" size={17} />
        {L("ساخت دورهٔ جدید")}
      </Button>

      {loading ? <LoadingState label={L("در حال دریافت دوره‌ها…")} /> : null}
      {!loading && error ? (
        <ErrorState
          title={L("دریافت دوره‌ها ناموفق بود")}
          description={L(error)}
          action={<Button onClick={() => void load()}>{L("تلاش دوباره")}</Button>}
        />
      ) : null}
      {!loading && !error && courses.length === 0 ? (
        <EmptyState
          icon={<Icon name="book" size={26} />}
          title={L("هنوز دوره‌ای نساخته‌اید")}
          description={L("اولین دورهٔ قرآنی خود را با درس‌های ترتیبی بسازید؛ پس از انتشار، قرآن‌آموزان ثبت‌نام می‌کنند.")}
          action={
            <Button onClick={openCreate} style={{ minWidth: 220 }}>
              <Icon name="plus" size={16} />
              {L("ساخت دورهٔ جدید")}
            </Button>
          }
        />
      ) : null}

      {!loading && !error && courses.length > 0 ? (
        <div style={{ display: "grid", gap: spacing.md }}>
          {courses.map((course) => (
            <Card key={course.id} style={{ display: "grid", gap: 11, borderRadius: 24, padding: 15 }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.md }}>
                <strong style={{ ...typography.title, minWidth: 0, color: colors.ink }}>{N(course.title)}</strong>
                <PublishedBadge published={course.published} />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <CategoryChip category={course.category} />
                <LevelChip level={course.level} />
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "9px 12px",
                  borderRadius: 12,
                  background: colors.sand50,
                  color: colors.inkSecondary,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <Icon name="play" size={13} style={{ color: colors.olive500 }} />
                {L("{n} درس").replace("{n}", localizedDigits(course.lessons.length, lang))}
                <span aria-hidden="true" style={{ color: colors.sand200 }}>·</span>
                <Icon name="users" size={13} style={{ color: colors.olive500 }} />
                {L("{n} شرکت‌کننده").replace("{n}", localizedDigits(course.enrolledCount, lang))}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: spacing.sm }}>
                <Button
                  variant="secondary"
                  loading={busyId === course.id}
                  onClick={() => openEdit(course)}
                  aria-label={L("ویرایش {title}").replace("{title}", N(course.title))}
                >
                  <Icon name="edit" size={15} />
                  {L("ویرایش")}
                </Button>
                <Button variant="secondary" onClick={() => setEnrolleesTarget(course)}>
                  <Icon name="users" size={15} />
                  {L("دیدن شرکت‌کنندگان")}
                </Button>
              </div>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <button
                  type="button"
                  disabled={busyId === course.id}
                  onClick={() => setDeleteTarget(course)}
                  style={{ ...subtleButtonStyle, color: colors.danger }}
                >
                  {L("حذف دوره")}
                </button>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {/* ویرایشگر دوره — به همان UX ویرایش خدمات استاد (Dialog) */}
      <Dialog
        open={editorOpen}
        title={editingId !== null ? L("ویرایش «{title}»").replace("{title}", N(editingTitle)) : L("دورهٔ جدید")}
        onClose={closeEditor}
      >
        <div style={{ display: "grid", gap: spacing.md }}>
          <label style={{ display: "grid", gap: spacing.xs, ...typography.bodySmall }}>
            <span style={fieldLabelStyle}>{L("عنوان دوره")}</span>
            <input
              value={draft.title}
              disabled={saving}
              onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              placeholder={L("مثلاً: دورهٔ جامع روان‌خوانی قرآن")}
              aria-label={L("عنوان دوره")}
              style={inputStyle}
            />
          </label>

          <label style={{ display: "grid", gap: spacing.xs, ...typography.bodySmall }}>
            <span style={fieldLabelStyle}>{L("توضیح دوره")}</span>
            <textarea
              value={draft.description}
              disabled={saving}
              onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
              rows={3}
              placeholder={L("این دوره برای کیست و چه چیزی می‌آموزد؟")}
              aria-label={L("توضیح دوره")}
              style={{ ...inputStyle, resize: "vertical", lineHeight: 1.9 }}
            />
          </label>

          <div style={{ display: "grid", gap: spacing.xs, ...typography.bodySmall }}>
            <span style={fieldLabelStyle}>{L("دستهٔ دوره")}</span>
            <MenuSelect
              ariaLabel={L("انتخاب دستهٔ دوره")}
              placeholder={L("از فهرست رسمی انتخاب کنید…")}
              displayTitle={draft.category || undefined}
              displayIcon="book"
              searchable
              searchPlaceholder={L("جستجوی دسته…")}
              countLabel={L("دسته")}
              groups={[
                {
                  title: L("دسته‌های رسمی خدمات"),
                  items: categories.map((category) => ({ key: category, title: category })),
                },
              ]}
              onPick={(key) => setDraft((current) => ({ ...current, category: key }))}
            />
          </div>

          <div style={{ display: "grid", gap: spacing.xs, ...typography.bodySmall }}>
            <span style={fieldLabelStyle}>{L("سطح دوره")}</span>
            <div role="group" aria-label={L("سطح دوره")} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {COURSE_LEVELS.map((level) => (
                <button
                  key={level.key}
                  type="button"
                  aria-pressed={draft.level === level.key}
                  disabled={saving}
                  onClick={() => setDraft((current) => ({ ...current, level: level.key }))}
                  style={quickChipStyle(draft.level === level.key)}
                >
                  {L(level.label)}
                </button>
              ))}
            </div>
          </div>

          {/* کلید انتشار — پیام خطای سرور برای استاد تأییدنشده عیناً نمایش داده می‌شود */}
          <button
            type="button"
            role="switch"
            aria-checked={draft.published}
            disabled={saving}
            onClick={() => setDraft((current) => ({ ...current, published: !current.published }))}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "11px 13px",
              textAlign: "right",
              borderRadius: radii.md,
              cursor: saving ? "wait" : "pointer",
              fontFamily: typography.fontFamily,
              border: draft.published ? `1.6px solid ${colors.olive600}` : `1px solid ${colors.sand200}`,
              background: draft.published ? colors.olive50 : colors.surface,
            }}
          >
            <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 1 }}>
              <strong style={{ fontSize: 13, fontWeight: 800, color: draft.published ? colors.olive700 : colors.ink }}>
                {draft.published ? L("منتشرشده — قابل ثبت‌نام") : L("پیش‌نویس — فقط خودم می‌بینم")}
              </strong>
              <span style={{ fontSize: 11.5, color: colors.inkMuted, lineHeight: 1.7 }}>
                {draft.published
                  ? L("دوره در فهرست عمومی «همهٔ دوره‌ها» نمایش داده می‌شود.")
                  : L("با انتشار، دوره برای ثبت‌نام قرآن‌آموزان باز می‌شود.")}
              </span>
            </span>
            <span
              aria-hidden="true"
              style={{
                flexShrink: 0,
                width: 44,
                height: 26,
                borderRadius: 999,
                background: draft.published ? colors.olive600 : colors.sand200,
                position: "relative",
                transition: "background .18s ease",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 3,
                  insetInlineStart: draft.published ? 21 : 3,
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  background: "#fff",
                  boxShadow: "0 1px 4px rgba(0,0,0,.25)",
                  transition: "inset-inline-start .18s ease",
                }}
              />
            </span>
          </button>

          {/* ویرایشگر درس‌ها */}
          <div style={{ display: "grid", gap: spacing.sm }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Icon name="list" size={16} style={{ color: colors.olive600 }} />
              <span style={{ ...typography.bodySmall, fontWeight: 800, color: colors.ink }}>
                {L("درس‌های دوره ({n})").replace("{n}", localizedDigits(draft.lessons.length, lang))}
              </span>
            </div>
            {draft.lessons.map((lesson, index) => (
              <LessonEditorRow
                key={lesson.key}
                lesson={lesson}
                index={index}
                total={draft.lessons.length}
                saving={saving}
                lang={lang}
                L={L}
                onChange={(next) => updateLesson(lesson.key, next)}
                onMove={(direction) => moveLesson(lesson.key, direction)}
                onRemove={() => removeLesson(lesson.key)}
              />
            ))}
            <button
              type="button"
              disabled={saving}
              onClick={() => setDraft((current) => ({ ...current, lessons: [...current.lessons, emptyLesson()] }))}
              style={{
                display: "flex",
                gap: 10,
                alignItems: "center",
                justifyContent: "center",
                width: "100%",
                padding: "12px 14px",
                borderRadius: 16,
                cursor: saving ? "wait" : "pointer",
                fontFamily: typography.fontFamily,
                border: `1.5px dashed ${colors.olive300}`,
                background: colors.olive50,
                color: colors.olive700,
                fontWeight: 800,
                fontSize: 13,
              }}
            >
              <Icon name="plus" size={16} stroke={2.2} />
              {L("افزودن درس")}
            </button>
          </div>

          {formError ? <span role="alert" style={{ ...typography.caption, color: colors.danger }}>{L(formError)}</span> : null}
          <Button fullWidth loading={saving} onClick={() => void saveCourse()}>
            {L("ذخیره")}
          </Button>
        </div>
      </Dialog>

      {/* حذف دوره — گفتگوی تأیید به الگوی حذف خدمت */}
      <Dialog open={deleteTarget !== null} title={L("حذف دوره")} onClose={() => { if (busyId === null) setDeleteTarget(null); }}>
        <p style={{ ...typography.body, marginTop: 0, color: colors.inkSecondary }}>
          {deleteTarget
            ? L("«{title}» و چک‌لیست پیشرفت شرکت‌کنندگانش حذف شود؟ این کار بازگشت‌پذیر نیست.")
                .replace("{title}", N(deleteTarget.title))
            : ""}
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: spacing.sm }}>
          <Button variant="secondary" disabled={busyId !== null} onClick={() => setDeleteTarget(null)}>
            {L("انصراف")}
          </Button>
          <Button variant="danger" loading={busyId !== null} onClick={() => void removeCourse()}>
            {L("حذف")}
          </Button>
        </div>
      </Dialog>

      {/* نمای شرکت‌کنندگان — شیت با چک‌لیست فقط‌خواندنی هر یادگیرنده */}
      {enrolleesTarget ? (
        <EnrolleesSheet course={enrolleesTarget} onClose={() => setEnrolleesTarget(null)} />
      ) : null}
    </section>
  );
}
