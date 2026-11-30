"use client";

/* پروفایل یادگیری (فاز دو — بند ۴) — کارنامهٔ قرآن‌آموز:
 * سطح فعلی و منشأ آن، نمرهٔ مهارت‌های آخرین آزمون، اهداف یادگیری،
 * علاقه‌مندی‌های آزاد، هدف هفتگی و کارنامهٔ جلسات/سطوح.
 * داده از GET /me/learning-profile می‌آید و ذخیره با PUT با «تغییرات» صریح
 * انجام می‌شود (الگوی ذخیره + اعلان فرم ویرایش پروفایل). */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Icon,
  IconBadge,
  IllustrationQalam,
  Input,
  LoadingState,
  MetricTile,
  colors,
  radii,
  spacing,
  typography,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { messageOf } from "../../ui/errorMessage";
import { localizedDigits } from "../../ui/persian";
import { formatAppDateTime } from "../../ui/jalali";
import { showToast } from "../../ui/toast";
import { getLearningProfile, updateLearningProfile } from "./api";
import { CardTitleRow, LevelBadge, LevelSourceChip, SkillScoreRow } from "./elements";
import type { LearningProfilePatch, LearningProfilePayload } from "./types";

/* ── ثابت‌های صفحه ── */

/** سقف علاقه‌مندی‌ها — مطابق قرارداد (حداکثر ۱۰). */
const MAX_INTERESTS = 10;

/** مجموعهٔ ثابت اهداف یادگیری — مقادیر ذخیره‌شده در بک‌اند همین متن‌های فارسی‌اند. */
const GOAL_OPTIONS = ["روخوانی", "تجوید", "حفظ", "فهم و مفاهیم", "مصحح‌خوانی", "تلاوت"] as const;

/** گزینه‌های هدف هفتگی (دقیقه). */
const WEEKLY_OPTIONS = [30, 60, 120, 240, 480] as const;

export function LearningProfileScreen({ config }: { config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang } = useAppearance();

  const [payload, setPayload] = useState<LearningProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // پیش‌نویس ویرایش — تا «ذخیرهٔ تغییرات» فقط در state محلی است
  const [goals, setGoals] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [weeklyTargetMinutes, setWeeklyTargetMinutes] = useState(60);
  const [interestInput, setInterestInput] = useState("");
  const [interestHint, setInterestHint] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setLoading(true);
    setLoadError(null);
    try {
      const next = await getLearningProfile(runtime);
      if (isStale()) return;
      setPayload(next);
      setGoals(next.profile.goals);
      setInterests(next.profile.interests);
      setWeeklyTargetMinutes(next.profile.weeklyTargetMinutes);
    } catch (reason) {
      if (isStale()) return;
      setLoadError(messageOf(reason, "دریافت پروفایل یادگیری ناموفق بود. دوباره تلاش کنید."));
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [runtime]);

  useEffect(() => {
    void load();
  }, [load]);

  /* تغییرهای ذخیره‌نشده — فقط فیلدهای تغییرکرده در PUT می‌روند. */
  const changes = useMemo<LearningProfilePatch>(() => {
    if (!payload) return {};
    const patch: LearningProfilePatch = {};
    if (JSON.stringify(goals) !== JSON.stringify(payload.profile.goals)) patch.goals = goals;
    if (JSON.stringify(interests) !== JSON.stringify(payload.profile.interests)) patch.interests = interests;
    if (weeklyTargetMinutes !== payload.profile.weeklyTargetMinutes) {
      patch.weeklyTargetMinutes = weeklyTargetMinutes;
    }
    return patch;
  }, [payload, goals, interests, weeklyTargetMinutes]);
  const dirty = Object.keys(changes).length > 0;

  /* فاصلهٔ ۷ روزهٔ آزمون تعیین سطح — از آخرین تلاش محاسبه می‌شود (قرارداد
   * GET /me/learning-profile فیلد next_allowed_at ندارد). */
  const cooldownIso = useMemo(() => {
    const created = payload?.latestAttempt?.createdAt;
    if (!created) return "";
    const createdTs = Date.parse(created);
    if (Number.isNaN(createdTs)) return "";
    const end = createdTs + 7 * 24 * 60 * 60 * 1000;
    return end > Date.now() ? new Date(end).toISOString() : "";
  }, [payload]);

  async function save() {
    if (!payload || saving || !dirty) return;
    setSaving(true);
    setSaveError(null);
    try {
      const next = await updateLearningProfile(runtime, changes);
      setPayload(next);
      setGoals(next.profile.goals);
      setInterests(next.profile.interests);
      setWeeklyTargetMinutes(next.profile.weeklyTargetMinutes);
      showToast(L("پروفایل یادگیری ذخیره شد"));
    } catch (reason) {
      setSaveError(messageOf(reason, "ذخیرهٔ پروفایل یادگیری انجام نشد."));
    } finally {
      setSaving(false);
    }
  }

  function toggleGoal(goal: string) {
    setGoals((previous) =>
      previous.includes(goal) ? previous.filter((item) => item !== goal) : [...previous, goal],
    );
  }

  function addInterest() {
    const value = interestInput.trim();
    if (!value || interests.length >= MAX_INTERESTS) return;
    if (interests.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setInterestHint("این علاقه‌مندی قبلاً اضافه شده است");
      return;
    }
    setInterests((previous) => [...previous, value]);
    setInterestInput("");
    setInterestHint("");
  }

  function removeInterest(index: number) {
    setInterests((previous) => previous.filter((_, position) => position !== index));
    setInterestHint("");
  }

  if (loading) return <LoadingState label={L("در حال دریافت پروفایل یادگیری…")} />;

  if (loadError && !payload) {
    return (
      <ErrorState
        title={L("دریافت پروفایل یادگیری ناموفق بود")}
        description={L(loadError)}
        action={<Button onClick={() => void load()}>{L("تلاش دوباره")}</Button>}
      />
    );
  }
  if (!payload) return null;

  const latest = payload.latestAttempt;
  const stats = payload.stats;

  return (
    <div className="vodda-screen" style={{ display: "grid", gap: 18 }}>
      <div style={{ display: "grid", gap: 2 }}>
        <h1 className="vodda-display" style={{ fontSize: 26, margin: "2px 0 0", color: colors.ink, lineHeight: 1.7 }}>
          {L("پروفایل یادگیری")}
        </h1>
        <span style={{ ...typography.caption, color: colors.inkMuted }}>{L("سطح، اهداف و کارنامهٔ یادگیری شما")}</span>
      </div>

      {/* ── کارت سطح فعلی ── */}
      <Card elevated className="vodda-enter" style={{ display: "grid", gap: spacing.md }}>
        <div style={{ display: "flex", alignItems: "center", gap: spacing.md, flexWrap: "wrap" }}>
          <IconBadge icon="quran" tone="gold" size={46} />
          <div style={{ display: "grid", gap: 6, minWidth: 0, flex: 1 }}>
            <span style={{ ...typography.caption, color: colors.inkMuted }}>{L("سطح فعلی")}</span>
            <LevelBadge level={payload.profile.level} />
          </div>
          <LevelSourceChip source={payload.profile.levelSource} />
        </div>

        {latest?.createdAt ? (
          <span style={{ ...typography.caption, color: colors.inkMuted }}>
            {L("آخرین آزمون: {date}").replace(
              "{date}",
              formatAppDateTime(latest.createdAt, lang, { withTime: false }),
            )}
          </span>
        ) : null}

        {cooldownIso ? (
          <div style={{ display: "grid", gap: spacing.sm }}>
            <span style={{ ...typography.caption, color: colors.goldDark, lineHeight: 1.9 }}>
              {L("آزمون تعیین سطح جدید از {date} فعال می‌شود").replace(
                "{date}",
                formatAppDateTime(cooldownIso, lang, { withTime: false }),
              )}
            </span>
            <Button variant="secondary" fullWidth disabled>
              {L("آزمون تعیین سطح")}
            </Button>
          </div>
        ) : (
          <Button fullWidth onClick={() => navigateApp("/placement", config)}>
            <Icon name="award" size={17} />
            {L("آزمون تعیین سطح")}
          </Button>
        )}
      </Card>

      {/* ── نمرهٔ مهارت‌ها / حالت خالی ── */}
      {latest ? (
        <Card className="vodda-enter" style={{ display: "grid", gap: spacing.lg }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
            <CardTitleRow icon="star" title="نتایج آخرین آزمون" tone="gold" />
            {latest.createdAt ? (
              <span style={{ ...typography.caption, color: colors.inkFaint, whiteSpace: "nowrap" }}>
                {formatAppDateTime(latest.createdAt, lang, { withTime: false })}
              </span>
            ) : null}
          </div>
          {latest.skillScores.map((row) => (
            <SkillScoreRow key={row.skill} skill={row.skill} correct={row.correct} total={row.total} percent={row.percent} />
          ))}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing.sm,
              paddingTop: spacing.md,
              borderTop: `1px dashed ${colors.sand200}`,
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 700, color: colors.inkSecondary }}>{L("دقت کل")}</span>
            <strong dir="ltr" style={{ fontSize: 17, fontWeight: 900, color: colors.goldDark }}>
              {localizedDigits(Math.round(latest.percent), lang)}٪
            </strong>
          </div>
        </Card>
      ) : (
        <Card className="vodda-enter" style={{ padding: 0, overflow: "hidden" }}>
          <EmptyState
            illustration={<IllustrationQalam size={170} />}
            title={L("هنوز آزمونی نگرفته‌اید")}
            description={L("با آزمون تعیین سطح، مسیر یادگیری‌تان دقیق‌تر می‌شود.")}
          />
        </Card>
      )}

      {/* ── اهداف یادگیری ── */}
      <Card className="vodda-enter" style={{ display: "grid", gap: spacing.md }}>
        <CardTitleRow icon="trending" title="اهداف یادگیری" />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 9, minWidth: 0 }}>
          {GOAL_OPTIONS.map((goal, index) => {
            const active = goals.includes(goal);
            return (
              <button
                key={goal}
                type="button"
                aria-pressed={active}
                onClick={() => toggleGoal(goal)}
                className="vodda-tappable"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  minHeight: 44,
                  padding: "8px 14px",
                  borderRadius: radii.pill,
                  border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand200}`,
                  background: active ? colors.olive50 : colors.surface,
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
                <span style={{ whiteSpace: "nowrap" }}>{L(goal)}</span>
              </button>
            );
          })}
        </div>
        <span style={{ ...typography.caption, color: colors.inkMuted }}>{L("یک یا چند هدف را انتخاب کنید.")}</span>
      </Card>

      {/* ── علاقه‌مندی‌ها ── */}
      <Card className="vodda-enter" style={{ display: "grid", gap: spacing.md }}>
        <CardTitleRow icon="heart" title="علاقه‌مندی‌ها" tone="clay" />
        {interests.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, minWidth: 0 }}>
            {interests.map((interest, index) => (
              <span
                key={`${interest}-${index}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "7px 12px",
                  borderRadius: radii.pill,
                  background: colors.goldBackground,
                  border: `1px solid ${colors.goldSoft}`,
                  color: colors.goldDark,
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                {L(interest)}
                <button
                  type="button"
                  aria-label={L("حذف {n}").replace("{n}", L(interest))}
                  onClick={() => removeInterest(index)}
                  disabled={saving}
                  className="vodda-tappable"
                  style={{
                    border: 0,
                    padding: 0,
                    background: "transparent",
                    color: colors.goldDark,
                    cursor: saving ? "not-allowed" : "pointer",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Icon name="x" size={13} stroke={2.4} />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <span style={{ ...typography.caption, color: colors.inkMuted }}>{L("تا حالا علاقه‌مندی‌ای اضافه نکرده‌اید.")}</span>
        )}

        <div style={{ display: "flex", alignItems: "flex-end", gap: spacing.sm, minWidth: 0 }}>
          <Input
            value={interestInput}
            onChange={(event) => {
              setInterestInput(event.target.value);
              setInterestHint("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addInterest();
              }
            }}
            placeholder={L("علاقه‌مندی جدید بنویسید…")}
            aria-label={L("علاقه‌مندی جدید")}
            maxLength={40}
            disabled={saving || interests.length >= MAX_INTERESTS}
            containerStyle={{ flex: 1, minWidth: 0 }}
            style={{ minHeight: 46 }}
          />
          <Button
            onClick={addInterest}
            disabled={saving || interests.length >= MAX_INTERESTS || interestInput.trim().length === 0}
            style={{ minHeight: 46, flex: "0 0 auto" }}
          >
            <Icon name="plus" size={15} />
            {L("افزودن")}
          </Button>
        </div>

        {interestHint ? (
          <span role="alert" style={{ ...typography.caption, color: colors.danger }}>{L(interestHint)}</span>
        ) : (
          <span style={{ ...typography.caption, color: colors.inkMuted }}>
            {L("حداکثر {n} علاقه‌مندی می‌توانید اضافه کنید.").replace("{n}", localizedDigits(MAX_INTERESTS, lang))}
          </span>
        )}
      </Card>

      {/* ── هدف هفتگی ── */}
      <Card className="vodda-enter" style={{ display: "grid", gap: spacing.md }}>
        <CardTitleRow icon="clock" title="هدف هفتگی" />
        <span style={{ ...typography.caption, color: colors.inkMuted }}>
          {L("چند دقیقه در هفته برای قرآن وقت می‌گذارید؟")}
        </span>
        <div role="radiogroup" aria-label={L("هدف هفتگی")} style={{ display: "flex", flexWrap: "wrap", gap: 8, minWidth: 0 }}>
          {WEEKLY_OPTIONS.map((minutes) => {
            const active = weeklyTargetMinutes === minutes;
            return (
              <button
                key={minutes}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setWeeklyTargetMinutes(minutes)}
                className="vodda-tappable"
                style={{
                  minHeight: 44,
                  padding: "9px 14px",
                  borderRadius: radii.pill,
                  border: active ? `1.5px solid ${colors.olive600}` : `1px solid ${colors.sand200}`,
                  background: active ? colors.olive50 : colors.surface,
                  color: active ? colors.olive700 : colors.inkSecondary,
                  fontFamily: typography.fontFamily,
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {L("{n} دقیقه در هفته").replace("{n}", localizedDigits(minutes, lang))}
              </button>
            );
          })}
        </div>
      </Card>

      {/* ── کارنامهٔ یادگیری ── */}
      <Card className="vodda-enter" style={{ display: "grid", gap: spacing.md }}>
        <CardTitleRow icon="doc" title="کارنامهٔ یادگیری" />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: spacing.sm }}>
          <MetricTile
            icon="calendar"
            tone="olive"
            value={localizedDigits(stats.sessionsDone, lang)}
            label={L("جلسات انجام‌شده")}
          />
          <MetricTile
            icon="clock"
            tone="gold"
            value={localizedDigits(stats.totalMinutes, lang)}
            label={L("مجموع دقیقه‌های یادگیری")}
          />
        </div>

        {payload.history.length > 0 ? (
          <div style={{ display: "grid", gap: 8, paddingTop: spacing.sm, borderTop: `1px dashed ${colors.sand200}` }}>
            <span style={{ fontSize: 11, fontWeight: 800, color: colors.inkSecondary }}>{L("سابقهٔ سطوح")}</span>
            {payload.history.map((row, index) => (
              <div key={`${row.createdAt}-${index}`} style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 700, color: colors.ink }}>
                  {L(row.level)}
                </span>
                <span style={{ flexShrink: 0, fontSize: 10.5, fontWeight: 600, color: colors.inkMuted }}>
                  {row.createdAt ? formatAppDateTime(row.createdAt, lang, { withTime: false }) : "—"}
                </span>
                <span dir="ltr" style={{ flexShrink: 0, minWidth: 42, textAlign: "right", fontSize: 12.5, fontWeight: 900, color: colors.olive700 }}>
                  {localizedDigits(Math.round(row.percent), lang)}٪
                </span>
              </div>
            ))}
          </div>
        ) : (
          <span style={{ ...typography.caption, color: colors.inkMuted }}>{L("هنوز سابقه‌ای ثبت نشده است")}</span>
        )}
      </Card>

      {/* ── ذخیرهٔ تغییرها — الگوی فرم ویرایش پروفایل (ذخیره + اعلان) ── */}
      {dirty ? (
        <div className="vodda-enter" style={{ display: "grid", gap: spacing.sm }}>
          {saveError ? (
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
              {L(saveError)}
            </div>
          ) : null}
          <Button fullWidth loading={saving} onClick={() => void save()}>
            <Icon name="checkCircle" size={17} />
            {L("ذخیرهٔ تغییرات")}
          </Button>
          <span style={{ ...typography.caption, color: colors.inkMuted, textAlign: "center" }}>
            {L("تغییرات شما هنوز ذخیره نشده است")}
          </span>
        </div>
      ) : null}
    </div>
  );
}
