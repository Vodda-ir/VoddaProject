"use client";

/**
 * ResourcesBrowseScreen — کتابخانهٔ منابع آموزشی (بند ۹).
 * صفحهٔ یادگیرنده‌محور با جست‌وجوی متنی و سه ردیف چیپ فیلتر تک‌انتخابی
 * (دسته‌بندی/نوع/سطح) و کارت‌های منبع — به همان زبان بصری CoursesBrowseScreen.
 * منابع داخلی (url با پیشوند /app/) درون‌اپی باز می‌شوند و بقیه در تب جدید.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import {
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
  spacing,
  typography,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { messageOf } from "../../ui/errorMessage";
import { fetchResources } from "./api";
import {
  RESOURCE_CATEGORIES,
  RESOURCE_KINDS,
  RESOURCE_LEVELS,
  resourceLevelLabel,
  type ResourceKind,
  type ResourceLevel,
  type ResourceSummary,
} from "./types";
import type { IconName } from "../../../components/Icon";

const ALL_CATEGORY = "";
const ALL_KIND: ResourceKind | "" = "";
const ALL_LEVEL: ResourceLevel = "all";

/** پیشوند منابع درون‌اپی — با حذف «/app» به navigateApp داده می‌شود. */
const INTERNAL_URL_PREFIX = "/app/";

/** آیکن هر نوع منبع — از مجموعهٔ آیکن‌های خود اپ (معادل لوسید). */
const KIND_ICONS: Record<ResourceKind, IconName> = {
  link: "link",
  video: "video",
  audio: "headphones",
  pdf: "doc",
};

/** تناژ نشان سطح — همان خانوادهٔ LevelChip دوره‌ها. */
const LEVEL_TONES = {
  beginner: { fg: colors.success, bg: colors.successBackground },
  intermediate: { fg: colors.goldDark, bg: colors.goldBackground },
  advanced: { fg: colors.clay, bg: colors.clayBackground },
} as const;

/** چیپ فیلتر — همان سبک چیپ‌های مرور دوره‌ها. */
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

/** برچسب کوچک بالای هر ردیف چیپ. */
function ChipRowLabel({ children }: { children: string }) {
  return (
    <span style={{ ...typography.caption, fontWeight: 800, color: colors.inkSecondary }}>
      {children}
    </span>
  );
}

/** نشان سطح منبع — فقط برای سطوح مشخص (نه «همه») نمایش داده می‌شود. */
function ResourceLevelBadge({ level }: { level: ResourceLevel }) {
  const { L } = useAppearance();
  if (level === "all") return null;
  const tone = LEVEL_TONES[level];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        minHeight: 22,
        padding: "3px 10px",
        borderRadius: radii.pill,
        color: tone.fg,
        background: tone.bg,
        fontSize: 11,
        fontWeight: 800,
        whiteSpace: "nowrap",
      }}
    >
      {L(resourceLevelLabel(level))}
    </span>
  );
}

function ResourceCard({ resource, config }: { resource: ResourceSummary; config: UniversalAppConfig }) {
  const { L, lang, N } = useAppearance();
  const isInternal = resource.url.startsWith(INTERNAL_URL_PREFIX);

  const open = useCallback(() => {
    if (isInternal) {
      // مسیر درون‌اپی — پیشوند /app حذف و با همان helper کارت‌های ورودی ناوبری می‌شود
      navigateApp(resource.url.slice(INTERNAL_URL_PREFIX.length) || "/", config);
      return;
    }
    if (resource.url && typeof window !== "undefined") {
      window.open(resource.url, "_blank", "noopener,noreferrer");
    }
  }, [isInternal, resource.url, config]);

  return (
    <Card
      className="vodda-card--interactive vodda-tappable"
      style={{ display: "grid", gap: 11, borderRadius: 24, padding: 15, boxShadow: "0 0 6px rgba(46,54,34,.04)", cursor: "pointer" }}
      onClick={open}
      role="link"
      tabIndex={0}
      aria-label={L("گشودن منبع {title}").replace("{title}", N(resource.title))}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 11, minWidth: 0 }}>
        <span
          aria-hidden="true"
          style={{ width: 42, height: 42, display: "grid", placeItems: "center", flex: "0 0 42px", borderRadius: 14, color: colors.olive700, background: colors.olive50 }}
        >
          <Icon name={KIND_ICONS[resource.kind]} size={20} stroke={1.8} />
        </span>
        <div style={{ display: "grid", gap: 5, minWidth: 0, flex: 1 }}>
          <strong style={{ ...typography.title, color: colors.ink }}>{N(resource.title)}</strong>
          {resource.description ? (
            <span
              style={{
                ...typography.caption,
                color: colors.inkSecondary,
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: 2,
                overflow: "hidden",
              }}
            >
              {lang === "en" ? L(resource.description) : resource.description}
            </span>
          ) : null}
        </div>
        {!isInternal ? (
          <Icon name="arrowUpRight" size={15} stroke={2} style={{ color: colors.inkFaint, flexShrink: 0, marginTop: 2 }} />
        ) : null}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        {resource.category ? (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11.5,
              color: colors.inkSecondary,
              background: colors.sand100,
              border: `1px solid ${colors.sand200}`,
              borderRadius: radii.pill,
              padding: "3px 9px",
              whiteSpace: "nowrap",
            }}
          >
            <Icon name="book" size={12} stroke={2} style={{ color: colors.olive500 }} />
            {lang === "en" ? L(resource.category) : resource.category}
          </span>
        ) : null}
        <ResourceLevelBadge level={resource.level} />
        {resource.featured ? (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              minHeight: 22,
              padding: "3px 10px",
              borderRadius: radii.pill,
              color: colors.goldDark,
              background: colors.goldBackground,
              fontSize: 11,
              fontWeight: 800,
              whiteSpace: "nowrap",
            }}
          >
            <Icon name="sparkle" size={12} stroke={2} />
            {L("پیشنهادی")}
          </span>
        ) : null}
        {resource.tags.map((tag) => (
          <span
            key={tag}
            style={{
              display: "inline-flex",
              alignItems: "center",
              fontSize: 10.5,
              color: colors.inkMuted,
              background: colors.surfaceSoft,
              border: `1px solid ${colors.sand150}`,
              borderRadius: radii.pill,
              padding: "2px 8px",
              whiteSpace: "nowrap",
            }}
          >
            {lang === "en" ? L(tag) : tag}
          </span>
        ))}
      </div>
    </Card>
  );
}

export function ResourcesBrowseScreen({ config }: { config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L } = useAppearance();

  // فهرست منابع + فیلترها
  const [resources, setResources] = useState<ResourceSummary[]>([]);
  const [query, setQuery] = useState(""); // مقدار لحظه‌ای کادر جست‌وجو
  const [search, setSearch] = useState(""); // مقدار اعمال‌شده با تأخیر ۳۵۰ms
  const [category, setCategory] = useState<string>(ALL_CATEGORY);
  const [kind, setKind] = useState<ResourceKind | "">(ALL_KIND);
  const [level, setLevel] = useState<ResourceLevel>(ALL_LEVEL);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // باگ refresh-loop — پاسخ دیرهنگام/StrictMode نباید state را با دادهٔ کهنه بازنویسی کند
  const loadGeneration = useRef(0);

  const loadResources = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchResources(runtime, { category, kind, level, q: search });
      if (isStale()) return;
      setResources(rows);
    } catch (loadError) {
      if (isStale()) return;
      setResources([]);
      setError(messageOf(loadError));
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [runtime, category, kind, level, search]);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  // جست‌وجوی متنی با تأخیر ۳۵۰ میلی‌ثانیه — هر ضربهٔ کلید ری‌لود نمی‌زند
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const clearFilters = useCallback(() => {
    setQuery("");
    setCategory(ALL_CATEGORY);
    setKind(ALL_KIND);
    setLevel(ALL_LEVEL);
  }, []);

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg }}>
      <SectionHeader
        title={L("کتابخانهٔ منابع")}
        description={L("منابع معتبر برای هر گام مسیر قرآنی — از روخوانی تا تفسیر")}
      />

      {/* جست‌وجوی متنی — هم‌سبک کادر جستجوی LearnerSearchScreen */}
      <div style={{ position: "relative" }}>
        <Icon
          name="search"
          size={19}
          stroke={1.8}
          style={{ position: "absolute", zIndex: 1, insetInlineStart: 14, top: "50%", transform: "translateY(-50%)", color: colors.inkMuted }}
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={L("جست‌وجو در منابع…")}
          className="vodda-input"
          style={{
            width: "100%",
            minHeight: 50,
            padding: "11px 42px 11px 14px",
            border: 0,
            borderRadius: 16,
            outline: "none",
            color: colors.ink,
            background: colors.surface,
            boxShadow: "0 0 6px rgba(46,54,34,.06)",
            fontFamily: typography.fontFamily,
            ...typography.body,
          }}
          aria-label={L("جست‌وجوی منابع")}
        />
      </div>

      {/* فیلتر دسته‌بندی — دسته‌های رسمی کتابخانه (تک‌انتخابی) */}
      <div style={{ display: "grid", gap: 7 }}>
        <ChipRowLabel>{L("دسته‌بندی")}</ChipRowLabel>
        <div style={{ display: "flex", gap: 6, flexWrap: "nowrap", overflowX: "auto", paddingBottom: 2 }}>
          <button type="button" aria-pressed={category === ALL_CATEGORY} onClick={() => setCategory(ALL_CATEGORY)} style={filterChipStyle(category === ALL_CATEGORY)}>
            {L("همهٔ دسته‌ها")}
          </button>
          {RESOURCE_CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={category === item}
              onClick={() => setCategory(item)}
              style={filterChipStyle(category === item)}
            >
              {L(item)}
            </button>
          ))}
        </div>
      </div>

      {/* فیلتر نوع منبع (تک‌انتخابی) */}
      <div style={{ display: "grid", gap: 7 }}>
        <ChipRowLabel>{L("نوع")}</ChipRowLabel>
        <div style={{ display: "flex", gap: 6, flexWrap: "nowrap", overflowX: "auto", paddingBottom: 2 }}>
          <button type="button" aria-pressed={kind === ALL_KIND} onClick={() => setKind(ALL_KIND)} style={filterChipStyle(kind === ALL_KIND)}>
            {L("همه")}
          </button>
          {RESOURCE_KINDS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={kind === item.key}
              onClick={() => setKind(item.key)}
              style={filterChipStyle(kind === item.key)}
            >
              {L(item.label)}
            </button>
          ))}
        </div>
      </div>

      {/* فیلتر سطح (تک‌انتخابی) */}
      <div style={{ display: "grid", gap: 7 }}>
        <ChipRowLabel>{L("سطح")}</ChipRowLabel>
        <div style={{ display: "flex", gap: 6, flexWrap: "nowrap", overflowX: "auto", paddingBottom: 2 }}>
          <button type="button" aria-pressed={level === ALL_LEVEL} onClick={() => setLevel(ALL_LEVEL)} style={filterChipStyle(level === ALL_LEVEL)}>
            {L("همهٔ سطوح")}
          </button>
          {RESOURCE_LEVELS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={level === item.key}
              onClick={() => setLevel(level === item.key ? ALL_LEVEL : item.key)}
              style={filterChipStyle(level === item.key)}
            >
              {L(item.label)}
            </button>
          ))}
        </div>
      </div>

      {loading ? <LoadingState label={L("در حال دریافت منابع…")} /> : null}
      {!loading && error ? (
        <ErrorState
          title={L("دریافت منابع ناموفق بود")}
          description={L(error)}
          action={<Button onClick={() => void loadResources()}>{L("تلاش دوباره")}</Button>}
        />
      ) : null}
      {!loading && !error && resources.length === 0 ? (
        <EmptyState
          illustration={<IllustrationQalam />}
          title={L("منابعی با این فیلترها پیدا نشد")}
          description={L("فیلترها را پاک کنید یا عبارت دیگری بیازمایید؛ منابع تازه به‌مرور اضافه می‌شوند.")}
          action={
            <Button variant="secondary" onClick={clearFilters} style={{ minWidth: 200 }}>
              {L("پاک‌کردن فیلترها")}
            </Button>
          }
        />
      ) : null}
      {!loading && !error && resources.length > 0 ? (
        <div style={{ display: "grid", gap: spacing.md }}>
          {resources.map((resource) => (
            <ResourceCard key={resource.id} resource={resource} config={config} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
