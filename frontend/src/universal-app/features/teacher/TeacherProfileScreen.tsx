"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UniversalAppConfig } from "../../config";
import { asArray, asNumber, asRecord, asString, type ApiEnvelope } from "../../platform/api";
import { usePlatform } from "../../platform/context";
import { navigateApp } from "../../router";
import {
  Avatar,
  Button,
  Card,
  digitsOnly,
  ErrorState,
  gradients,
  Icon,
  Input,
  LoadingState,
  colors,
  radii,
  Sheet,
  shadows,
  spacing,
  typography,
} from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { localizedDigits } from "../../ui/persian";
import { messageOf } from "../../ui/errorMessage";
import { showToast } from "../../ui/toast";
import { TierBadge } from "../teachers/TierBadge";
import { AmountPicker, CityPicker } from "../ceremony/fields";
import { formatWalletAmount } from "../wallet/WalletTransactionCard";
import { avatarSrc, uploadsOriginOf } from "@/lib/avatarImage";
import { BaleLinkCard } from "../profile/BaleLinkCard";

type UserProfile = {
  name: string;
  avatarUrl?: string;
  updated_at?: string;
};

type TeacherProfile = {
  id: number;
  field: string;
  tag: string;
  level: string;
  city: string;
  bio: string;
  skills: string[];
  /* فاز دو — بند ۵: فیلدهای جدید پروفایل استاد نسخهٔ ۲ (پاسخ قدیمی = مقادیر خالی/۰) */
  education: string;
  certificates: string[];
  experienceYears: number;
  languages: string[];
  introVideoUrl: string;
  teachingStyle: string;
  price30: number;
  price60: number;
  available: boolean;
  status: string;
  /** آخرین دلیل رد ثبت‌شدهٔ مدیر — فقط برای پروفایل‌های ردشده */
  rejectReason: string;
  verified: boolean;
  tier: string;
  rating: number;
  reviews: number;
  sessions: number;
  services: Array<{ id: number; active: boolean }>;
};

type TeacherForm = {
  field: string;
  tag: string;
  level: string;
  city: string;
  bio: string;
  skills: string;
  /* فاز دو — بند ۵: فیلدهای جدید فرم */
  education: string;
  certificates: string;
  experienceYears: string;
  languages: string[];
  introVideoUrl: string;
  teachingStyle: string;
  price30: string;
  price60: string;
};

/* فاز دو — بند ۵: زبان‌های تدریس قابل انتخاب — کد ارسالی به بک‌اند + برچسب چیپ */
const LANGUAGE_OPTIONS = [
  { code: "fa", label: "فارسی" },
  { code: "ar", label: "عربی" },
  { code: "en", label: "انگلیسی" },
  { code: "ur", label: "اردو" },
] as const;

function parseUser(value: unknown): UserProfile | null {
  const record = asRecord(value);
  if (!record) return null;
  return {
    name: asString(record.name).trim() || "استاد",
    avatarUrl: asString(record.avatar_url) || undefined,
    updated_at: asString(record.updated_at) || undefined,
  };
}

function parseTeacher(value: unknown): TeacherProfile | null {
  const record = asRecord(value);
  if (!record) return null;
  const services = asArray(record.services)
    .map(asRecord)
    .filter((item): item is Record<string, unknown> => item !== null);
  const skills = asArray(record.skills)
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
  /* فاز دو — بند ۵: فیلدهای جدید با گارد پیش‌فرض تا پاسخ قدیمی صفحه را نشکند */
  const certificates = asArray(record.certificates)
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
  const languages = asArray(record.languages)
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);

  return {
    id: asNumber(record.id),
    field: asString(record.field),
    tag: asString(record.tag),
    level: asString(record.level),
    city: asString(record.city),
    bio: asString(record.bio),
    skills,
    education: asString(record.education),
    certificates,
    experienceYears: Math.max(0, Math.trunc(asNumber(record.experience_years ?? record.experienceYears))),
    languages,
    introVideoUrl: asString(record.intro_video_url ?? record.introVideoUrl),
    teachingStyle: asString(record.teaching_style ?? record.teachingStyle),
    price30: asNumber(record.price30),
    price60: asNumber(record.price60),
    available: record.available === true,
    status: asString(record.status) || "pending",
    rejectReason: asString(record.reject_reason),
    verified: record.verified === true,
    tier: asString(record.tier),
    rating: asNumber(record.rating),
    reviews: asNumber(record.reviews),
    sessions: asNumber(record.sessions),
    services: services.map((service) => ({ id: asNumber(service.id), active: service.active === true })),
  };
}

function toForm(teacher: TeacherProfile): TeacherForm {
  return {
    field: teacher.field,
    tag: teacher.tag,
    level: teacher.level,
    city: teacher.city,
    bio: teacher.bio,
    skills: teacher.skills.join("، "),
    /* فاز دو — بند ۵: فیلدهای جدید؛ زبان‌های ناشناخته از انتخاب چیپ‌ها حذف می‌شوند */
    education: teacher.education,
    certificates: teacher.certificates.join("، "),
    experienceYears: teacher.experienceYears > 0 ? String(teacher.experienceYears) : "",
    languages: teacher.languages.filter((code) => LANGUAGE_OPTIONS.some((option) => option.code === code)),
    introVideoUrl: teacher.introVideoUrl,
    teachingStyle: teacher.teachingStyle,
    price30: teacher.price30 > 0 ? String(teacher.price30) : "",
    price60: teacher.price60 > 0 ? String(teacher.price60) : "",
  };
}

// قالب پیشنهادی «دربارهٔ استاد» — با ایموجی‌های ساختاری که صفحهٔ نمایش پروفایل
// آن‌ها را به بند/چیپ مرتب تبدیل می‌کند؛ نتیجه همیشه خوش‌فرم می‌ماند.
const BIO_TEMPLATE = "📖 معرفی کوتاه خود را اینجا بنویسید؛ سابقه، سبک تدریس و دستاورد‌ها…\n🎯 زمینه‌های تدریس:\n• روخوانی و تجوید قرآن کریم\n• حفظ قرآن به روش تکرار هوشمند\n• آموزش مقدماتی تجوید\n📍 مدرک یا اجازه | شهر";

function validate(form: TeacherForm): string | null {
  if (form.field.trim().length > 60) return "حوزه تخصص حداکثر ۶۰ کاراکتر است.";
  if (form.tag.trim().length > 60) return "عنوان استاد حداکثر ۶۰ کاراکتر است.";
  if (form.level.trim().length > 30) return "سطح حداکثر ۳۰ کاراکتر است.";
  if (form.city.trim().length > 80) return "شهر حداکثر ۸۰ کاراکتر است.";
  if (form.bio.trim().length > 1000) return "معرفی استاد حداکثر ۱۰۰۰ کاراکتر است.";

  const skills = form.skills.split(/[،,]/).map((item) => item.trim()).filter(Boolean);
  if (skills.length > 20) return "حداکثر ۲۰ مهارت قابل ثبت است.";
  if (skills.some((skill) => skill.length > 50)) return "هر مهارت حداکثر ۵۰ کاراکتر است.";

  /* فاز دو — بند ۵: اعتبارسنجی فیلدهای جدید */
  if (form.education.trim().length > 255) return "تحصیلات حداکثر ۲۵۵ کاراکتر است.";
  const certificates = form.certificates.split(/[،,]/).map((item) => item.trim()).filter(Boolean);
  if (certificates.length > 20) return "حداکثر ۲۰ مدرک قابل ثبت است.";
  if (certificates.some((certificate) => certificate.length > 50)) return "هر مدرک حداکثر ۵۰ کاراکتر است.";
  if (form.experienceYears.trim()) {
    const years = Number(form.experienceYears); // onChange با digitsOnly نرمال شده است
    if (!Number.isInteger(years) || years < 0 || years > 70) return "سابقهٔ تدریس باید عددی بین ۰ تا ۷۰ باشد.";
  }
  const videoUrl = form.introVideoUrl.trim();
  if (videoUrl && !/^https:\/\/\S{1,500}$/i.test(videoUrl)) return "لینک ویدئوی معرفی باید با https:// شروع شود.";
  if (form.teachingStyle.trim().length > 500) return "سبک تدریس حداکثر ۵۰۰ کاراکتر است.";

  for (const [label, raw] of [["تعرفه ۳۰ دقیقه", form.price30], ["تعرفه ۶۰ دقیقه", form.price60]] as const) {
    if (!raw.trim()) continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0 || value > 1_000_000_000) {
      return `${label} باید عددی مثبت و حداکثر یک میلیارد تومان باشد.`;
    }
  }
  return null;
}

export function TeacherProfileScreen({ config }: { config: UniversalAppConfig }) {
  const runtime = usePlatform();
  const { L, lang, N } = useAppearance();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [teacher, setTeacher] = useState<TeacherProfile | null>(null);
  const [form, setForm] = useState<TeacherForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  /* ارسال دوبارهٔ پروفایل ردشده — مسیر رسمی بازگشت به صف بررسی */
  const [resubmitting, setResubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  // دستیار هوش مصنوعی بازنویسی «معرفی استاد» طبق الگوی وُدّا
  const [aiBusy, setAiBusy] = useState(false);
  const [aiPreview, setAiPreview] = useState<string | null>(null);
  const [aiError, setAiError] = useState("");

  async function polishBioWithAi() {
    if (!form || aiBusy) return;
    const text = form.bio.trim();
    if (text.length < 10) {
      setAiError("برای بازنویسی، متن معرفی را بنویسید (حداقل چند جمله).");
      return;
    }
    setAiBusy(true);
    setAiError("");
    setAiPreview(null);
    try {
      const response = await fetch("/api/ai/polish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "bio", text }),
      });
      const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; text?: string; reply?: string };
      if (response.ok && payload.ok && typeof payload.text === "string" && payload.text.trim()) {
        setAiPreview(payload.text.trim());
      } else {
        setAiError(typeof payload.reply === "string" && payload.reply ? payload.reply : "الان امکان بازنویسی نیست؛ کمی بعد دوباره تلاش کنید.");
      }
    } catch {
      setAiError("ارتباط با دستیار هوشمند برقرار نشد؛ اتصال را بررسی کنید.");
    } finally {
      setAiBusy(false);
    }
  }

  // باگ refresh-loop: اجرای دوم StrictMode یا فراخوانی دیرهنگام نباید state را با دادهٔ کهنه بازنویسی کند.
  const loadGeneration = useRef(0);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const isStale = () => loadGeneration.current !== generation;
    setLoading(true);
    setError(null);
    try {
      const [meResponse, teacherResponse] = await Promise.all([
        runtime.request<ApiEnvelope<unknown>>("/me"),
        runtime.request<ApiEnvelope<unknown>>("/teacher/me"),
      ]);
      const nextUser = parseUser(meResponse.data);
      const nextTeacher = parseTeacher(teacherResponse.data);
      if (!nextUser || !nextTeacher) throw new Error("اطلاعات پروفایل استاد دریافت نشد.");
      if (isStale()) return;
      setUser(nextUser);
      setTeacher(nextTeacher);
      setForm(toForm(nextTeacher));
    } catch (loadError) {
      if (isStale()) return;
      setUser(null);
      setTeacher(null);
      setForm(null);
      setError(messageOf(loadError));
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [runtime]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeServices = useMemo(
    () => teacher?.services.filter((service) => service.active).length ?? 0,
    [teacher],
  );

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    const validationError = validate(form);
    if (validationError) {
      setNotice(validationError);
      return;
    }

    const skills = form.skills.split(/[،,]/).map((item) => item.trim()).filter(Boolean);
    /* فاز دو — بند ۵: فیلدهای جدید در همان PUT موجود — فقط مقادیر پرشده ارسال می‌شوند */
    const certificates = form.certificates.split(/[،,]/).map((item) => item.trim()).filter(Boolean);
    const videoUrl = form.introVideoUrl.trim();
    const payload: Record<string, unknown> = {};
    if (form.field.trim()) payload.field = form.field.trim();
    if (form.tag.trim()) payload.tag = form.tag.trim();
    if (form.level.trim()) payload.level = form.level.trim();
    if (form.city.trim()) payload.city = form.city.trim();
    if (form.bio.trim()) payload.bio = form.bio.trim();
    if (skills.length) payload.skills = skills;
    if (form.education.trim()) payload.education = form.education.trim();
    if (certificates.length) payload.certificates = certificates;
    if (form.experienceYears.trim()) payload.experience_years = Number(form.experienceYears);
    if (form.languages.length) payload.languages = form.languages;
    if (videoUrl) payload.intro_video_url = videoUrl;
    if (form.teachingStyle.trim()) payload.teaching_style = form.teachingStyle.trim();
    if (form.price30.trim()) payload.price30 = Number(form.price30);
    if (form.price60.trim()) payload.price60 = Number(form.price60);

    setSaving(true);
    setNotice(null);
    try {
      const response = await runtime.request<ApiEnvelope<unknown>>("/teacher/me", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      const updated = parseTeacher(response.data);
      if (!updated) throw new Error("پاسخ بروزرسانی پروفایل نامعتبر بود.");
      setTeacher(updated);
      setForm(toForm(updated));
      setNotice("اطلاعات حرفه‌ای استاد ذخیره شد.");
      showToast(L("اطلاعات حرفه‌ای ذخیره شد"));
      setEditorOpen(false);
    } catch (saveError) {
      setNotice(messageOf(saveError));
    } finally {
      setSaving(false);
    }
  }

  /** استادِ ردشده پس از اصلاح، دوباره وارد صف بررسی می‌شود. */
  async function resubmitProfile() {
    if (!teacher || resubmitting) return;
    setResubmitting(true);
    setNotice(null);
    try {
      const response = await runtime.request<ApiEnvelope<unknown>>("/teacher/me/resubmit", {
        method: "POST",
      });
      const updated = parseTeacher(response.data);
      if (updated) {
        setTeacher(updated);
        setForm(toForm(updated));
      }
      setNotice("پروفایل شما دوباره برای بررسی ارسال شد و نتیجه از طریق اعلان‌ها اعلام می‌شود.");
      showToast(L("ارسال دوباره انجام شد"));
    } catch (resubmitError) {
      setNotice(messageOf(resubmitError));
    } finally {
      setResubmitting(false);
    }
  }

  async function setAvailability(nextValue: boolean) {
    if (!teacher || availabilitySaving) return;
    setAvailabilitySaving(true);
    setNotice(null);
    try {
      const response = await runtime.request<ApiEnvelope<unknown>>("/teacher/me", {
        method: "PUT",
        body: JSON.stringify({ available: nextValue }),
      });
      const updated = parseTeacher(response.data);
      if (!updated) throw new Error("وضعیت دسترس‌پذیری بروزرسانی نشد.");
      setTeacher(updated);
      setNotice(nextValue ? "برای رزرو در دسترس هستید." : "دسترس‌پذیری برای رزرو غیرفعال شد.");
    } catch (updateError) {
      setNotice(messageOf(updateError));
    } finally {
      setAvailabilitySaving(false);
    }
  }

  if (loading) return <LoadingState label={L("در حال دریافت پروفایل استاد…")} />;
  if (error || !user || !teacher || !form) {
    return (
      <ErrorState
        title={L("دریافت پروفایل ناموفق بود")}
        description={error ? L(error) : L("اطلاعات پروفایل دریافت نشد.")}
        action={<Button onClick={() => void load()}>{L("تلاش دوباره")}</Button>}
      />
    );
  }

  const rating = teacher.reviews > 0 ? teacher.rating.toFixed(1) : "—";

  return (
    <section className="vodda-screen" style={{ display: "grid", gap: 18 }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0, color: colors.ink }}>{L("پروفایل استاد")}</h1>

      <Card elevated className="vodda-enter" style={{ padding: 16, borderRadius: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ position: "relative", flex: "0 0 auto" }}>
            <Avatar name={user.name} src={avatarSrc(user.avatarUrl, user.updated_at, uploadsOriginOf(runtime.apiBaseUrl))} size={62} ring />
            {teacher.tier ? (
              <span
                aria-label={L("نشان درجه استاد")}
                style={{
                  position: "absolute",
                  insetInlineEnd: -2,
                  bottom: 1,
                  width: 24,
                  height: 24,
                  display: "grid",
                  placeItems: "center",
                  border: "3px solid " + colors.surface,
                  borderRadius: "50%",
                  background: colors.surface,
                }}
              >
                <TierBadge tier={teacher.tier} size={16} />
              </span>
            ) : null}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <strong style={{ fontSize: 16.5, fontWeight: 800, display: "block", color: colors.ink }}>
              {N(user.name)}
            </strong>
            <span style={{ fontSize: 12.5, color: colors.olive600, fontWeight: 600 }}>
              {L(teacher.tag || teacher.field || "مدرس")}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 7, fontSize: 12, color: colors.goldDark }}>
              <Icon name="star" size={14} fill style={{ color: colors.gold }} />
              <strong>{rating === "—" ? rating : localizedDigits(rating, lang)}</strong>
              <span style={{ color: colors.inkFaint }}>({L("{n} نظر").replace("{n}", localizedDigits(teacher.reviews, lang))})</span>
            </span>
          </div>
          <button
            type="button"
            className="vodda-tappable"
            onClick={() => navigateApp("/profile/edit", config)}
            aria-label={L("ویرایش حساب")}
            style={{
              width: 40,
              height: 40,
              display: "grid",
              placeItems: "center",
              flex: "0 0 40px",
              padding: 0,
              border: 0,
              borderRadius: 12,
              color: colors.olive700,
              background: colors.olive50,
              cursor: "pointer",
            }}
          >
            <Icon name="edit" size={19} />
          </button>
        </div>

        <div style={{ height: 1, margin: "15px 0", background: colors.sand100 }} />

        <div style={{ display: "flex", alignItems: "center", gap: spacing.md }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <strong style={{ fontSize: 13.5, fontWeight: 700, display: "block", color: colors.ink }}>
              {L("وضعیت پذیرش جلسه")}
            </strong>
            <span style={{ fontSize: 11.5, lineHeight: 1.6, color: colors.inkMuted }}>
              {teacher.available ? L("آماده دریافت درخواست جدید") : L("موقتاً غیرفعال")}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={teacher.available}
            aria-label={L("وضعیت پذیرش جلسه")}
            disabled={availabilitySaving}
            onClick={() => void setAvailability(!teacher.available)}
            style={{
              width: 46,
              height: 28,
              position: "relative",
              flex: "0 0 46px",
              padding: 3,
              border: 0,
              borderRadius: radii.pill,
              background: teacher.available ? colors.olive600 : colors.sand200,
              opacity: availabilitySaving ? 0.6 : 1,
              cursor: availabilitySaving ? "wait" : "pointer",
              transition: "background 180ms ease",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                top: 3,
                insetInlineEnd: teacher.available ? 3 : 21,
                width: 22,
                height: 22,
                borderRadius: "50%",
                background: colors.surface,
                boxShadow: "0 1px 3px rgba(0,0,0,.2)",
                transition: "inset-inline-end 180ms ease",
              }}
            />
          </button>
        </div>
      </Card>

      {/* ── بنر وضعیت بررسی + دلیل رد و ارسال دوباره ── */}
      {teacher.status === "rejected" ? (
        <div
          role="status"
          style={{
            padding: 16,
            borderRadius: 20,
            border: "1px solid rgba(166,81,81,.3)",
            background: "linear-gradient(150deg,#fff 0%, #fdf1f1 75%)",
            display: "grid",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <span style={{ width: 36, height: 36, borderRadius: 12, display: "grid", placeItems: "center", background: "rgba(166,81,81,.12)", color: colors.danger, flex: "0 0 36px" }}>
              <Icon name="info" size={18} />
            </span>
            <div style={{ minWidth: 0 }}>
              <strong style={{ fontSize: 13, fontWeight: 800, display: "block", color: colors.ink }}>{L("پروفایل شما تأیید نشد")}</strong>
              <span style={{ fontSize: 11.5, color: colors.inkSecondary, lineHeight: 1.9, display: "block", marginTop: 3 }}>
                {teacher.rejectReason
                  ? `${L("دلیل ثبت‌شده: ")}${teacher.rejectReason}`
                  : L("دلیل ثبت‌شده‌ای موجود نیست؛ از پشتیبانی پیگیری کنید.")}
              </span>
            </div>
          </div>
          <span style={{ fontSize: 11.5, color: colors.inkMuted, lineHeight: 1.9 }}>
            {L("اطلاعات حرفه‌ای را با دکمهٔ «اطلاعات حرفه‌ای» اصلاح و ذخیره کنید، سپس دوباره برای بررسی ارسال نمایید.")}
          </span>
          <button
            type="button"
            onClick={() => void resubmitProfile()}
            disabled={resubmitting}
            className="vodda-tappable"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              minHeight: 48,
              padding: "12px 18px",
              borderRadius: radii.pill,
              border: 0,
              background: colors.olive600,
              color: colors.onOlive,
              fontSize: 13.5,
              fontWeight: 800,
              fontFamily: typography.fontFamily,
              cursor: resubmitting ? "wait" : "pointer",
              opacity: resubmitting ? 0.6 : 1,
            }}
          >
            <Icon name="refresh" size={16} />
            {resubmitting ? L("در حال ارسال…") : L("ارسال دوباره برای بررسی")}
          </button>
        </div>
      ) : teacher.status === "pending" ? (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            padding: "12px 15px",
            borderRadius: 16,
            border: `1px solid ${colors.goldSoft}`,
            background: gradients.cream,
          }}
        >
          <span style={{ width: 34, height: 34, borderRadius: 11, display: "grid", placeItems: "center", background: "rgba(191,149,64,.14)", color: "#8b681f", flex: "0 0 34px" }}>
            <Icon name="clock" size={17} />
          </span>
          <span style={{ fontSize: 12, fontWeight: 700, color: colors.ink, lineHeight: 1.8 }}>
            {L("پروفایل استادی شما در صف بررسی مدیریت است؛ نتیجه از طریق اعلان‌ها اعلام می‌شود.")}
          </span>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          style={{
            padding: "10px 14px",
            borderRadius: 14,
            color: colors.inkSecondary,
            background: colors.olive50,
            ...typography.bodySmall,
          }}
        >
          {L(notice)}
        </div>
      ) : null}

      <Card className="vodda-enter vodda-enter-delay-1" style={{ padding: 0, overflow: "hidden", borderRadius: 24 }}>
        {[
          { icon: "book" as const, title: L("خدمات من"), meta: L("{n} خدمت فعال").replace("{n}", localizedDigits(activeServices, lang)), action: () => navigateApp("/t/services", config) },
          { icon: "clock" as const, title: L("زمان کاری"), meta: L("مدیریت برنامه هفتگی"), action: () => navigateApp("/t/work-times", config) },
          { icon: "star" as const, title: L("نظرات"), meta: L("{n} نظر").replace("{n}", localizedDigits(teacher.reviews, lang)), action: () => navigateApp("/t/reviews", config) },
          { icon: "edit" as const, title: L("اطلاعات حرفه‌ای"), meta: L("تخصص، مهارت و تعرفه"), action: () => setEditorOpen(true) },
        ].map((row, index, rows) => (
          <button
            key={row.title}
            type="button"
            className="vodda-tappable"
            onClick={row.action}
            style={{
              width: "100%",
              minHeight: 62,
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 16px",
              textAlign: "right",
              border: 0,
              borderBottom: index < rows.length - 1 ? `1px solid ${colors.sand100}` : 0,
              color: colors.ink,
              background: colors.surface,
              fontFamily: typography.fontFamily,
              cursor: "pointer",
            }}
          >
            <Icon name={row.icon} size={21} style={{ color: colors.olive600 }} />
            <span style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ fontSize: 14.5, fontWeight: 600, display: "block" }}>{row.title}</strong>
            </span>
            <span style={{ fontSize: 12, color: colors.inkFaint, whiteSpace: "nowrap" }}>{row.meta}</span>
            <Icon name="chevronL" size={18} style={{ color: colors.inkFaint }} />
          </button>
        ))}
      </Card>

      {/* اتصال به ربات بله — گزارش‌ها و یادآورها در پیام‌رسان */}
      <BaleLinkCard delay={2} />

      <button
        type="button"
        onClick={() => navigateApp("/", config)}
        className="vodda-tappable vodda-enter vodda-enter-delay-2"
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 13,
          padding: 16,
          textAlign: "right",
          border: `1px solid ${colors.olive100}`,
          borderRadius: 24,
          color: colors.ink,
          background: colors.olive50,
          fontFamily: typography.fontFamily,
          cursor: "pointer",
        }}
      >
        <span style={{ width: 46, height: 46, display: "grid", placeItems: "center", flex: "0 0 46px", borderRadius: 14, color: colors.olive700, background: colors.surface }}>
          <Icon name="refresh" size={22} />
        </span>
        <span style={{ minWidth: 0, flex: 1 }}>
          <strong style={{ ...typography.body, display: "block", fontWeight: 800 }}>{L("بازگشت به حساب قرآن‌آموز")}</strong>
          <span style={{ ...typography.caption, display: "block", marginTop: 3, color: colors.inkSecondary }}>
            {L("به‌عنوان قرآن‌آموز جلسه رزرو کنید")}
          </span>
        </span>
        <Icon name="chevronL" size={20} style={{ color: colors.olive500 }} />
      </button>

      <Sheet open={editorOpen} title={L("اطلاعات حرفه‌ای")} onClose={() => { if (!saving) setEditorOpen(false); }}>
        <form onSubmit={saveProfile} style={{ display: "grid", gap: spacing.lg }}>
          <p style={{ ...typography.caption, margin: 0, color: colors.inkMuted }}>
            {L("فقط فیلدهای مجاز پروفایل استاد بروزرسانی می‌شوند؛ وضعیت تأیید و احراز هویت قابل تغییر نیست.")}
          </p>
          <Input label={L("حوزه تخصص")} value={form.field} maxLength={60} onChange={(event) => setForm({ ...form, field: event.target.value })} />
          <Input label={L("عنوان استاد")} value={form.tag} maxLength={60} onChange={(event) => setForm({ ...form, tag: event.target.value })} />
          <Input label={L("سطح")} value={form.level} maxLength={30} onChange={(event) => setForm({ ...form, level: event.target.value })} />
          <CityPicker
            label={L("شهر")}
            hint={undefined}
            value={form.city}
            onChange={(next) => setForm({ ...form, city: next.slice(0, 80) })}
          />
          <label style={{ display: "grid", gap: spacing.xs }}>
            <span style={{ ...typography.bodySmall, color: colors.inkSecondary }}>{L("معرفی استاد")}</span>
            <span style={{ ...typography.caption, color: colors.inkMuted, lineHeight: 1.8 }}>
              {L("ساختار پیشنهادی: بند معرفی، سپس فهرست زمینه‌های تدریس با نشانهٔ • در خط جدا، و در پایان سطر مشخصات با «|»؛ صفحهٔ عمومی همین ساختار را مرتب نمایش می‌دهد.")}
            </span>
            <textarea
              value={form.bio}
              maxLength={1000}
              rows={7}
              onChange={(event) => setForm({ ...form, bio: event.target.value })}
              className="vodda-textarea"
              style={{ width: "100%", resize: "vertical", padding: spacing.md, borderRadius: radii.md, border: `1px solid ${colors.line}`, outline: "none", boxShadow: shadows.xs, font: "inherit", background: colors.surface, color: colors.ink, lineHeight: 1.9 }}
            />
            <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
              <span style={{ ...typography.caption, color: colors.inkFaint }}>{L("{n}/۱۰۰۰").replace("{n}", localizedDigits(String(form.bio.length), lang))}</span>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {form.bio.trim() ? (
                  <button
                    type="button"
                    onClick={() => void polishBioWithAi()}
                    disabled={aiBusy}
                    aria-label={L("بهبود متن معرفی با هوش مصنوعی")}
                    style={{
                      minHeight: 34,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "0 12px",
                      borderRadius: 999,
                      border: "1px solid rgba(191,149,64,.4)",
                      background: colors.goldBackground,
                      color: colors.goldDark,
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: aiBusy ? "default" : "pointer",
                      opacity: aiBusy ? 0.7 : 1,
                      fontFamily: typography.fontFamily,
                    }}
                  >
                    <Icon name="sparkle" size={13} stroke={2} />
                    {aiBusy ? L("در حال بازنویسی…") : L("بهبود با هوش مصنوعی")}
                  </button>
                ) : null}
                {!form.bio.trim() ? (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, bio: L(BIO_TEMPLATE) })}
                    style={{
                      minHeight: 34,
                      padding: "0 12px",
                      borderRadius: 999,
                      border: `1px solid ${colors.olive200}`,
                      background: colors.olive50,
                      color: colors.olive700,
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: "pointer",
                      fontFamily: typography.fontFamily,
                    }}
                  >
                    {L("درج قالب پیشنهادی")}
                  </button>
                ) : null}
              </span>
            </span>
            {aiError ? (
              <span style={{ ...typography.caption, color: colors.danger, lineHeight: 1.8 }}>{L(aiError)}</span>
            ) : null}
            {aiPreview ? (
              <span
                style={{
                  display: "grid",
                  gap: 8,
                  padding: spacing.md,
                  borderRadius: radii.md,
                  border: "1px solid rgba(191,149,64,.45)",
                  background: colors.goldBackground,
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, ...typography.caption, color: colors.goldDark, fontWeight: 800 }}>
                  <Icon name="sparkle" size={13} stroke={2} />
                  {L("پیشنهاد هوش مصنوعی — طبق الگوی وُدّا")}
                </span>
                <span style={{ ...typography.caption, color: colors.ink, lineHeight: 1.9, whiteSpace: "pre-wrap" }}>
                  {aiPreview}
                </span>
                <span style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setForm({ ...form, bio: aiPreview.slice(0, 1000) });
                      setAiPreview(null);
                      setAiError("");
                    }}
                    style={{
                      minHeight: 36,
                      flex: 1,
                      padding: "0 12px",
                      borderRadius: 999,
                      border: 0,
                      background: colors.goldDark,
                      color: "#fffaf0",
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: "pointer",
                      fontFamily: typography.fontFamily,
                    }}
                  >
                    {L("جایگزینی با این متن")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiPreview(null)}
                    style={{
                      minHeight: 36,
                      padding: "0 14px",
                      borderRadius: 999,
                      border: `1px solid ${colors.line}`,
                      background: colors.surface,
                      color: colors.inkSecondary,
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: "pointer",
                      fontFamily: typography.fontFamily,
                    }}
                  >
                    {L("انصراف")}
                  </button>
                </span>
              </span>
            ) : null}
          </label>
          <Input label={L("مهارت‌ها")} hint={L("با ویرگول جدا کنید؛ حداکثر ۲۰ مورد")} value={form.skills} onChange={(event) => setForm({ ...form, skills: event.target.value })} />

          {/* فاز دو — بند ۵: فیلدهای جدید پروفایل استاد نسخهٔ ۲ — همان الگوی فیلدهای موجود */}
          <Input label={L("تحصیلات")} maxLength={255} value={form.education} onChange={(event) => setForm({ ...form, education: event.target.value })} />
          <Input
            label={L("مدارک و افتخارات")}
            hint={L("با ویرگول جدا کنید؛ حداکثر ۲۰ مورد")}
            value={form.certificates}
            onChange={(event) => setForm({ ...form, certificates: event.target.value })}
          />
          <Input
            label={L("سابقهٔ تدریس (سال)")}
            hint={L("بین ۰ تا ۷۰")}
            inputMode="numeric"
            value={form.experienceYears}
            onChange={(event) => setForm({ ...form, experienceYears: digitsOnly(event.target.value, 2) })}
          />
          <div style={{ display: "grid", gap: 7 }}>
            <span style={{ ...typography.bodySmall, fontWeight: 800, color: colors.inkSecondary }}>{L("زبان‌ها")}</span>
            <div role="group" aria-label={L("زبان‌ها")} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {LANGUAGE_OPTIONS.map((option) => {
                const selected = form.languages.includes(option.code);
                return (
                  <button
                    key={option.code}
                    type="button"
                    aria-pressed={selected}
                    className="vodda-tappable"
                    onClick={() => {
                      setForm({
                        ...form,
                        languages: selected
                          ? form.languages.filter((code) => code !== option.code)
                          : [...form.languages, option.code],
                      });
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      minHeight: 40,
                      padding: "8px 14px",
                      borderRadius: radii.pill,
                      border: `1px solid ${selected ? colors.olive600 : colors.sand200}`,
                      background: selected ? colors.olive50 : colors.surface,
                      color: selected ? colors.olive700 : colors.inkSecondary,
                      fontSize: 12.5,
                      fontWeight: selected ? 800 : 600,
                      cursor: "pointer",
                      fontFamily: typography.fontFamily,
                    }}
                  >
                    {selected ? <Icon name="check" size={13} stroke={2.4} /> : null}
                    {L(option.label)}
                  </button>
                );
              })}
            </div>
            <span style={{ ...typography.caption, color: colors.inkMuted }}>{L("زبان‌هایی که با آن‌ها تدریس می‌کنید")}</span>
          </div>
          <Input
            label={L("ویدئوی معرفی")}
            hint={L("لینک باید با https:// شروع شود.")}
            inputMode="url"
            value={form.introVideoUrl}
            onChange={(event) => setForm({ ...form, introVideoUrl: event.target.value })}
          />
          <label style={{ display: "grid", gap: spacing.xs }}>
            <span style={{ ...typography.bodySmall, color: colors.inkSecondary }}>{L("سبک تدریس")}</span>
            <textarea
              value={form.teachingStyle}
              maxLength={500}
              rows={4}
              onChange={(event) => setForm({ ...form, teachingStyle: event.target.value })}
              className="vodda-textarea"
              style={{ width: "100%", resize: "vertical", padding: spacing.md, borderRadius: radii.md, border: `1px solid ${colors.line}`, outline: "none", boxShadow: shadows.xs, font: "inherit", background: colors.surface, color: colors.ink, lineHeight: 1.9 }}
            />
            <span style={{ ...typography.caption, color: colors.inkFaint }}>
              {L("{n}/۵۰۰").replace("{n}", localizedDigits(String(form.teachingStyle.length), lang))}
            </span>
          </label>

          <AmountPicker
            label={L("تعرفهٔ جلسهٔ ۳۰ دقیقه‌ای")}
            hint={L("تومان")}
            ariaLabel={L("تعرفه ۳۰ دقیقه به تومان")}
            value={form.price30}
            onChange={(next) => setForm({ ...form, price30: next })}
            presets={[100_000, 150_000, 200_000, 300_000, 400_000, 500_000]}
          />
          <AmountPicker
            label={L("تعرفهٔ جلسهٔ ۶۰ دقیقه‌ای")}
            hint={L("تومان")}
            ariaLabel={L("تعرفه ۶۰ دقیقه به تومان")}
            value={form.price60}
            onChange={(next) => setForm({ ...form, price60: next })}
            presets={[150_000, 200_000, 300_000, 450_000, 600_000, 800_000]}
          />
          {teacher.price30 > 0 || teacher.price60 > 0 ? (
            <p style={{ ...typography.caption, margin: 0, color: colors.inkMuted }}>
              {L("تعرفه فعلی: ۳۰ دقیقه {p30} تومان · ۶۰ دقیقه {p60} تومان").replace("{p30}", lang === "en" ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(teacher.price30) : formatWalletAmount(teacher.price30)).replace("{p60}", lang === "en" ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(teacher.price60) : formatWalletAmount(teacher.price60))}
            </p>
          ) : null}
          <Button type="submit" fullWidth loading={saving} disabled={saving}>{L("ذخیره اطلاعات حرفه‌ای")}</Button>
        </form>
      </Sheet>
    </section>
  );
}