"use client";

/**
 * CourseDetailScreen — جزئیات دوره و چک‌لیست درس‌ها (فاز ۲ — بند ۳).
 * سربرگ دوره + کارت استاد (ستاره‌های امتیاز به الگوی LearnerTeacherProfileScreen)،
 * نوار پیشرفت چسبان، چک‌لیست درس‌ها با ثبت خوش‌بینانهٔ پیشرفت (PUT) و
 * خروج از دوره با گفتگوی تأیید به همان الگوی لغو جلسه.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import { avatarSrc, uploadsOriginOf } from "@/lib/avatarImage";
import { TierBadge } from "../teachers/TierBadge";
import {
  Avatar,
  Button,
  Card,
  Dialog,
  ErrorState,
  Icon,
  LoadingState,
  colors,
  radii,
  shadows,
  spacing,
  typography,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { messageOf } from "../../ui/errorMessage";
import { localizedDigits } from "../../ui/persian";
import { showToast } from "../../ui/toast";
import { enrollInCourse, getCourseDetail, leaveCourse, updateLessonProgress } from "./api";
import { CategoryChip, LevelChip, ProgressBar, RatingStars, lessonsLabel, minutesLabel, percentLabel } from "./shared";
import type { CourseDetail, CourseEnrollment, CourseLesson } from "./types";

const HIGHLIGHT_MS = 1600;

/** سطر درس — شمارهٔ ترتیب، عنوان، توضیح و مدت؛ در حالت ثبت‌نام با لمس تیک می‌خورد. */
function LessonRow({
  lesson,
  index,
  enrolled,
  done,
  busy,
  highlighted,
  onToggle,
  registerRef,
}: {
  lesson: CourseLesson;
  index: number;
  enrolled: boolean;
  done: boolean;
  busy: boolean;
  highlighted: boolean;
  onToggle: () => void;
  registerRef: (element: HTMLElement | null) => void;
}) {
  const { L, lang } = useAppearance();
  const body = (
    <>
      <span
        aria-hidden="true"
        style={{
          width: 34,
          height: 34,
          display: "grid",
          placeItems: "center",
          flex: "0 0 34px",
          borderRadius: "50%",
          background: done ? colors.olive600 : colors.sand100,
          color: done ? colors.onOlive : colors.inkSecondary,
          fontSize: 13,
          fontWeight: 800,
        }}
      >
        {done ? <Icon name="check" size={16} stroke={2.6} /> : localizedDigits(index + 1, lang)}
      </span>
      <span style={{ minWidth: 0, flex: 1, display: "grid", gap: 3 }}>
        <strong
          style={{
            ...typography.body,
            color: done ? colors.olive700 : colors.ink,
            fontWeight: 800,
          }}
        >
          {lesson.title}
        </strong>
        {lesson.description ? (
          <span style={{ ...typography.caption, color: colors.inkMuted, lineHeight: 1.8 }}>{lesson.description}</span>
        ) : null}
        <span style={{ ...typography.caption, display: "inline-flex", alignItems: "center", gap: 4, color: colors.inkFaint }}>
          <Icon name="clock" size={12} />
          {minutesLabel(lesson.durationMinutes, lang, L)}
        </span>
      </span>
      {enrolled && busy ? <span className="vodda-spinner" aria-hidden="true" style={{ width: 16, height: 16, flex: "0 0 auto" }} /> : null}
    </>
  );

  const sharedStyle: CSSProperties = {
    display: "flex",
    alignItems: "flex-start",
    gap: 12,
    width: "100%",
    textAlign: "right",
    padding: "13px 14px",
    borderRadius: 16,
    fontFamily: typography.fontFamily,
    border: `1px solid ${done ? colors.olive100 : colors.sand150}`,
    background: highlighted
      ? colors.goldBackground
      : done
        ? colors.olive50
        : colors.surface,
    boxShadow: shadows.xs,
    outline: highlighted ? `1.5px solid ${colors.goldSoft}` : "none",
    transition: "background 220ms ease, outline-color 220ms ease",
  };

  if (!enrolled) {
    return (
      <div ref={registerRef} style={sharedStyle}>
        {body}
      </div>
    );
  }
  return (
    <button
      ref={registerRef}
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-pressed={done}
      aria-label={L("{title} — {state}")
        .replace("{title}", lesson.title)
        .replace("{state}", done ? L("تکمیل شده") : L("تکمیل نشده"))}
      style={{ ...sharedStyle, cursor: busy ? "wait" : "pointer", opacity: busy ? 0.82 : 1 }}
    >
      {body}
    </button>
  );
}

export function CourseDetailScreen({ courseId, config }: { courseId: string; config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang, N } = useAppearance();
  const id = Number.parseInt(courseId, 10);

  const [detail, setDetail] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [enrollment, setEnrollment] = useState<CourseEnrollment | null>(null);
  const [enrollBusy, setEnrollBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [leaveTarget, setLeaveTarget] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);

  const [currentUserId, setCurrentUserId] = useState(0);

  const lessonRefs = useRef<Record<number, HTMLElement | null>>({});
  const highlightTimer = useRef<number | null>(null);
  // پاسخ دیرهنگام/StrictMode نباید state را با دادهٔ کهنه بازنویسی کند
  const loadGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setLoading(true);
    setError(null);
    try {
      const next = await getCourseDetail(runtime, id);
      if (isStale()) return;
      setDetail(next);
      setEnrollment(next.enrollment);
    } catch (loadError) {
      if (isStale()) return;
      setDetail(null);
      setEnrollment(null);
      setError(messageOf(loadError));
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [runtime, id]);

  useEffect(() => {
    if (Number.isInteger(id) && id > 0) void load();
    else setLoading(false);
  }, [load, id]);

  // شناسهٔ کاربر فعلی — فقط برای تشخیص «استادِ همین دوره»
  useEffect(() => {
    let cancelled = false;
    runtime
      .restoreSession()
      .then((user) => {
        if (!cancelled) setCurrentUserId(user?.id ?? 0);
      })
      .catch(() => {
        if (!cancelled) setCurrentUserId(0);
      });
    return () => {
      cancelled = true;
    };
  }, [runtime]);

  const course = detail?.course ?? null;
  const lessons = useMemo(() => course?.lessons ?? [], [course]);
  const enrolled = enrollment !== null;
  const totalLessons = lessons.length > 0 ? lessons.length : course?.lessonsCount ?? 0;
  const completedIds = useMemo(() => enrollment?.completedLessonIds ?? [], [enrollment]);
  const completedCount = enrollment?.completedLessons ?? completedIds.length;
  const percent = enrolled
    ? totalLessons > 0
      ? Math.round((Math.min(completedIds.length, totalLessons) / totalLessons) * 100)
      : 0
    : 0;
  const isCourseTeacher = Boolean(course && currentUserId > 0 && course.teacher.id === currentUserId);

  function flash(lessonId: number) {
    setHighlightId(lessonId);
    if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
  }

  function scrollToFirstIncomplete() {
    const target = lessons.find((lesson) => !completedIds.includes(lesson.id));
    if (!target) return;
    const element = lessonRefs.current[target.id];
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    flash(target.id);
  }

  async function handleEnroll() {
    if (!course || enrollBusy) return;
    setEnrollBusy(true);
    setActionError(null);
    try {
      const result = await enrollInCourse(runtime, course.id);
      setEnrollment({ completedLessonIds: result.completedLessonIds, completedLessons: result.completedLessons, percent: result.percent });
      showToast(L("در دوره ثبت‌نام شدید — از اولین درس شروع کنید"));
    } catch (enrollError) {
      setActionError(messageOf(enrollError));
    } finally {
      setEnrollBusy(false);
    }
  }

  /** ثبت پیشرفت با به‌روزرسانی خوش‌بینانه — خطا حالت قبلی را بازمی‌گرداند. */
  async function toggleLesson(lesson: CourseLesson) {
    if (!course || !enrollment || togglingId !== null) return;
    const wasDone = completedIds.includes(lesson.id);
    const optimistic: number[] = wasDone
      ? completedIds.filter((value) => value !== lesson.id)
      : [...completedIds, lesson.id];
    setEnrollment({ ...enrollment, completedLessonIds: optimistic });
    setTogglingId(lesson.id);
    try {
      const next = await updateLessonProgress(runtime, course.id, lesson.id, !wasDone);
      setEnrollment(next);
    } catch (toggleError) {
      setEnrollment({ ...enrollment, completedLessonIds: completedIds });
      showToast(messageOf(toggleError), "info");
    } finally {
      setTogglingId(null);
    }
  }

  async function confirmLeave() {
    if (!course || leaveBusy) return;
    setLeaveBusy(true);
    try {
      await leaveCourse(runtime, course.id);
      setLeaveTarget(false);
      setEnrollment(null);
      showToast(L("از دوره خارج شدید"), "info");
    } catch (leaveError) {
      setLeaveTarget(false);
      setActionError(messageOf(leaveError));
    } finally {
      setLeaveBusy(false);
    }
  }

  if (loading) {
    return (
      <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
        <LoadingState label={L("در حال دریافت دوره…")} />
      </section>
    );
  }

  if (error || !course) {
    return (
      <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
        <ErrorState
          title={L("دریافت دوره ناموفق بود")}
          description={error ? L(error) : L("این دوره در دسترس نیست.")}
          action={<Button onClick={() => void load()}>{L("تلاش دوباره")}</Button>}
        />
      </section>
    );
  }

  const teacherSrc = avatarSrc(course.teacher.avatarUrl || undefined, undefined, uploadsOriginOf(runtime.apiBaseUrl));
  const published = course.published;
  const finished = enrolled && totalLessons > 0 && completedIds.length >= totalLessons;

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
      {/* سربرگ دوره */}
      <div className="vodda-enter" style={{ display: "grid", gap: 10 }}>
        <strong style={{ ...typography.heading, color: colors.ink, whiteSpace: "pre-line" }}>{N(course.title)}</strong>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <CategoryChip category={course.category} />
          <LevelChip level={course.level} />
          {!published ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 10px", borderRadius: radii.pill, background: colors.infoBackground, color: colors.info, fontSize: 11, fontWeight: 800 }}>
              <Icon name="info" size={12} />
              {L("پیش‌نویس — هنوز منتشر نشده است")}
            </span>
          ) : null}
        </div>
        {course.description ? (
          <p style={{ ...typography.body, margin: 0, color: colors.inkSecondary, lineHeight: 2, whiteSpace: "pre-line" }}>
            {L(course.description)}
          </p>
        ) : null}
        <span style={{ ...typography.caption, display: "inline-flex", alignItems: "center", gap: 6, color: colors.inkMuted }}>
          <Icon name="play" size={13} style={{ color: colors.olive500 }} />
          {L("{n} درس").replace("{n}", localizedDigits(totalLessons, lang))}
          <span aria-hidden="true" style={{ color: colors.sand200 }}>·</span>
          <Icon name="users" size={13} style={{ color: colors.olive500 }} />
          {L("{n} شرکت‌کننده").replace("{n}", localizedDigits(course.enrolledCount, lang))}
        </span>
      </div>

      {/* کارت استاد — ستاره‌های امتیاز عیناً به الگوی پروفایل استاد */}
      <Card style={{ display: "flex", alignItems: "center", gap: spacing.md, padding: 14, borderRadius: 20 }}>
        <Avatar src={teacherSrc} name={course.teacher.name} size={48} ring tier={course.teacher.tier || undefined} />
        <div style={{ minWidth: 0, flex: 1, display: "grid", gap: 3 }}>
          <strong style={{ ...typography.body, display: "inline-flex", alignItems: "center", gap: 5, color: colors.ink }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{N(course.teacher.name)}</span>
            {course.teacher.tier ? <TierBadge tier={course.teacher.tier} size={15} /> : null}
          </strong>
          <span style={{ ...typography.caption, color: colors.inkMuted }}>
            {[course.teacher.level, course.teacher.city].filter(Boolean).map((part) => (lang === "en" ? N(part) : part)).join(" · ")}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <RatingStars rating={course.teacher.rating} />
            {course.teacher.rating > 0 ? (
              <strong style={{ ...typography.caption, color: colors.goldDark }}>
                {course.teacher.rating.toLocaleString(lang === "en" ? "en-US" : "fa-IR", { maximumFractionDigits: 1 })}
              </strong>
            ) : null}
          </span>
        </div>
      </Card>

      {/* نوار پیشرفت چسبان زیر سربرگ — همیشه در دید */}
      {enrolled ? (
        <div style={{ position: "sticky", top: spacing.sm, zIndex: 6 }}>
          <div
            role="group"
            aria-label={L("پیشرفت شما در دوره")}
            style={{
              display: "grid",
              gap: 8,
              padding: "12px 14px",
              borderRadius: radii.lg,
              background: colors.surface,
              border: `1px solid ${colors.olive100}`,
              boxShadow: shadows.md,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
              <strong style={{ ...typography.caption, color: colors.inkSecondary, fontWeight: 800 }}>{L("پیشرفت شما")}</strong>
              <strong style={{ ...typography.caption, color: colors.olive700 }}>
                {percentLabel(percent, lang)} — {lessonsLabel(completedCount, totalLessons, lang, L)}
              </strong>
            </div>
            <ProgressBar percent={percent} tone={finished ? "gold" : "olive"} />
          </div>
        </div>
      ) : null}

      {actionError ? (
        <div role="alert" style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: radii.sm, background: colors.dangerBackground, color: colors.danger, ...typography.caption }}>
          <Icon name="info" size={16} />
          <span style={{ flex: 1 }}>{actionError}</span>
        </div>
      ) : null}

      {/* ناحیهٔ اقدام — ثبت‌نام / ادامهٔ یادگیری / یادداشت استاد دوره */}
      {isCourseTeacher ? (
        <Card style={{ display: "grid", gap: 10, padding: 15, borderRadius: 20, background: `linear-gradient(150deg, ${colors.goldBackground}, ${colors.surface} 78%)`, border: `1px solid ${colors.goldSoft}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <Icon name="info" size={17} style={{ color: colors.goldDark, flex: "0 0 auto" }} />
            <span style={{ ...typography.bodySmall, color: colors.goldDark, lineHeight: 1.8 }}>
              {L("شما استاد این دوره هستید؛ ویرایش درس‌ها و مشاهدهٔ شرکت‌کنندگان از پنل استاد انجام می‌شود.")}
            </span>
          </div>
          <Button variant="secondary" fullWidth onClick={() => navigateApp("/t/courses", config)}>
            <Icon name="settings" size={16} />
            {L("مدیریت دوره")}
          </Button>
        </Card>
      ) : !enrolled ? (
        <div style={{ display: "grid", gap: spacing.sm }}>
          <Button fullWidth loading={enrollBusy} disabled={!published} onClick={() => void handleEnroll()}>
            <Icon name="plus" size={17} />
            {published ? L("شرکت در دوره") : L("این دوره هنوز منتشر نشده است")}
          </Button>
          <span style={{ ...typography.caption, textAlign: "center", color: colors.inkMuted }}>
            {L("با ثبت‌نام، چک‌لیست درس‌ها برای شما فعال می‌شود و پیشرفتان ذخیره می‌گردد.")}
          </span>
        </div>
      ) : (
        <div style={{ display: "grid", gap: spacing.sm }}>
          <Button fullWidth onClick={scrollToFirstIncomplete}>
            <Icon name={finished ? "book" : "play"} size={17} />
            {finished ? L("دوره را مرور کنید") : L("ادامهٔ یادگیری")}
          </Button>
          {finished ? (
            <span style={{ ...typography.caption, textAlign: "center", color: colors.success, fontWeight: 700 }}>
              {L("همهٔ درس‌های این دوره را تکمیل کرده‌اید — آفرین!")}
            </span>
          ) : null}
        </div>
      )}

      {/* چک‌لیست درس‌ها */}
      <div style={{ display: "grid", gap: spacing.md }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon name="list" size={17} style={{ color: colors.olive600 }} />
          <strong style={{ ...typography.sectionTitle, color: colors.ink }}>{L("درس‌های دوره")}</strong>
        </div>
        {lessons.length === 0 ? (
          <Card style={{ ...typography.bodySmall, color: colors.inkMuted, padding: 16, borderRadius: 18, textAlign: "center" }}>
            {L("برای این دوره هنوز درسی ثبت نشده است.")}
          </Card>
        ) : (
          lessons.map((lesson, index) => (
            <LessonRow
              key={lesson.id > 0 ? lesson.id : `idx-${index}`}
              lesson={lesson}
              index={index}
              enrolled={enrolled}
              done={completedIds.includes(lesson.id)}
              busy={togglingId === lesson.id}
              highlighted={highlightId === lesson.id}
              onToggle={() => void toggleLesson(lesson)}
              registerRef={(element) => {
                lessonRefs.current[lesson.id] = element;
              }}
            />
          ))
        )}
      </div>

      {/* خروج از دوره — دکمهٔ ظریف با گفتگوی تأیید (الگوی لغو جلسه) */}
      {enrolled && !isCourseTeacher ? (
        <div style={{ display: "flex", justifyContent: "center", paddingTop: spacing.sm }}>
          <button
            type="button"
            disabled={leaveBusy}
            onClick={() => setLeaveTarget(true)}
            style={{ border: 0, background: "transparent", color: colors.danger, fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: typography.fontFamily, padding: "6px 10px" }}
          >
            {L("خروج از دوره")}
          </button>
        </div>
      ) : null}

      <Dialog
        open={leaveTarget}
        title={L("خروج از دوره")}
        onClose={() => {
          if (!leaveBusy) setLeaveTarget(false);
        }}
      >
        <p style={{ ...typography.body, marginTop: 0, color: colors.inkSecondary }}>
          {L("با خروج از دوره، پیشرفت ثبت‌شدهٔ شما پاک می‌شود. برای بازگشت باید دوباره ثبت‌نام کنید. ادامه می‌دهید؟")}
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: spacing.sm }}>
          <Button variant="secondary" onClick={() => setLeaveTarget(false)} disabled={leaveBusy}>
            {L("انصراف")}
          </Button>
          <Button variant="danger" onClick={() => void confirmLeave()} loading={leaveBusy}>
            {L("خروج از دوره")}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
