"use client";

/* مسیر شروع — ویزارد سه‌قدمی «مسیر شروع» (فاز ۰):
 * قدم ۱ هدف (یادگیری/تدریس) ← قدم ۲ دسته (کاتالوگ رسمی، کش‌شده) ← قدم ۳ موضوع (فیلتر سبک).
 * پایان مسیر: قرآن‌آموز به صفحهٔ اساتید همان موضوع می‌رسد (لینک عمیق به دسته‌ها با موضوع
 * پیش‌انتخابی) و استادِ آینده به فرم ثبت‌نام تدریس هدایت می‌شود. */

import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import {
  Button,
  Card,
  EmptyState,
  Icon,
  IconBadge,
  Input,
  LoadingState,
  colors,
  gradients,
  radii,
  shadows,
  spacing,
  typography,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { messageOf } from "../../ui/errorMessage";
import { localizedDigits } from "../../ui/persian";
import { getCatalog } from "../dispatch/api";
import {
  groupCatalog,
  type CatalogCategory,
  type CatalogTopic,
} from "@/lib/category";

/** فرم ثبت‌نام استاد — مسیر موجود ثبت‌نام تدریس (پنل وب، بیرون از پوستهٔ اپ). */
const TEACHER_REGISTER_PATH = "/panel/teacher/register";

type WizardGoal = "learn" | "teach";

const stepCount = 3;

const oneLineClamp: CSSProperties = {
  display: "-webkit-box",
  WebkitLineClamp: 1,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
};

/* ───────────── سربرگ گام‌ها — نقطه‌های پیشرفت + دکمهٔ گام قبل ───────────── */

function StepHeader({
  step,
  onBack,
}: {
  step: number;
  onBack: () => void;
}) {
  const { L, lang } = useAppearance();
  const stepLabels = [L("هدف"), L("دسته"), L("موضوع")];
  return (
    <header style={{ display: "grid", gap: 10, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        {step > 1 ? (
          <button
            type="button"
            onClick={onBack}
            className="vodda-tappable"
            aria-label={L("بازگشت")}
            style={{
              flex: "0 0 auto",
              width: 44,
              height: 44,
              display: "grid",
              placeItems: "center",
              padding: 0,
              border: `1px solid ${colors.sand200}`,
              borderRadius: "50%",
              background: colors.surface,
              color: colors.inkSecondary,
              cursor: "pointer",
            }}
          >
            <span aria-hidden="true" style={{ display: "inline-flex", transform: "scaleX(-1)" }}>
              <Icon name="chevronL" size={17} />
            </span>
          </button>
        ) : null}
        <div
          role="group"
          aria-label={L("قدم {n} از ۳").replace("{n}", localizedDigits(step, lang))}
          style={{ display: "flex", alignItems: "center", gap: 7, flex: 1, minWidth: 0 }}
        >
          {Array.from({ length: stepCount }).map((_, index) => {
            const value = index + 1;
            const done = value < step;
            const current = value === step;
            return (
              <span
                key={value}
                aria-hidden="true"
                style={{
                  flex: current ? "0 0 26px" : "0 0 9px",
                  height: 9,
                  borderRadius: radii.pill,
                  background: current ? colors.olive600 : done ? colors.olive300 : colors.sand200,
                  transition: "flex-basis 180ms ease, background 180ms ease",
                }}
              />
            );
          })}
        </div>
        <span style={{ flex: "0 0 auto", fontSize: 11, fontWeight: 800, color: colors.inkMuted, whiteSpace: "nowrap" }}>
          {L("قدم {n} از ۳").replace("{n}", localizedDigits(step, lang))}
        </span>
      </div>
      <nav aria-label={L("مسیر شروع")} style={{ display: "flex", gap: 12, minWidth: 0 }}>
        {stepLabels.map((label, index) => {
          const value = index + 1;
          const done = value < step;
          const current = value === step;
          return (
            <span
              key={label}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: 10.5,
                fontWeight: current || done ? 800 : 600,
                color: current ? colors.olive700 : done ? colors.olive600 : colors.inkFaint,
                whiteSpace: "nowrap",
              }}
            >
              {done ? <Icon name="check" size={11} stroke={2.6} /> : null}
              {label}
            </span>
          );
        })}
      </nav>
    </header>
  );
}

function StepIntro({ title, subtitle }: { title: string; subtitle: string }) {
  const { L } = useAppearance();
  return (
    <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
      <h2 style={{ ...typography.sectionTitle, margin: 0, color: colors.ink }}>{L(title)}</h2>
      <span style={{ ...typography.caption, color: colors.inkMuted }}>{L(subtitle)}</span>
    </div>
  );
}

/* ───────────── قدم ۱ — دو کارت بزرگ هدف ───────────── */

function GoalCards({
  value,
  onSelect,
}: {
  value: WizardGoal | null;
  onSelect: (goal: WizardGoal) => void;
}) {
  const { L } = useAppearance();
  const options: Array<{ value: WizardGoal; icon: "quran" | "award"; title: string; description: string }> = [
    {
      value: "learn",
      icon: "quran",
      title: L("می‌خواهم قرآن یاد بگیرم"),
      description: L("یافتن استاد، رزرو جلسه و شروع یادگیری"),
    },
    {
      value: "teach",
      icon: "award",
      title: L("می‌خواهم تدریس کنم"),
      description: L("ثبت‌نام به‌عنوان استاد و مدیریت خدمات و جلسات"),
    },
  ];
  return (
    <div
      role="radiogroup"
      aria-label={L("هدف شما چیست؟")}
      style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, minWidth: 0 }}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(option.value)}
            className="vodda-card vodda-card--interactive vodda-tappable"
            style={{
              display: "grid",
              justifyItems: "start",
              gap: 8,
              minHeight: 132,
              padding: 16,
              textAlign: "start",
              borderRadius: 20,
              border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand150}`,
              background: active ? `linear-gradient(150deg, ${colors.olive50}, ${colors.surface})` : colors.surface,
              boxShadow: active ? "0 6px 18px rgba(94,110,67,.14)" : shadows.xs,
              color: colors.ink,
              fontFamily: typography.fontFamily,
              cursor: "pointer",
              minWidth: 0,
              animation: "vodda-enter .32s ease-out both",
              animationDelay: `${index * 60}ms`,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 46,
                height: 46,
                display: "grid",
                placeItems: "center",
                borderRadius: 15,
                background: active ? colors.olive600 : colors.olive100,
                color: active ? colors.onOlive : colors.olive700,
              }}
            >
              <Icon name={option.icon} size={23} />
            </span>
            <strong style={{ fontSize: 14.5, fontWeight: 800, color: active ? colors.olive700 : colors.ink, lineHeight: 1.6 }}>
              {option.title}
            </strong>
            <span style={{ ...typography.caption, color: colors.inkMuted, lineHeight: 1.7 }}>{option.description}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ───────────── قدم ۲ — چیپ‌های دسته‌ها ───────────── */

function CategoryChips({
  categories,
  value,
  onSelect,
}: {
  categories: CatalogCategory[];
  value: string | null;
  onSelect: (category: string) => void;
}) {
  const { L, lang } = useAppearance();
  return (
    <div
      role="radiogroup"
      aria-label={L("در کدام دسته؟")}
      style={{ display: "flex", flexWrap: "wrap", gap: 9, minWidth: 0 }}
    >
      {categories.map((item, index) => {
        const active = item.category === value;
        return (
          <button
            key={item.category}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(item.category)}
            className="vodda-tappable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              minHeight: 46,
              padding: "9px 15px",
              borderRadius: radii.pill,
              border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand200}`,
              background: active ? colors.olive50 : colors.surface,
              boxShadow: active ? "0 3px 10px rgba(94,110,67,.12)" : "none",
              color: active ? colors.olive700 : colors.ink,
              fontFamily: typography.fontFamily,
              fontSize: 12.5,
              fontWeight: 800,
              cursor: "pointer",
              animation: "vodda-enter .3s ease-out both",
              animationDelay: `${index * 30}ms`,
              maxWidth: "100%",
            }}
          >
            {active ? <Icon name="check" size={14} stroke={2.4} /> : <Icon name="quran" size={14} style={{ color: colors.olive500 }} />}
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 190 }}>
              {L(item.category)}
            </span>
            <span
              style={{
                padding: "1.5px 8px",
                borderRadius: radii.pill,
                background: active ? colors.olive100 : colors.sand100,
                color: active ? colors.olive700 : colors.inkMuted,
                fontSize: 10,
                fontWeight: 800,
                whiteSpace: "nowrap",
              }}
            >
              {L("{n} موضوع").replace("{n}", localizedDigits(item.topics.length, lang))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ───────────── قدم ۳ — فهرست موضوعات با فیلتر سبک ───────────── */

function TopicList({
  topics,
  value,
  onSelect,
}: {
  topics: CatalogTopic[];
  value: number | null;
  onSelect: (topicId: number) => void;
}) {
  const { L } = useAppearance();
  return (
    <div role="radiogroup" aria-label={L("کدام موضوع؟")} style={{ display: "grid", gap: 8, minWidth: 0 }}>
      {topics.map((topic, index) => {
        const active = topic.id === value;
        return (
          <button
            key={topic.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(topic.id)}
            className="vodda-tappable"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              width: "100%",
              minHeight: 58,
              padding: "10px 13px",
              textAlign: "start",
              borderRadius: 16,
              border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand150}`,
              background: active ? colors.olive50 : colors.surface,
              boxShadow: shadows.xs,
              color: colors.ink,
              fontFamily: typography.fontFamily,
              cursor: "pointer",
              minWidth: 0,
              animation: "vodda-enter .28s ease-out both",
              animationDelay: `${Math.min(index * 25, 220)}ms`,
            }}
          >
            <IconBadge icon="quran" tone={active ? "olive" : "gold"} size={40} />
            <span style={{ minWidth: 0, flex: 1, display: "grid", gap: 1 }}>
              <strong style={{ fontSize: 13, fontWeight: 800, color: active ? colors.olive700 : colors.ink }}>
                {L(topic.title)}
              </strong>
              {topic.description ? (
                <span style={{ ...typography.caption, color: colors.inkMuted, ...oneLineClamp }}>
                  {L(topic.description)}
                </span>
              ) : null}
            </span>
            <span
              aria-hidden="true"
              style={{
                flex: "0 0 22px",
                width: 22,
                height: 22,
                display: "grid",
                placeItems: "center",
                borderRadius: "50%",
                border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand200}`,
                background: active ? colors.olive600 : colors.surface,
                color: colors.onOlive,
              }}
            >
              {active ? <Icon name="check" size={12} stroke={2.6} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ───────────── خطای دریافت کاتالوگ ───────────── */

function CatalogErrorCard({ description, onRetry }: { description: string; onRetry: () => void }) {
  const { L } = useAppearance();
  return (
    <Card elevated style={{ display: "grid", gap: spacing.md, textAlign: "center", padding: spacing.huge }}>
      <IconBadge icon="info" tone="clay" size={52} />
      <strong style={{ ...typography.title, color: colors.ink }}>{L("دریافت دسته‌بندی ناموفق بود")}</strong>
      <span style={{ ...typography.caption, color: colors.inkMuted }}>{description}</span>
      <Button variant="secondary" onClick={onRetry}>{L("تلاش دوباره")}</Button>
    </Card>
  );
}

function WizardFooter({ children }: { children: ReactNode }) {
  return <div style={{ display: "grid", gap: 10, minWidth: 0 }}>{children}</div>;
}

/* ───────────── خودِ صفحهٔ ویزارد ───────────── */

export type StartWizardScreenProps = {
  config: UniversalAppConfig;
};

export function StartWizardScreen({ config }: StartWizardScreenProps) {
  const runtime = usePlatform();
  const { L, lang } = useAppearance();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [goal, setGoal] = useState<WizardGoal | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  /* کاتالوگ رسمی — getCatalog خودش کش ۵ دقیقه‌ای دارد؛ ویزارد هم نتیجه را نگه می‌دارد */
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getCatalog(runtime)
      .then((rows) => {
        if (!active) return;
        setCategories(groupCatalog(rows));
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(messageOf(reason, L("فهرست دسته‌ها دریافت نشد.")));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [runtime, reloadKey]);

  const selectedCategory = useMemo(
    () => categories.find((item) => item.category === category) ?? null,
    [categories, category],
  );

  /* فیلتر سبک موضوعات — تطبیق includes روی عنوان و توضیح (سمت کلاینت) */
  const visibleTopics = useMemo(() => {
    const topics = selectedCategory?.topics ?? [];
    const needle = query.trim();
    if (!needle) return topics;
    return topics.filter(
      (topic) => topic.title.includes(needle) || (topic.description ?? "").includes(needle),
    );
  }, [selectedCategory, query]);

  const selectedTopic = useMemo(
    () => selectedCategory?.topics.find((topic) => topic.id === topicId) ?? null,
    [selectedCategory, topicId],
  );

  function backToPreviousStep() {
    if (step === 3) {
      setStep(2);
      setQuery("");
      return;
    }
    if (step === 2) {
      setStep(1);
      setCategory(null);
      setTopicId(null);
    }
  }

  function selectGoal(next: WizardGoal) {
    setGoal(next);
    setStep(2);
  }

  function selectCategory(next: string) {
    setCategory(next);
    setTopicId(null);
    setQuery("");
    setStep(3);
  }

  /** پایان مسیر — قرآن‌آموز به اساتید همان موضوع، مسیر تدریس به فرم ثبت‌نام استاد. */
  function finish() {
    if (!goal || !selectedCategory || topicId === null) return;
    if (goal === "teach") {
      if (typeof window !== "undefined") window.location.assign(TEACHER_REGISTER_PATH);
      return;
    }
    navigateApp(
      `/category?name=${encodeURIComponent(selectedCategory.category)}&topic=${encodeURIComponent(String(topicId))}`,
      config,
    );
  }

  const stepTitle =
    step === 1 ? "هدف شما چیست؟" : step === 2 ? "در کدام دسته؟" : "کدام موضوع؟";
  const stepSubtitle =
    step === 1
      ? "یکی از دو مسیر را انتخاب کنید؛ هر زمان می‌توانید برگردید."
      : step === 2
        ? "دستهٔ دلخواه خود را از فهرست رسمی وُدّا برگزینید."
        : "موضوع دقیق یادگیری خود را در همین دسته انتخاب کنید.";

  const canFinish = Boolean(goal && selectedCategory && topicId !== null);

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg, minWidth: 0 }}>
      <StepHeader step={step} onBack={backToPreviousStep} />

      <StepIntro title={stepTitle} subtitle={stepSubtitle} />

      {step === 1 ? (
        <GoalCards value={goal} onSelect={selectGoal} />
      ) : null}

      {step === 2 ? (
        loading && categories.length === 0 ? (
          <LoadingState label={L("در حال دریافت دسته‌ها…")} />
        ) : error && categories.length === 0 ? (
          <CatalogErrorCard description={error} onRetry={() => setReloadKey((value) => value + 1)} />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={<Icon name="grid" size={30} />}
            title={L("دریافت دسته‌بندی ناموفق بود")}
            description={L("فهرست دسته‌ها دریافت نشد.")}
          />
        ) : (
          <CategoryChips categories={categories} value={category} onSelect={selectCategory} />
        )
      ) : null}

      {step === 3 ? (
        <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
          {selectedCategory ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
                padding: "9px 13px",
                borderRadius: 13,
                background: gradients.cream,
                border: `1px solid ${colors.goldSoft}`,
                minWidth: 0,
              }}
            >
              <Icon name="grid" size={14} style={{ color: colors.goldDark }} />
              <span style={{ fontSize: 11.5, fontWeight: 800, color: colors.goldDark }}>
                {L("دستهٔ انتخابی")}:
              </span>
              <strong style={{ minWidth: 0, fontSize: 11.5, fontWeight: 800, color: colors.ink, overflowWrap: "anywhere" }}>
                {L(selectedCategory.category)}
              </strong>
              <span
                style={{
                  marginInlineStart: "auto",
                  padding: "1.5px 8px",
                  borderRadius: radii.pill,
                  background: colors.goldBackground,
                  border: `1px solid ${colors.goldSoft}`,
                  color: colors.goldDark,
                  fontSize: 10,
                  fontWeight: 800,
                  whiteSpace: "nowrap",
                }}
              >
                {L("{n} موضوع").replace("{n}", localizedDigits(selectedCategory.topics.length, lang))}
              </span>
            </div>
          ) : null}

          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={L("جستجوی موضوع…")}
            aria-label={L("جستجوی موضوع…")}
            style={{ minHeight: 46 }}
          />

          {visibleTopics.length === 0 ? (
            <EmptyState
              icon={<Icon name="search" size={28} />}
              title={L("موضوعی با این عبارت پیدا نشد")}
              description={L("عبارت دیگری را امتحان کنید یا دستهٔ دیگری را انتخاب کنید.")}
            />
          ) : (
            <TopicList topics={visibleTopics} value={topicId} onSelect={setTopicId} />
          )}
        </div>
      ) : null}

      {/* CTA پایانی — در قدم ۳؛ متن دکمه بر پایهٔ هدف انتخابی */}
      {step === 3 ? (
        <WizardFooter>
          {selectedTopic && goal === "learn" ? (
            <span style={{ ...typography.caption, color: colors.inkMuted, ...oneLineClamp }}>
              {L("اساتیدِ «{topic}» در دستهٔ {category}")
                .replace("{topic}", L(selectedTopic.title))
                .replace("{category}", L(selectedCategory?.category ?? ""))}
            </span>
          ) : null}
          {selectedTopic && goal === "teach" ? (
            <span style={{ ...typography.caption, color: colors.inkMuted, ...oneLineClamp }}>
              {L("فرم ثبت‌نام استاد در پنل وب باز می‌شود.")}
            </span>
          ) : null}
          <Button fullWidth disabled={!canFinish} onClick={finish}>
            <Icon name={goal === "teach" ? "award" : "users"} size={16} />
            {goal === "teach" ? L("ثبت‌نام تدریس در وُدّا") : L("مشاهدهٔ اساتید این خدمت")}
          </Button>
          {!canFinish ? (
            <span style={{ ...typography.caption, color: colors.inkFaint, textAlign: "center" }}>
              {L("برای ادامه، یک موضوع را انتخاب کنید.")}
            </span>
          ) : null}
        </WizardFooter>
      ) : null}
    </section>
  );
}
