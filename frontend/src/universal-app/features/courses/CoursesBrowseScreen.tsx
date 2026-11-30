"use client";

/**
 * CoursesBrowseScreen — مرور عمومی دوره‌ها (فاز ۲ — بند ۳).
 * دو تب به همان زبان بصری تب‌های TeacherDispatchScreen:
 *   «همهٔ دوره‌ها» با چیپ‌های فیلتر دسته/سطح و کارت دوره‌ها
 *   «دوره‌های من» با فهرست ثبت‌نام‌ها و نوار پیشرفت یادگیری
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import { avatarSrc, uploadsOriginOf } from "@/lib/avatarImage";
import { TierBadge } from "../teachers/TierBadge";
import {
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  IllustrationQalam,
  LoadingState,
  SectionHeader,
  colors,
  radii,
  shadows,
  spacing,
  typography,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { messageOf } from "../../ui/errorMessage";
import { localizedDigits } from "../../ui/persian";
import { getCourseCategories, getCourses, getMyEnrollments } from "./api";
import { CategoryChip, LevelChip, ProgressBar, lessonsLabel, percentLabel } from "./shared";
import { COURSE_LEVELS, type CourseLevel, type CourseSummary, type MyCourseEnrollment } from "./types";
import type { IconName } from "../../../components/Icon";

type BrowseTab = "browse" | "mine";

const ALL_FILTER = "";

/** شناسه‌های پایدار تب/پنل — برای اتصال aria-controls/aria-labelledby (بند ۱۲) */
function tabIdOf(key: BrowseTab): string {
  return `courses-tab-${key}`;
}
function panelIdOf(key: BrowseTab): string {
  return `courses-panel-${key}`;
}

/** چیپ فیلتر — همان سبک چیپ‌های سریع TeacherServicesScreen. */
function filterChipStyle(active: boolean): CSSProperties {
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
    flex: "0 0 auto",
  };
}

function TeacherLine({ teacher }: { teacher: CourseSummary["teacher"] }) {
  const runtime = usePlatform();
  const { lang, N } = useAppearance();
  const src = avatarSrc(teacher.avatarUrl || undefined, undefined, uploadsOriginOf(runtime.apiBaseUrl));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: spacing.md, minWidth: 0 }}>
      <Avatar src={src} name={teacher.name} size={40} ring={false} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <strong style={{ ...typography.bodySmall, display: "inline-flex", alignItems: "center", gap: 5, color: colors.ink }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{N(teacher.name)}</span>
          {teacher.tier ? <TierBadge tier={teacher.tier} size={14} /> : null}
        </strong>
        {teacher.rating > 0 ? (
          <span style={{ ...typography.caption, display: "flex", alignItems: "center", gap: 4, color: colors.goldDark }}>
            <Icon name="star" size={12} fill stroke={1.7} />
            {teacher.rating.toLocaleString(lang === "en" ? "en-US" : "fa-IR", { maximumFractionDigits: 1 })}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function CourseCard({ course, config }: { course: CourseSummary; config: UniversalAppConfig }) {
  const { L, lang, N } = useAppearance();
  return (
    <Card
      className="vodda-card--interactive vodda-tappable"
      style={{ display: "grid", gap: 12, borderRadius: 24, padding: 15, boxShadow: "0 0 6px rgba(46,54,34,.04)", cursor: "pointer" }}
      onClick={() => navigateApp(`/course/${course.id}`, config)}
      role="link"
      aria-label={L("مشاهدهٔ دورهٔ {title}").replace("{title}", N(course.title))}
    >
      <div style={{ display: "grid", gap: 7, minWidth: 0 }}>
        <strong style={{ ...typography.title, color: colors.ink }}>{N(course.title)}</strong>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <CategoryChip category={course.category} />
          <LevelChip level={course.level} />
        </div>
      </div>

      <TeacherLine teacher={course.teacher} />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing.md,
          padding: "10px 13px",
          borderRadius: 13,
          background: colors.sand50,
        }}
      >
        <span style={{ ...typography.caption, display: "inline-flex", alignItems: "center", gap: 6, color: colors.inkSecondary }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Icon name="play" size={13} style={{ color: colors.olive500 }} />
            {L("{n} درس").replace("{n}", localizedDigits(course.lessonsCount, lang))}
          </span>
          <span aria-hidden="true" style={{ color: colors.sand200 }}>·</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Icon name="users" size={13} style={{ color: colors.olive500 }} />
            {L("{n} شرکت‌کننده").replace("{n}", localizedDigits(course.enrolledCount, lang))}
          </span>
        </span>
        <div onClick={(event) => event.stopPropagation()}>
          <Button
            variant="secondary"
            onClick={() => navigateApp(`/course/${course.id}`, config)}
            style={{ minHeight: 40, padding: "0 16px", fontSize: 12.5 }}
            aria-label={L("مشاهدهٔ {title}").replace("{title}", N(course.title))}
          >
            {L("مشاهده")}
            <Icon name="chevronL" size={14} />
          </Button>
        </div>
      </div>
    </Card>
  );
}

function MyEnrollmentCard({ row, config }: { row: MyCourseEnrollment; config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang, N } = useAppearance();
  const finished = Boolean(row.completedAt) || (row.lessonsCount > 0 && row.completedLessons >= row.lessonsCount);
  const src = avatarSrc(row.course.teacherAvatarUrl || undefined, undefined, uploadsOriginOf(runtime.apiBaseUrl));
  return (
    <Card
      className="vodda-card--interactive vodda-tappable"
      style={{ display: "grid", gap: 11, borderRadius: 24, padding: 15, boxShadow: "0 0 6px rgba(46,54,34,.04)", cursor: "pointer" }}
      onClick={() => navigateApp(`/course/${row.course.id}`, config)}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.md }}>
        <div style={{ display: "grid", gap: 7, minWidth: 0 }}>
          <strong style={{ ...typography.title, color: colors.ink }}>{N(row.course.title)}</strong>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <CategoryChip category={row.course.category} />
            <LevelChip level={row.course.level} />
          </div>
        </div>
        {finished ? (
          <span style={{ flex: "0 0 auto", display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", borderRadius: radii.pill, background: colors.successBackground, color: colors.success, fontSize: 11, fontWeight: 800 }}>
            <Icon name="checkCircle" size={13} />
            {L("تکمیل شد")}
          </span>
        ) : null}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <Avatar src={src} name={row.course.teacherName} size={30} ring={false} />
        <span style={{ ...typography.caption, color: colors.inkSecondary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {N(row.course.teacherName)}
        </span>
      </div>

      <div style={{ display: "grid", gap: 6 }}>
        <ProgressBar percent={row.percent} tone={finished ? "gold" : "olive"} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
          <span style={{ ...typography.caption, color: colors.inkSecondary }}>
            {lessonsLabel(row.completedLessons, row.lessonsCount, lang, L)}
          </span>
          <strong style={{ ...typography.caption, color: colors.olive700 }}>{percentLabel(row.percent, lang)}</strong>
        </div>
      </div>

      <div onClick={(event) => event.stopPropagation()}>
        <Button
          fullWidth
          variant={finished ? "secondary" : "primary"}
          onClick={() => navigateApp(`/course/${row.course.id}`, config)}
        >
          <Icon name={finished ? "book" : "play"} size={16} />
          {finished ? L("مرور دوره") : L("ادامهٔ یادگیری")}
        </Button>
      </div>
    </Card>
  );
}

export function CoursesBrowseScreen({ config }: { config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang, N } = useAppearance();
  const [tab, setTab] = useState<BrowseTab>("browse");

  // فهرست عمومی + فیلترها
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [category, setCategory] = useState<string>(ALL_FILTER);
  const [level, setLevel] = useState<CourseLevel | "">(ALL_FILTER);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // دوره‌های من
  const [enrollments, setEnrollments] = useState<MyCourseEnrollment[]>([]);
  const [mineLoading, setMineLoading] = useState(false);
  const [mineError, setMineError] = useState<string | null>(null);
  const [mineLoaded, setMineLoaded] = useState(false);

  // باگ refresh-loop — پاسخ دیرهنگام/StrictMode نباید state را با دادهٔ کهنه بازنویسی کند
  const loadGeneration = useRef(0);
  const mineGeneration = useRef(0);

  const loadCourses = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setLoading(true);
    setError(null);
    try {
      const rows = await getCourses(runtime, { category, level });
      if (isStale()) return;
      setCourses(rows);
    } catch (loadError) {
      if (isStale()) return;
      setCourses([]);
      setError(messageOf(loadError));
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [runtime, category, level]);

  const loadCategories = useCallback(async () => {
    try {
      setCategories(await getCourseCategories(runtime));
    } catch {
      setCategories([]); // فیلتر دسته اختیاری است — خطا بی‌صدا نادیده گرفته می‌شود
    }
  }, [runtime]);

  const loadMine = useCallback(async () => {
    const generation = ++mineGeneration.current;
    const isStale = () => mineGeneration.current !== generation;
    setMineLoading(true);
    setMineError(null);
    try {
      const rows = await getMyEnrollments(runtime);
      if (isStale()) return;
      setEnrollments(rows);
    } catch (loadError) {
      if (isStale()) return;
      setEnrollments([]);
      setMineError(messageOf(loadError));
    } finally {
      if (!isStale()) setMineLoading(false);
      if (!isStale()) setMineLoaded(true);
    }
  }, [runtime]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  // تب «دوره‌های من» تنبل بارگذاری می‌شود — هر ورود به تب تازه‌سازی می‌کند
  useEffect(() => {
    if (tab === "mine") void loadMine();
  }, [tab, loadMine]);

  const tabs: Array<[BrowseTab, string, IconName]> = [
    ["browse", L("همهٔ دوره‌ها"), "book"],
    ["mine", L("دوره‌های من"), "checkCircle"],
  ];

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
      <SectionHeader title={L("دوره‌های آموزشی")} description={L("دروس منظّم قرآنی با چک‌لیست پیشرفت — درس‌به‌درس جلو بروید")} />

      {/* تب‌ها — الگوی استاندارد tablist/tab با aria-selected و پیمایش فلش‌ها (بند ۱۲) */}
      <div role="tablist" aria-label={L("بخش‌های دوره‌ها")} className="vodda-enter" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {tabs.map(([key, label, icon]) => {
          const selected = tab === key;
          return (
            <button
              key={key}
              type="button"
              id={tabIdOf(key)}
              role="tab"
              aria-selected={selected}
              aria-controls={panelIdOf(key)}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(key)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                /* جهت‌آگاه RTL: فلش راست به سمت تبِ راست‌تر (ایندکس کمتر)، فلش چپ به تبِ چپ‌تر */
                const index = tabs.findIndex(([k]) => k === key);
                const nextIndex = event.key === "ArrowLeft" ? Math.min(index + 1, tabs.length - 1) : Math.max(index - 1, 0);
                const nextKey = tabs[nextIndex][0];
                setTab(nextKey);
                document.getElementById(tabIdOf(nextKey))?.focus();
              }}
              style={{
                minHeight: 46,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                border: `1.4px solid ${selected ? colors.olive600 : colors.sand200}`,
                borderRadius: 14,
                color: selected ? colors.onOlive : colors.inkMuted,
                background: selected ? colors.olive600 : colors.surface,
                boxShadow: shadows.xs,
                fontFamily: typography.fontFamily,
                fontSize: 13.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              <Icon name={icon} size={16} />
              {label}
            </button>
          );
        })}
      </div>

      {tab === "browse" ? (
        <div role="tabpanel" id={panelIdOf("browse")} aria-labelledby={tabIdOf("browse")} style={{ display: "grid", gap: spacing.lg }}>
          {/* فیلتر دسته‌ها — از همان کاتالوگ رسمی خدمات */}
          <div style={{ display: "flex", gap: 6, flexWrap: "nowrap", overflowX: "auto", paddingBottom: 2 }}>
            <button type="button" aria-pressed={category === ALL_FILTER} onClick={() => setCategory(ALL_FILTER)} style={filterChipStyle(category === ALL_FILTER)}>
              {L("همهٔ دسته‌ها")}
            </button>
            {categories.map((item) => (
              <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} style={filterChipStyle(category === item)}>
                {lang === "en" ? N(item) : item}
              </button>
            ))}
          </div>

          {/* فیلتر سطح */}
          <div style={{ display: "flex", gap: 6, flexWrap: "nowrap", overflowX: "auto", paddingBottom: 2 }}>
            <button type="button" aria-pressed={level === ALL_FILTER} onClick={() => setLevel(ALL_FILTER)} style={filterChipStyle(level === ALL_FILTER)}>
              {L("همهٔ سطوح")}
            </button>
            {COURSE_LEVELS.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={level === item.key}
                onClick={() => setLevel(level === item.key ? ALL_FILTER : item.key)}
                style={filterChipStyle(level === item.key)}
              >
                {L(item.label)}
              </button>
            ))}
          </div>

          {loading ? <LoadingState label={L("در حال دریافت دوره‌ها…")} /> : null}
          {!loading && error ? (
            <ErrorState
              title={L("دریافت دوره‌ها ناموفق بود")}
              description={L(error)}
              action={<Button onClick={() => void loadCourses()}>{L("تلاش دوباره")}</Button>}
            />
          ) : null}
          {!loading && !error && courses.length === 0 ? (
            <EmptyState
              illustration={<IllustrationQalam />}
              title={L("دوره‌ای یافت نشد")}
              description={L("با ترکیب دیگری از فیلترها جستجو کنید؛ دوره‌های تازه به‌مرور اضافه می‌شوند.")}
            />
          ) : null}
          {!loading && !error && courses.length > 0 ? (
            <div style={{ display: "grid", gap: spacing.md }}>
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} config={config} />
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div role="tabpanel" id={panelIdOf("mine")} aria-labelledby={tabIdOf("mine")} style={{ display: "grid", gap: spacing.lg }}>
          {mineLoading ? <LoadingState label={L("در حال دریافت دوره‌های شما…")} /> : null}
          {!mineLoading && mineError ? (
            <ErrorState
              title={L("دریافت دوره‌های شما ناموفق بود")}
              description={L(mineError)}
              action={<Button onClick={() => void loadMine()}>{L("تلاش دوباره")}</Button>}
            />
          ) : null}
          {!mineLoading && !mineError && mineLoaded && enrollments.length === 0 ? (
            <EmptyState
              illustration={<IllustrationQalam />}
              title={L("هنوز در دوره‌ای شرکت نکرده‌اید")}
              description={L("از تب «همهٔ دوره‌ها» یک دورهٔ قرآنی انتخاب کنید و درس‌به‌درس پیش بروید.")}
              action={
                <Button onClick={() => setTab("browse")} style={{ minWidth: 220 }}>
                  {L("دیدن دوره‌ها")}
                </Button>
              }
            />
          ) : null}
          {!mineLoading && !mineError && enrollments.length > 0 ? (
            <div style={{ display: "grid", gap: spacing.md }}>
              {enrollments.map((row) => (
                <MyEnrollmentCard key={row.course.id} row={row} config={config} />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
