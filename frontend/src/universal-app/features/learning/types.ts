import { asArray, asInteger, asNumber, asRecord, asString } from "../../platform/api";

/* ═══ حوزهٔ یادگیری — انواع و پارسینگ متحمل (فاز دو — بند ۴) ═══
 * قرارداد بک‌اند:
 *   GET  /me/placement        → {eligible, next_allowed_at, questions|null, last_attempt}
 *   POST /me/placement        → {level, score, total, percent, skill_scores}
 *   GET  /me/learning-profile → {profile, latest_attempt, history, stats}
 *   PUT  /me/learning-profile → همان پاسخ GET (فیلدهای ارسالی اختیاری‌اند)
 * پارسینگ متحمل: تغییر شکل کوچک پاسخ (کلید snake_case یا camelCase) هیچ‌وقت
 * صفحه را نمی‌شکند؛ فیلدهای ارسالی به بک‌اند دقیقاً مطابق قراردادند. */

/** مهارت‌های چهارگانهٔ آزمون تعیین سطح. */
export type PlacementSkill = "recitation" | "tajweed" | "memorization" | "comprehension";

export const PLACEMENT_SKILLS: PlacementSkill[] = ["recitation", "tajweed", "memorization", "comprehension"];

/** یک پرسش چهارگزینه‌ای آزمون — گزینه‌ها به ترتیب رسمی بک‌اند؛ choice اندیس ۰-مبناست. */
export type PlacementQuestion = {
  id: number;
  skill: PlacementSkill;
  difficulty: number;
  prompt: string;
  options: string[];
};

/** نمرهٔ یک مهارت در نتیجهٔ آزمون. */
export type SkillScore = {
  skill: string;
  correct: number;
  total: number;
  percent: number;
};

/** نتیجهٔ یک بار آزمون — در POST پاسخ، created_at خالی می‌آید. */
export type PlacementAttempt = {
  level: string;
  score: number;
  total: number;
  percent: number;
  skillScores: SkillScore[];
  createdAt: string;
};

/** پاسخ GET /me/placement — وضعیت دسترسی به آزمون. */
export type PlacementAccess = {
  eligible: boolean;
  nextAllowedAt: string;
  questions: PlacementQuestion[];
  lastAttempt: PlacementAttempt | null;
};

/** پاسخ یک پرسش — choice اندیس ۰-مبنای گزینهٔ انتخابی. */
export type PlacementAnswerInput = {
  questionId: number;
  choice: number;
};

/** رکورد پروفایل یادگیری. */
export type LearningProfileInfo = {
  level: string;
  levelSource: "placement" | "manual" | "";
  goals: string[];
  interests: string[];
  weeklyTargetMinutes: number;
};

/** پاسخ کامل GET/PUT /me/learning-profile. */
export type LearningProfilePayload = {
  profile: LearningProfileInfo;
  latestAttempt: PlacementAttempt | null;
  history: Array<{ level: string; percent: number; createdAt: string }>;
  stats: { sessionsDone: number; totalMinutes: number };
};

/** بدنهٔ PUT — هر فیلد اختیاری؛ فقط تغییرکرده‌ها فرستاده می‌شود. */
export type LearningProfilePatch = {
  goals?: string[];
  interests?: string[];
  weeklyTargetMinutes?: number;
};

/* ── پارسینگ متحمل ── */

function skillOf(value: unknown): PlacementSkill {
  const raw = asString(value);
  return PLACEMENT_SKILLS.includes(raw as PlacementSkill) ? (raw as PlacementSkill) : "recitation";
}

function parseSkillScore(row: unknown): SkillScore | null {
  const rec = asRecord(row);
  if (!rec) return null;
  return {
    skill: asString(rec.skill),
    correct: asInteger(rec.correct, 0),
    total: asInteger(rec.total, 0),
    percent: asNumber(rec.percent),
  };
}

export function parsePlacementAttempt(value: unknown): PlacementAttempt | null {
  const rec = asRecord(value);
  if (!rec) return null;
  return {
    level: asString(rec.level),
    score: asInteger(rec.score, 0),
    total: asInteger(rec.total, 0),
    percent: asNumber(rec.percent),
    skillScores: asArray(rec.skill_scores ?? rec.skillScores)
      .map(parseSkillScore)
      .filter((row): row is SkillScore => row !== null),
    createdAt: asString(rec.created_at ?? rec.createdAt),
  };
}

function parsePlacementQuestion(value: unknown): PlacementQuestion | null {
  const rec = asRecord(value);
  if (!rec) return null;
  const id = asInteger(rec.id, 0);
  if (id <= 0) return null;
  return {
    id,
    skill: skillOf(rec.skill),
    difficulty: asInteger(rec.difficulty, 0),
    prompt: asString(rec.prompt),
    options: asArray(rec.options)
      .map((option) => asString(option))
      .filter((option) => option.length > 0),
  };
}

export function parsePlacementAccess(value: unknown): PlacementAccess {
  const rec = asRecord(value) ?? {};
  const lastRaw = rec.last_attempt ?? rec.lastAttempt;
  return {
    eligible: rec.eligible === true,
    nextAllowedAt: asString(rec.next_allowed_at ?? rec.nextAllowedAt),
    questions: asArray(rec.questions)
      .map(parsePlacementQuestion)
      .filter((question): question is PlacementQuestion => question !== null),
    lastAttempt: lastRaw ? parsePlacementAttempt(lastRaw) : null,
  };
}

function levelSourceOf(value: unknown): "placement" | "manual" | "" {
  const raw = asString(value);
  return raw === "placement" || raw === "manual" ? raw : "";
}

function stringList(value: unknown): string[] {
  return asArray(value)
    .map((item) => asString(item).trim())
    .filter((item) => item.length > 0);
}

function parseHistoryRow(row: unknown): { level: string; percent: number; createdAt: string } | null {
  const rec = asRecord(row);
  if (!rec) return null;
  return {
    level: asString(rec.level),
    percent: asNumber(rec.percent),
    createdAt: asString(rec.created_at ?? rec.createdAt),
  };
}

export function parseLearningProfile(value: unknown): LearningProfilePayload {
  const rec = asRecord(value) ?? {};
  const profileRec = asRecord(rec.profile) ?? {};
  const statsRec = asRecord(rec.stats) ?? {};
  const latestRaw = rec.latest_attempt ?? rec.latestAttempt;
  return {
    profile: {
      level: asString(profileRec.level),
      levelSource: levelSourceOf(profileRec.level_source ?? profileRec.levelSource),
      goals: stringList(profileRec.goals),
      interests: stringList(profileRec.interests),
      weeklyTargetMinutes: asInteger(profileRec.weekly_target_minutes ?? profileRec.weeklyTargetMinutes, 60),
    },
    latestAttempt: latestRaw ? parsePlacementAttempt(latestRaw) : null,
    history: asArray(rec.history)
      .map(parseHistoryRow)
      .filter((row): row is { level: string; percent: number; createdAt: string } => row !== null),
    stats: {
      sessionsDone: asInteger(statsRec.sessions_done ?? statsRec.sessionsDone, 0),
      totalMinutes: asInteger(statsRec.total_minutes ?? statsRec.totalMinutes, 0),
    },
  };
}
