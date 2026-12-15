"use client";

/**
 * TeacherRegisterScreen — ثبت‌نام استاد درون اپ (مسیر رسمی onboarding).
 *
 * پیش از این صفحه، مسیر تدریس ویزارد شروع به مسیر قدیمی پنل وب می‌فرستاد که با
 * نقشهٔ ریدایرکت به پروفایل قرآن‌آموز ختم می‌شد — یعنی متقاضیِ استادی بن‌بست
 * می‌شد. این صفحه همان فرم چهار مرحله‌ای را داخل پوستهٔ اپ می‌سازد:
 *   گام ۱ — هویت حرفه‌ای، گام ۲ — سوابق، گام ۳ — خدمات و تعرفه، گام ۴ — معرفی
 * و در پایان POST /me/become-teacher (اتمیک: پروفایل pending + ارتقای نقش).
 * استادِ موجود و مهمان به‌ترتیب به داشبورد استاد و ورود هدایت می‌شوند.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import type { UniversalAppConfig } from "../../config";
import { asRecord, type ApiEnvelope } from "../../platform/api";
import { usePlatform } from "../../platform/context";
import { navigateApp, appUrl, setReturnRoute } from "../../router";
import {
  Button,
  Card,
  colors,
  gradients,
  Icon,
  Input,
  LoadingState,
  radii,
  shadows,
  typography,
  VerticalStepRail,
  type VerticalStep,
  digitsOnly,
  toFaDigits,
  showToast,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { messageOf } from "../../ui/errorMessage";

/* ── گزینه‌های رسمی — هم‌خوان با پنل وب و بک‌اند ── */
const FIELD_OPTIONS = ["آموزش قرآن کریم", "مشاوره صوتی"];
const TAG_OPTIONS = ["مدرس قرآن", "قاری", "مربی تلاوت", "استاد تجوید", "مربی حفظ", "مشاور"];
const LEVEL_OPTIONS = ["مبتدی", "متوسط", "پیشرفته"];
const LANGUAGE_OPTIONS = ["فارسی", "عربی", "انگلیسی"];

type RegisterForm = {
  field: string;
  tag: string;
  city: string;
  female: "female" | "male" | "";
  level: string;
  education: string;
  certificates: string[];
  experienceYears: string;
  languages: string[];
  skills: string;
  price30: string;
  price60: string;
  teachingStyle: string;
  bio: string;
  introVideoURL: string;
  consent: boolean;
};

const EMPTY_FORM: RegisterForm = {
  field: "آموزش قرآن کریم",
  tag: "",
  city: "",
  female: "",
  level: "",
  education: "",
  certificates: [],
  experienceYears: "",
  languages: ["فارسی"],
  skills: "",
  price30: "",
  price60: "",
  teachingStyle: "",
  bio: "",
  introVideoURL: "",
  consent: false,
};

const DRAFT_KEY = "vodda-teacher-register-draft-v2";

function loadDraft(): RegisterForm | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RegisterForm>;
    return {
      ...EMPTY_FORM,
      ...parsed,
      certificates: parsed.certificates ?? [],
      languages: parsed.languages ?? ["فارسی"],
    };
  } catch {
    return null;
  }
}

function saveDraft(form: RegisterForm) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
  } catch {
    /* پیش‌نویس حیاتی نیست؛ در حالت Private هم باید فرم کار کند */
  }
}

function splitList(raw: string): string[] {
  return raw.split(/[،,]/).map((item) => item.trim()).filter(Boolean);
}

function parsePrice(raw: string): number {
  return Number(raw.replace(/[,٬،\s]/g, ""));
}

type StepProblem = string | null;

function validateStep(step: number, form: RegisterForm): StepProblem {
  if (step === 0) {
    if (!form.field.trim()) return "حوزهٔ فعالیت را انتخاب یا وارد کنید.";
    if (!form.tag.trim()) return "عنوان مدرسی را انتخاب یا وارد کنید.";
    return null;
  }
  if (step === 1) {
    if (form.certificates.length > 20) return "حداکثر ۲۰ گواهی قابل ثبت است.";
    const years = Number(form.experienceYears);
    if (form.experienceYears.trim() && (!Number.isInteger(years) || years < 0 || years > 70)) {
      return "سابقهٔ تدریس باید عددی بین ۰ تا ۷۰ باشد.";
    }
    if (form.languages.length > 8) return "حداکثر ۸ زبان قابل انتخاب است.";
    const skills = splitList(form.skills);
    if (skills.length > 20) return "حداکثر ۲۰ مهارت قابل ثبت است.";
    return null;
  }
  if (step === 2) {
    const price30 = parsePrice(form.price30);
    if (!Number.isSafeInteger(price30) || price30 <= 0) {
      return "هزینهٔ جلسهٔ ۳۰ دقیقه‌ای را به‌صورت عدد معتبر (تومان) وارد کنید.";
    }
    const price60 = parsePrice(form.price60);
    if (form.price60.trim() && (!Number.isSafeInteger(price60) || price60 <= 0)) {
      return "هزینهٔ ۶۰ دقیقه را عددی مثبت وارد کنید یا خالی بگذارید تا دو برابر شود.";
    }
    return null;
  }
  if (form.bio.trim().length < 20) return "حداقل ۲۰ کاراکتر دربارهٔ سوابق و تخصص خود بنویسید.";
  const video = form.introVideoURL.trim();
  if (video && (!video.startsWith("https://") || video.length > 255)) {
    return "لینک ویدیوی معرفی باید آدرس معتبر https باشد.";
  }
  if (!form.consent) return "برای ارسال درخواست، صحت اطلاعات را تأیید کنید.";
  return null;
}

function Chip({
  label,
  selected,
  onSelect,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className="vodda-tappable"
      style={{
        padding: "8px 15px",
        borderRadius: radii.pill,
        border: "1px solid",
        fontFamily: typography.fontFamily,
        fontSize: 12.5,
        fontWeight: 700,
        cursor: "pointer",
        background: selected ? colors.olive600 : colors.surface,
        color: selected ? colors.onOlive : colors.inkSecondary,
        borderColor: selected ? colors.olive600 : colors.sand200,
        transition: "background 150ms ease, color 150ms ease",
      }}
    >
      {label}
    </button>
  );
}

function StepSection({ children }: { children: React.ReactNode }) {
  return <div style={{ display: "grid", gap: 14, minWidth: 0 }}>{children}</div>;
}

export function TeacherRegisterScreen({ config }: { config: UniversalAppConfig }) {
  const platform = usePlatform();
  const { L } = useAppearance();
  const [form, setForm] = useState<RegisterForm>(EMPTY_FORM);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<"checking" | "guest" | "already-teacher" | "ready">("checking");
  const [restored, setRestored] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = useCallback((next: Partial<RegisterForm>) => {
    setForm((current) => ({ ...current, ...next }));
    setError(null);
    setRestored(false);
  }, []);

  /* گارد — یک بار در mount: مهمان؟ استادِ موجود؟ یا آمادهٔ ثبت‌نام؟ */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const draft = loadDraft();
      if (draft) {
        setForm(draft);
        setRestored(true);
      }
      try {
        const response = await platform.request<ApiEnvelope<unknown>>("/me");
        const user = asRecord(response.data);
        const role = String(user?.role ?? "learner");
        if (cancelled) return;
        setPhase(role === "teacher" || role === "admin" ? "already-teacher" : "ready");
      } catch {
        if (cancelled) return;
        setPhase("guest");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [platform]);

  /* ذخیرهٔ خودکار پیش‌نویس */
  useEffect(() => {
    if (!submitted) saveDraft(form);
  }, [form, submitted]);

  function goNext() {
    const problem = validateStep(step, form);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setStep((current) => Math.min(current + 1, 3));
  }

  function goBack() {
    setError(null);
    setStep((current) => Math.max(current - 1, 0));
  }

  async function submit() {
    for (let index = 0; index < 4; index += 1) {
      const problem = validateStep(index, form);
      if (problem) {
        setStep(index);
        setError(problem);
        return;
      }
    }
    const numericPrice30 = parsePrice(form.price30);
    const numericPrice60 = form.price60.trim() ? parsePrice(form.price60) : numericPrice30 * 2;

    setSubmitting(true);
    setError(null);
    try {
      await platform.request<ApiEnvelope<unknown>>("/me/become-teacher", {
        method: "POST",
        body: JSON.stringify({
          field: form.field.trim(),
          tag: form.tag.trim(),
          city: form.city.trim(),
          level: form.level.trim(),
          female: form.female === "female",
          bio: form.bio.trim(),
          price30: numericPrice30,
          price60: numericPrice60,
          skills: splitList(form.skills),
          education: form.education.trim(),
          certificates: form.certificates,
          experience_years: Number(form.experienceYears) || 0,
          languages: form.languages,
          teaching_style: form.teachingStyle.trim(),
          intro_video_url: form.introVideoURL.trim(),
        }),
      });
      if (typeof window !== "undefined") window.localStorage.removeItem(DRAFT_KEY);
      setSubmitted(true);
      showToast(L("درخواست استادی ثبت شد"));
    } catch (submitError) {
      setError(messageOf(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  const summaryChips = useMemo(() => form, [form]);

  /* ── گاردها ── */
  if (phase === "checking") {
    return <LoadingState label={L("در حال بررسی وضعیت حساب…")} />;
  }

  if (phase === "guest") {
    return (
      <Card elevated style={{ textAlign: "center", display: "grid", gap: 12, justifyItems: "center" }}>
        <span style={{ width: 56, height: 56, borderRadius: 16, display: "grid", placeItems: "center", background: colors.olive50, color: colors.olive700 }}>
          <Icon name="award" size={26} />
        </span>
        <strong style={{ fontSize: 15.5, color: colors.ink }}>{L("برای ثبت‌نام استادی، ابتدا وارد حساب شوید")}</strong>
        <p style={{ margin: 0, fontSize: 12.5, color: colors.inkSecondary, lineHeight: 1.9 }}>
          {L("با شمارهٔ موبایل خود وارد شوید و سپس فرم چهار مرحله‌ای ثبت‌نام استاد را کامل کنید.")}
        </p>
        <Button
          onClick={() => {
            // مقصد را صریح ذخیره می‌کنیم تا پس از ورود با OTP، همین‌جا برگردیم —
            // گارد سراسری هم ذخیره می‌کند؛ این هم برای سازگاری رانتایم بومی است.
            setReturnRoute("/t/register");
            navigateApp("/login", config, { replace: true });
          }}
        >
          {L("ورود به حساب")}
        </Button>
      </Card>
    );
  }

  if (phase === "already-teacher") {
    return (
      <Card elevated style={{ textAlign: "center", display: "grid", gap: 12, justifyItems: "center" }}>
        <span style={{ width: 56, height: 56, borderRadius: 16, display: "grid", placeItems: "center", background: colors.olive50, color: colors.olive700 }}>
          <Icon name="checkCircle" size={26} />
        </span>
        <strong style={{ fontSize: 15.5, color: colors.ink }}>{L("حساب شما پروفایل استادی دارد")}</strong>
        <p style={{ margin: 0, fontSize: 12.5, color: colors.inkSecondary, lineHeight: 1.9 }}>
          {L("برای مدیریت خدمات، زمان‌های کاری و جلسات به داشبورد استاد بروید.")}
        </p>
        <Button onClick={() => navigateApp("/t", config, { replace: true })}>{L("رفتن به داشبورد استاد")}</Button>
      </Card>
    );
  }

  /* ── صفحهٔ موفقیت ── */
  if (submitted) {
    return (
      <Card elevated style={{ textAlign: "center", display: "grid", gap: 12, justifyItems: "center", padding: 22 }}>
        <span style={{ width: 64, height: 64, borderRadius: 18, display: "grid", placeItems: "center", background: "rgba(63,158,99,.12)", color: "#2e7d4f" }}>
          <Icon name="checkCircle" size={32} />
        </span>
        <strong style={{ fontSize: 17, color: colors.ink }}>{L("درخواست شما ثبت شد")}</strong>
        <p style={{ margin: 0, fontSize: 12.5, color: colors.inkSecondary, lineHeight: 2 }}>
          {L("پروفایل استادی شما وارد صف بررسی مدیریت شد و نتیجه از طریق اعلان‌ها اعلام می‌شود. تا آن زمان می‌توانید خدمات و زمان‌های کاری خود را کامل کنید.")}
        </p>
        <Button
          fullWidth
          onClick={() => {
            /* بارگذاری کامل صفحه — نقش کاربر پس از ارتقا فقط با bootstrap تازهٔ
             * نشست در /me به‌روز می‌شود؛ ناوبری سبک درون‌اپ با نقش learner
             * کش‌شده توسط گارد مسیر به خانه برگردانده می‌شد. */
            if (typeof window !== "undefined") window.location.assign(appUrl("/t", config));
          }}
        >
          {L("رفتن به داشبورد استاد")}
        </Button>
      </Card>
    );
  }

  /* ── بدنهٔ ویزارد ── */
  const steps: VerticalStep[] = [
    {
      key: "identity",
      title: L("هویت حرفه‌ای"),
      icon: "award",
      status: step === 0 ? "active" : "done",
      summary: step > 0 ? (
        <span style={{ fontSize: 11.5, color: colors.inkSecondary }}>
          {summaryChips.field}{summaryChips.tag ? ` · ${summaryChips.tag}` : ""}
        </span>
      ) : undefined,
      body: (
        <StepSection>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: colors.inkSecondary, marginBottom: 8 }}>{L("حوزهٔ فعالیت")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 8 }}>
              {FIELD_OPTIONS.map((option) => (
                <Chip key={option} label={L(option)} selected={form.field === option} onSelect={() => patch({ field: option })} />
              ))}
            </div>
            <Input
              label={L("یا حوزهٔ دلخواه")}
              value={FIELD_OPTIONS.includes(form.field) ? "" : form.field}
              maxLength={60}
              placeholder={L("حوزهٔ خود را بنویسید…")}
              onChange={(event) => patch({ field: event.target.value })}
            />
          </div>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: colors.inkSecondary, marginBottom: 8 }}>{L("عنوان مدرسی")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 8 }}>
              {TAG_OPTIONS.map((option) => (
                <Chip key={option} label={L(option)} selected={form.tag === option} onSelect={() => patch({ tag: option })} />
              ))}
            </div>
            <Input
              label={L("یا عنوان دلخواه")}
              value={TAG_OPTIONS.includes(form.tag) ? "" : form.tag}
              maxLength={60}
              placeholder={L("عنوان تخصصی خودتان…")}
              onChange={(event) => patch({ tag: event.target.value })}
            />
          </div>
          <Input
            label={L("شهر")}
            value={form.city}
            maxLength={80}
            placeholder={L("مثلاً کرمان")}
            onChange={(event) => patch({ city: event.target.value })}
          />
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: colors.inkSecondary, marginBottom: 8 }}>{L("سطح تدریس")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {LEVEL_OPTIONS.map((option) => (
                <Chip key={option} label={L(option)} selected={form.level === option} onSelect={() => patch({ level: option })} />
              ))}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: colors.inkSecondary, marginBottom: 8 }}>{L("پذیرش شاگرد از")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {[
                { value: "" as const, label: L("همه") },
                { value: "female" as const, label: L("بانوان") },
                { value: "male" as const, label: L("آقایان") },
              ].map((option) => (
                <Chip key={option.label} label={option.label} selected={form.female === option.value} onSelect={() => patch({ female: option.value })} />
              ))}
            </div>
          </div>
        </StepSection>
      ),
    },
    {
      key: "records",
      title: L("سوابق حرفه‌ای"),
      icon: "doc",
      status: step === 1 ? "active" : step > 1 ? "done" : "todo",
      summary: step > 1 ? (
        <span style={{ fontSize: 11.5, color: colors.inkSecondary }}>
          {summaryChips.certificates.length > 0
            ? L("{count} گواهی").replace("{count}", toFaDigits(summaryChips.certificates.length))
            : splitList(summaryChips.skills).length > 0
              ? L("مهارت‌ها ثبت شد")
              : L("اختیاری")}
        </span>
      ) : undefined,
      body: (
        <StepSection>
          <Input
            label={L("تحصیلات")}
            value={form.education}
            maxLength={255}
            placeholder={L("مثلاً: دانش‌آموختهٔ علوم قرآنی")}
            onChange={(event) => patch({ education: event.target.value })}
          />
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: colors.inkSecondary, marginBottom: 8 }}>{L("گواهی‌ها و افتخارات")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {form.certificates.map((item, index) => (
                <span key={`${item}-${index}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 11px", borderRadius: radii.pill, background: colors.olive50, border: `1px solid ${colors.olive100}`, fontSize: 11.5, fontWeight: 700, color: colors.olive700 }}>
                  {item}
                  <button
                    type="button"
                    aria-label={L("حذف گواهی")}
                    onClick={() => patch({ certificates: form.certificates.filter((_, position) => position !== index) })}
                    style={{ border: 0, background: "none", padding: 0, cursor: "pointer", color: colors.inkMuted, display: "inline-flex" }}
                  >
                    <Icon name="x" size={12} />
                  </button>
                </span>
              ))}
            </div>
            <CertificateAdder
              onAdd={(value) => {
                if (form.certificates.includes(value) || form.certificates.length >= 20) return;
                patch({ certificates: [...form.certificates, value] });
              }}
            />
          </div>
          <Input
            label={L("سابقهٔ تدریس (سال)")}
            value={toFaDigits(form.experienceYears)}
            inputMode="numeric"
            placeholder={L("مثلاً ۵")}
            onChange={(event) => patch({ experienceYears: digitsOnly(event.target.value) })}
          />
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: colors.inkSecondary, marginBottom: 8 }}>{L("زبان‌های تدریس")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {LANGUAGE_OPTIONS.map((option) => (
                <Chip
                  key={option}
                  label={L(option)}
                  selected={form.languages.includes(option)}
                  onSelect={() => patch({ languages: form.languages.includes(option) ? form.languages.filter((lang) => lang !== option) : [...form.languages, option] })}
                />
              ))}
            </div>
          </div>
          <Input
            label={L("مهارت‌ها")}
            value={form.skills}
            placeholder={L("تجوید، روخوانی، حفظ جزء ۳۰…")}
            hint={L("مهارت‌ها را با ویرگول جدا کنید")}
            onChange={(event) => patch({ skills: event.target.value })}
          />
        </StepSection>
      ),
    },
    {
      key: "pricing",
      title: L("خدمات و تعرفه"),
      icon: "wallet",
      status: step === 2 ? "active" : step > 2 ? "done" : "todo",
      summary: step > 2 ? (
        <span style={{ fontSize: 11.5, color: colors.inkSecondary }}>
          {parsePrice(form.price30) > 0
            ? L("{amount} تومان / ۳۰ دقیقه").replace("{amount}", toFaDigits(Number(form.price30.replace(/[,٬،\s]/g, "")).toLocaleString("en-US")))
            : ""}
        </span>
      ) : undefined,
      body: (
        <StepSection>
          <Input
            label={L("هزینهٔ جلسهٔ ۳۰ دقیقه (تومان)")}
            value={toFaDigits(form.price30)}
            inputMode="numeric"
            placeholder="۱۵۰۰۰۰"
            onChange={(event) => patch({ price30: digitsOnly(event.target.value) })}
          />
          <Input
            label={L("هزینهٔ جلسهٔ ۶۰ دقیقه (تومان)")}
            value={toFaDigits(form.price60)}
            inputMode="numeric"
            placeholder={form.price30.trim() ? L("خالی = دو برابر") : L("خالی = دو برابر جلسهٔ ۳۰ دقیقه")}
            hint={L("اگر خالی بگذارید، خودکار دو برابر جلسهٔ ۳۰ دقیقه‌ای ثبت می‌شود.")}
            onChange={(event) => patch({ price60: digitsOnly(event.target.value) })}
          />
          <Input
            label={L("سبک تدریس شما")}
            value={form.teachingStyle}
            maxLength={500}
            placeholder={L("چگونه کلاس برگزار می‌کنید؟")}
            hint={L("اختیاری اما بسیار تأثیرگذار در انتخاب شما")}
            onChange={(event) => patch({ teachingStyle: event.target.value })}
          />
          <div style={{ padding: "12px 14px", borderRadius: radii.md, background: gradients.cream, border: `1px solid ${colors.goldSoft}`, fontSize: 11.5, lineHeight: 1.9, color: colors.inkSecondary }}>
            <strong style={{ display: "block", marginBottom: 3, color: colors.ink }}>{L("راهنمای تعیین قیمت")}</strong>
            {L("در روزهای اول پیشنهاد می‌شود با قیمت پایین‌تر شروع کنید تا نظرات اولیه را جمع کنید؛ هر زمان می‌توانید تعرفه را تغییر دهید.")}
          </div>
        </StepSection>
      ),
    },
    {
      key: "intro",
      title: L("معرفی و ارسال"),
      icon: "check",
      status: step === 3 ? "active" : "todo",
      body: (
        <StepSection>
          <label style={{ display: "grid", gap: 7, color: colors.ink, fontFamily: typography.fontFamily }}>
            <span style={{ fontSize: 13.5, fontWeight: 800, color: colors.inkSecondary }}>{L("دربارهٔ شما")}</span>
            <textarea
              value={form.bio}
              maxLength={1000}
              rows={6}
              className="vodda-textarea"
              placeholder={L("سوابق، تجربیات و تخصص خود را بنویسید…")}
              onChange={(event) => patch({ bio: event.target.value })}
              style={{ width: "100%", boxSizing: "border-box", resize: "vertical", minHeight: 120, padding: "11px 14px", borderRadius: radii.md, border: `1px solid ${colors.sand200}`, outline: "none", font: "inherit", background: colors.surface, color: colors.ink, lineHeight: 1.9 }}
            />
            <span style={{ fontSize: 11, color: colors.inkFaint }}>{`${toFaDigits(form.bio.length)} / ${toFaDigits(1000)}`}</span>
          </label>
          <Input
            label={L("لینک ویدیوی معرفی (اختیاری)")}
            value={form.introVideoURL}
            type="url"
            dir="ltr"
            placeholder="https://aparat.com/v/…"
            onChange={(event) => patch({ introVideoURL: event.target.value })}
          />
          <div style={{ padding: 14, borderRadius: radii.md, border: `1px solid ${colors.sand200}`, background: colors.surfaceSoft, display: "grid", gap: 8 }}>
            <strong style={{ fontSize: 12.5, color: colors.ink }}>{L("بازبینی نهایی")}</strong>
            {[
              [L("حوزه / عنوان"), `${summaryChips.field}${summaryChips.tag ? ` · ${summaryChips.tag}` : ""}`],
              [L("شهر / سطح"), [summaryChips.city || "—", summaryChips.level || "—"].join(" · ")],
              [L("پذیرش شاگرد"), summaryChips.female === "female" ? L("بانوان") : summaryChips.female === "male" ? L("آقایان") : L("همه")],
              [L("گواهی‌ها"), summaryChips.certificates.length > 0 ? `${toFaDigits(summaryChips.certificates.length)} ${L("مورد")}` : "—"],
              [L("سابقه"), summaryChips.experienceYears.trim() ? `${toFaDigits(summaryChips.experienceYears)} ${L("سال")}` : "—"],
              [L("تعرفه"), parsePrice(summaryChips.price30) > 0 ? `${toFaDigits(parsePrice(summaryChips.price30).toLocaleString("en-US"))} ${L("تومان")}` : "—"],
            ].map(([label, value]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12 }}>
                <span style={{ color: colors.inkMuted }}>{label}</span>
                <span style={{ fontWeight: 700, color: colors.ink }}>{value}</span>
              </div>
            ))}
          </div>
          <label style={{ display: "flex", alignItems: "flex-start", gap: 9, cursor: "pointer", fontSize: 12.5, color: colors.inkSecondary, lineHeight: 1.9, fontFamily: typography.fontFamily }}>
            <input
              type="checkbox"
              checked={form.consent}
              onChange={(event) => patch({ consent: event.target.checked })}
              style={{ marginTop: 4, accentColor: colors.olive600 }}
            />
            {L("اطلاعات بالا راست است و اجازه می‌دهم پس از بررسی مدیر، پروفایل من در وُدّا منتشر شود.")}
          </label>
        </StepSection>
      ),
    },
  ];

  const activeProblem = error;

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: 14, minWidth: 0 }}>
      <header style={{ textAlign: "center", display: "grid", gap: 5, justifyItems: "center", padding: "6px 0 2px" }}>
        <span style={{ width: 54, height: 54, borderRadius: 16, display: "grid", placeItems: "center", background: colors.olive50, color: colors.olive700, boxShadow: shadows.xs }}>
          <Icon name="award" size={26} />
        </span>
        <h1 className="vodda-display" style={{ fontSize: 21, margin: "4px 0 0", color: colors.ink }}>{L("استاد وُدّا شوید")}</h1>
        <p style={{ margin: 0, fontSize: 12.5, color: colors.inkSecondary, lineHeight: 1.9 }}>
          {L("در چهار گام اطلاعات حرفه‌ای خود را ثبت کنید؛ پروفایل پس از بررسی مدیر فعال می‌شود.")}
        </p>
      </header>

      {restored && (
        <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 14px", borderRadius: radii.md, background: colors.olive50, border: `1px solid ${colors.olive100}`, fontSize: 12, fontWeight: 600, color: colors.olive700, fontFamily: typography.fontFamily }}>
          <span>{L("پیش‌نویس ثبت‌نام قبلی شما بازیابی شد.")}</span>
          <button
            type="button"
            onClick={() => { setForm(EMPTY_FORM); setRestored(false); }}
            style={{ border: 0, background: "none", color: colors.olive700, fontSize: 11.5, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}
          >
            {L("پاک‌کردن")}
          </button>
        </div>
      )}

      <VerticalStepRail
        ariaLabel={L("مراحل ثبت‌نام استاد")}
        editLabel={L("ویرایش")}
        steps={steps}
        onStepClick={(index) => setStep(Math.min(index, 3))}
      />

      {activeProblem && (
        <div role="alert" style={{ padding: "11px 14px", borderRadius: radii.md, background: "rgba(166,81,81,.08)", border: "1px solid rgba(166,81,81,.25)", fontSize: 12.5, fontWeight: 600, color: "#a65151", lineHeight: 1.8, fontFamily: typography.fontFamily }}>
          {L(activeProblem)}
        </div>
      )}

      <div style={{ display: "flex", gap: 10 }}>
        {step > 0 && (
          <Button variant="secondary" onClick={goBack} style={{ flex: "0 0 auto" }}>
            {L("مرحلهٔ قبل")}
          </Button>
        )}
        {step < 3 ? (
          <Button fullWidth onClick={goNext}>
            {L("مرحلهٔ بعد")}
          </Button>
        ) : (
          <Button fullWidth loading={submitting} onClick={() => void submit()}>
            {submitting ? undefined : L("ارسال درخواست استادی")}
          </Button>
        )}
      </div>
    </section>
  );
}

/* افزودن گواهی با ورودی کوچک + دکمه — الگوی چیپ‌های قابل افزودن */
function CertificateAdder({ onAdd }: { onAdd: (value: string) => void }) {
  const { L } = useAppearance();
  const [draft, setDraft] = useState("");

  function add() {
    const value = draft.trim();
    if (!value || value.length > 100) return;
    onAdd(value);
    setDraft("");
  }

  return (
    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Input
          aria-label={L("گواهی جدید")}
          value={draft}
          maxLength={100}
          placeholder={L("مثلاً: گواهی روخوانی دورهٔ اخیر")}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
      </div>
      <Button variant="secondary" onClick={add} style={{ flex: "0 0 auto", minHeight: 50 }}>
        <Icon name="plus" size={16} /> {L("افزودن")}
      </Button>
    </div>
  );
}
