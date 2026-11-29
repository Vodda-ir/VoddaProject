"use client";

/* آزمون تعیین سطح (فاز دو — بند ۴) — سه حالت: معرفی، پرسش‌به‌پرسش، نتیجه.
 * GET /me/placement وضعیت دسترسی و پرسش‌ها را می‌دهد؛ پاسخ‌ها در state محلی
 * نگه داشته می‌شوند و در پایان با POST /me/placement ثبت می‌شوند (choice
 * اندیس ۰-مبنا). نتیجه نشان سطح + دقت کل + نمرهٔ هر مهارت دارد و دو مسیر
 * «پروفایل یادگیری» و «جستجوی استاد» را پیشنهاد می‌دهد. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import {
  Button,
  Card,
  ErrorState,
  Icon,
  IconBadge,
  LoadingState,
  SectionHeader,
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
import { formatAppDateTime } from "../../ui/jalali";
import { getPlacementAccess, submitPlacement } from "./api";
import { LevelBadge, SkillChip, SkillScoreRow } from "./elements";
import type { PlacementAccess, PlacementAttempt } from "./types";

type PlacementPhase = "loading" | "intro" | "blocked" | "quiz" | "result" | "error";

const PLACEMENT_TIPS = [
  "پاسخ اشتباه نمرهٔ منفی ندارد",
  "با تأیید هر پاسخ می‌توانید جلو بروید",
  "پس از آزمون، سطح شما در پروفایل یادگیری ثبت می‌شود",
] as const;

export function PlacementTestScreen({ config }: { config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang } = useAppearance();

  const [phase, setPhase] = useState<PlacementPhase>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [access, setAccess] = useState<PlacementAccess | null>(null);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<PlacementAttempt | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // باگ refresh-loop — اجرای دوبارهٔ StrictMode نباید state را با دادهٔ کهنه بازنویسی کند.
  const loadGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setPhase("loading");
    setLoadError(null);
    try {
      const next = await getPlacementAccess(runtime);
      if (isStale()) return;
      setAccess(next);
      if (!next.eligible) setPhase("blocked");
      else if (next.questions.length > 0) setPhase("intro");
      else setPhase("error");
    } catch (reason) {
      if (isStale()) return;
      setLoadError(messageOf(reason, "دریافت آزمون ناموفق بود. دوباره تلاش کنید."));
      setPhase("error");
    }
  }, [runtime]);

  useEffect(() => {
    void load();
  }, [load]);

  const questions = useMemo(() => access?.questions ?? [], [access]);
  const question = questions[current] ?? null;
  const isLast = questions.length > 0 && current === questions.length - 1;
  const answered = question !== null && answers[question.id] !== undefined;

  function startQuiz() {
    setCurrent(0);
    setAnswers({});
    setSubmitError(null);
    setPhase("quiz");
  }

  function selectChoice(choice: number) {
    if (!question || submitting) return;
    setAnswers((previous) => ({ ...previous, [question.id]: choice }));
  }

  function goBack() {
    setCurrent((value) => Math.max(0, value - 1));
  }

  function goForward() {
    setCurrent((value) => Math.min(value + 1, Math.max(0, questions.length - 1)));
  }

  async function finishQuiz() {
    if (!access || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = access.questions
        .filter((item) => answers[item.id] !== undefined)
        .map((item) => ({ questionId: item.id, choice: answers[item.id] as number }));
      const next = await submitPlacement(runtime, payload);
      setResult(next);
      setPhase("result");
    } catch (reason) {
      setSubmitError(messageOf(reason, "ثبت پاسخ‌ها ناموفق بود. دوباره تلاش کنید."));
    } finally {
      setSubmitting(false);
    }
  }

  function exitToProfile() {
    navigateApp("/learning", config);
  }

  /* بازگشت معرفی آزمون — مثل دکمهٔ بازگشت سربرگ اپ، به مسیر قبلی. */
  function backToPreviousScreen() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
      return;
    }
    navigateApp("/profile", config);
  }

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: spacing.lg, minWidth: 0 }}>
      {phase === "loading" ? <LoadingState label={L("در حال آماده‌سازی آزمون…")} /> : null}

      {phase === "error" ? (
        <ErrorState
          title={L("دریافت آزمون ناموفق بود")}
          description={loadError ? L(loadError) : L("دریافت آزمون ناموفق بود. دوباره تلاش کنید.")}
          action={<Button onClick={() => void load()}>{L("تلاش دوباره")}</Button>}
        />
      ) : null}

      {/* ── حالت معرفی آزمون ── */}
      {phase === "intro" ? (
        <>
          <SectionHeader
            title={L("آزمون تعیین سطح")}
            description={L("سطح فعلی خود را بسنجید")}
          />
          <Card elevated className="vodda-enter" style={{ display: "grid", gap: spacing.lg }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: spacing.md, minWidth: 0 }}>
              <IconBadge icon="award" tone="olive" size={48} />
              <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                <strong style={{ ...typography.sectionTitle, color: colors.ink }}>{L("سنجش سطح قرآنی شما")}</strong>
                <span style={{ ...typography.bodySmall, color: colors.inkMuted, lineHeight: 2 }}>
                  {L("۱۲ پرسش چهارگزینه‌ای دربارهٔ روخوانی، تجوید، حفظ و مفاهیم قرآن — حدود ۳ دقیقه")}
                </span>
              </div>
            </div>

            <div style={{ display: "grid", gap: spacing.md, paddingTop: spacing.md, borderTop: `1px dashed ${colors.sand200}` }}>
              {PLACEMENT_TIPS.map((tip) => (
                <div key={tip} style={{ display: "flex", alignItems: "flex-start", gap: spacing.sm }}>
                  <Icon name="checkCircle" size={16} stroke={2} style={{ color: colors.olive600, flex: "0 0 auto", marginTop: 3 }} />
                  <span style={{ ...typography.bodySmall, color: colors.inkSecondary }}>{L(tip)}</span>
                </div>
              ))}
            </div>
          </Card>

          <div style={{ display: "grid", gap: spacing.sm }}>
            <Button fullWidth onClick={startQuiz}>
              <Icon name="play" size={16} />
              {L("شروع آزمون")}
            </Button>
            <Button variant="secondary" fullWidth onClick={backToPreviousScreen}>
              {L("بازگشت")}
            </Button>
          </div>
        </>
      ) : null}

      {/* ── حالت مسدود — آزمون فاصله‌دار ── */}
      {phase === "blocked" && access ? (
        <Card elevated className="vodda-enter" style={{ display: "grid", gap: spacing.md, justifyItems: "center", textAlign: "center", padding: spacing.xxl }}>
          <IconBadge icon="clock" tone="gold" size={52} />
          <strong style={{ ...typography.sectionTitle, color: colors.ink }}>{L("فعلاً امکان آزمون مجدد نیست")}</strong>
          <span style={{ ...typography.bodySmall, color: colors.inkMuted, lineHeight: 2 }}>
            {access.nextAllowedAt
              ? L("آزمون بعدی از {date} باز می‌شود").replace(
                  "{date}",
                  formatAppDateTime(access.nextAllowedAt, lang, { withTime: false }),
                )
              : L("به‌زودی امکان آزمون مجدد فراهم می‌شود")}
          </span>

          {access.lastAttempt ? (
            <div
              style={{
                width: "100%",
                display: "grid",
                gap: 9,
                justifyItems: "center",
                padding: spacing.lg,
                marginTop: spacing.xs,
                borderRadius: 16,
                background: colors.surfaceSoft,
                border: `1px dashed ${colors.sand200}`,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 800, color: colors.inkSecondary }}>{L("آخرین نتیجهٔ شما")}</span>
              <LevelBadge level={access.lastAttempt.level} />
              <strong style={{ ...typography.body, color: colors.ink }}>
                {L("دقت کل: {n}٪").replace("{n}", localizedDigits(Math.round(access.lastAttempt.percent), lang))}
              </strong>
              <span style={{ ...typography.caption, color: colors.inkMuted }}>
                {L("{a} از {b} پاسخ درست")
                  .replace("{a}", localizedDigits(access.lastAttempt.score, lang))
                  .replace("{b}", localizedDigits(access.lastAttempt.total, lang))}
              </span>
              {access.lastAttempt.createdAt ? (
                <span style={{ ...typography.caption, color: colors.inkFaint }}>
                  {formatAppDateTime(access.lastAttempt.createdAt, lang, { withTime: false })}
                </span>
              ) : null}
            </div>
          ) : null}

          <Button variant="secondary" fullWidth onClick={exitToProfile}>
            {L("مشاهدهٔ پروفایل یادگیری")}
          </Button>
        </Card>
      ) : null}

      {/* ── حالت پرسش‌به‌پرسش ── */}
      {phase === "quiz" && question ? (
        <>
          <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, flexWrap: "wrap" }}>
              <strong style={{ ...typography.title, color: colors.ink }}>
                {L("پرسش {a} از {b}")
                  .replace("{a}", localizedDigits(current + 1, lang))
                  .replace("{b}", localizedDigits(questions.length, lang))}
              </strong>
              <SkillChip skill={question.skill} />
            </div>
            {/* میلهٔ پیشرفت — همان الگوی میلهٔ نمرهٔ چندعاملی اپ */}
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={questions.length}
              aria-valuenow={current + 1}
              aria-label={L("پرسش {a} از {b}")
                .replace("{a}", localizedDigits(current + 1, lang))
                .replace("{b}", localizedDigits(questions.length, lang))}
              style={{ height: 8, borderRadius: 999, background: colors.sand150, overflow: "hidden" }}
            >
              <div
                style={{
                  width: `${Math.round(((current + 1) / questions.length) * 100)}%`,
                  height: "100%",
                  borderRadius: 999,
                  background: gradients.oliveBtn,
                  transition: "width 300ms ease",
                }}
              />
            </div>
          </div>

          <Card elevated style={{ display: "grid", gap: spacing.lg }}>
            <p
              style={{
                ...typography.body,
                margin: 0,
                fontSize: 16,
                fontWeight: 700,
                lineHeight: 2,
                color: colors.ink,
              }}
            >
              {L(question.prompt)}
            </p>

            <div role="radiogroup" aria-label={L("گزینه‌های پاسخ")} style={{ display: "grid", gap: 9, minWidth: 0 }}>
              {question.options.map((option, index) => {
                const active = answers[question.id] === index;
                return (
                  <button
                    key={index}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => selectChoice(index)}
                    className="vodda-tappable"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 11,
                      width: "100%",
                      minHeight: 56,
                      padding: "12px 14px",
                      textAlign: "start",
                      borderRadius: 16,
                      border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand150}`,
                      background: active ? colors.olive50 : colors.surface,
                      boxShadow: shadows.xs,
                      color: colors.ink,
                      fontFamily: typography.fontFamily,
                      cursor: submitting ? "not-allowed" : "pointer",
                      minWidth: 0,
                    }}
                  >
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
                    <span style={{ minWidth: 0, fontSize: 14, fontWeight: active ? 800 : 600, lineHeight: 1.9 }}>
                      {L(option)}
                    </span>
                  </button>
                );
              })}
            </div>

            {submitError ? (
              <div
                role="alert"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: spacing.sm,
                  padding: spacing.md,
                  borderRadius: radii.md,
                  background: colors.dangerBackground,
                  color: colors.danger,
                  ...typography.bodySmall,
                }}
              >
                <Icon name="info" size={17} />
                {L(submitError)}
              </div>
            ) : null}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: spacing.sm }}>
              <Button variant="secondary" onClick={goBack} disabled={current === 0 || submitting}>
                {L("قبلی")}
              </Button>
              {isLast ? (
                <Button loading={submitting} disabled={!answered} onClick={() => void finishQuiz()}>
                  <Icon name="checkCircle" size={16} />
                  {L("پایان آزمون")}
                </Button>
              ) : (
                <Button disabled={!answered || submitting} onClick={goForward}>
                  {L("بعدی")}
                </Button>
              )}
            </div>
          </Card>
        </>
      ) : null}

      {/* ── حالت نتیجه ── */}
      {phase === "result" && result ? (
        <>
          <SectionHeader
            title={L("نتیجهٔ آزمون")}
            description={L("سطح شما در پروفایل یادگیری ثبت شد")}
          />

          <Card elevated className="vodda-enter" style={{ display: "grid", gap: 10, justifyItems: "center", textAlign: "center", padding: spacing.xxl }}>
            <IconBadge icon="award" tone="gold" size={52} />
            <LevelBadge level={result.level} size="lg" />
            <strong style={{ ...typography.heading, color: colors.ink }}>
              {L("دقت کل: {n}٪").replace("{n}", localizedDigits(Math.round(result.percent), lang))}
            </strong>
            <span style={{ ...typography.bodySmall, color: colors.inkMuted }}>
              {L("{a} از {b} پاسخ درست")
                .replace("{a}", localizedDigits(result.score, lang))
                .replace("{b}", localizedDigits(result.total, lang))}
            </span>
          </Card>

          {result.skillScores.length > 0 ? (
            <Card style={{ display: "grid", gap: spacing.lg }}>
              <strong style={{ ...typography.title, color: colors.ink }}>{L("عملکرد هر مهارت")}</strong>
              {result.skillScores.map((row) => (
                <SkillScoreRow key={row.skill} skill={row.skill} correct={row.correct} total={row.total} percent={row.percent} />
              ))}
            </Card>
          ) : null}

          <div style={{ display: "grid", gap: spacing.sm }}>
            <Button fullWidth onClick={exitToProfile}>
              <Icon name="quran" size={17} />
              {L("مشاهدهٔ پروفایل یادگیری")}
            </Button>
            <Button variant="secondary" fullWidth onClick={() => navigateApp("/search", config)}>
              <Icon name="search" size={17} />
              {L("جستجوی استاد مناسب")}
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
