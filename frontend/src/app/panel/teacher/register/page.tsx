'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { Icon } from '@/components/Icon';
import { getToken } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { digitsOnly, toFaDigits } from '@/lib/persian';
import { formatNumber } from '@/lib/datetime';

/* ── گزینه‌های رسمی ──
   حوزه و عنوان‌ها با صفحهٔ «پروفایل مدرسی» هم‌خوان نگه داشته شده‌اند. */
const FIELD_OPTIONS = ['آموزش قرآن کریم', 'مشاوره صوتی'];
const TAG_OPTIONS = ['مدرس قرآن', 'قاری', 'مربی تلاوت', 'استاد تجوید', 'مربی حفظ', 'مشاور'];
const LEVEL_OPTIONS = ['مبتدی', 'متوسط', 'پیشرفته'];
const LANGUAGE_OPTIONS = ['فارسی', 'عربی', 'انگلیسی'];

const DRAFT_KEY = 'vodda-teacher-register-draft-v2';

type WizardForm = {
  field: string;
  tag: string;
  city: string;
  female: 'female' | 'male' | '';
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

const EMPTY_FORM: WizardForm = {
  field: 'آموزش قرآن کریم',
  tag: '',
  city: '',
  female: '',
  level: '',
  education: '',
  certificates: [],
  experienceYears: '',
  languages: ['فارسی'],
  skills: '',
  price30: '',
  price60: '',
  teachingStyle: '',
  bio: '',
  introVideoURL: '',
  consent: false,
};

const STEPS = [
  { title: 'هویت حرفه‌ای', hint: 'حوزه و عنوان مدرسی', icon: 'award' as const },
  { title: 'سوابق', hint: 'تحصیلات، گواهی و مهارت‌ها', icon: 'doc' as const },
  { title: 'خدمات و تعرفه', hint: 'قیمت جلسات و سبک تدریس', icon: 'wallet' as const },
  { title: 'معرفی و ارسال', hint: 'دربارهٔ شما و بازبینی نهایی', icon: 'check' as const },
];

function loadDraft(): WizardForm | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WizardForm>;
    return { ...EMPTY_FORM, ...parsed, certificates: parsed.certificates || [], languages: parsed.languages || [] };
  } catch {
    return null;
  }
}

function saveDraft(form: WizardForm) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
  } catch {
    // ذخیرهٔ پیش‌نویس حیاتی نیست؛ در حالت Private هم باید فرم کار کند.
  }
}

function validateStep(step: number, form: WizardForm): string {
  if (step === 0) {
    if (!form.field.trim()) return 'حوزهٔ فعالیت را انتخاب یا وارد کنید.';
    if (!form.tag.trim()) return 'عنوان مدرسی را انتخاب یا وارد کنید.';
    if (form.tag.trim().length > 60) return 'عنوان مدرسی حداکثر ۶۰ کاراکتر است.';
    if (form.city.trim().length > 80) return 'نام شهر حداکثر ۸۰ کاراکتر است.';
    return '';
  }
  if (step === 1) {
    if (form.education.trim().length > 255) return 'تحصیلات حداکثر ۲۵۵ کاراکتر است.';
    if (form.certificates.length > 20) return 'حداکثر ۲۰ گواهی قابل ثبت است.';
    const years = Number(form.experienceYears);
    if (form.experienceYears.trim() && (!Number.isInteger(years) || years < 0 || years > 70)) {
      return 'سابقهٔ تدریس باید عددی بین ۰ تا ۷۰ باشد.';
    }
    if (form.languages.length > 8) return 'حداکثر ۸ زبان قابل ثبت است.';
    const skills = splitList(form.skills);
    if (skills.length > 20) return 'حداکثر ۲۰ مهارت قابل ثبت است.';
    if (skills.some((skill) => skill.length > 50)) return 'هر مهارت حداکثر ۵۰ کاراکتر است.';
    return '';
  }
  if (step === 2) {
    const price30 = parsePrice(form.price30);
    if (!Number.isSafeInteger(price30) || price30 <= 0) {
      return 'هزینهٔ جلسهٔ ۳۰ دقیقه‌ای را به‌صورت عدد معتبر (تومان) وارد کنید.';
    }
    const price60 = parsePrice(form.price60);
    if (form.price60.trim() && (!Number.isSafeInteger(price60) || price60 <= 0)) {
      return 'هزینهٔ جلسهٔ ۶۰ دقیقه‌ای را عددی مثبت وارد کنید یا خالی بگذارید تا خودکار دو برابر شود.';
    }
    if (form.teachingStyle.trim().length > 500) return 'سبک تدریس حداکثر ۵۰۰ کاراکتر است.';
    return '';
  }
  // گام ۴
  if (form.bio.trim().length < 20) return 'حداقل ۲۰ کاراکتر دربارهٔ سوابق و تخصص خود بنویسید.';
  if (form.bio.trim().length > 1000) return 'معرفی حداکثر ۱۰۰۰ کاراکتر است.';
  const video = form.introVideoURL.trim();
  if (video && (!video.startsWith('https://') || video.length > 255)) {
    return 'لینک ویدیوی معرفی باید آدرس معتبر https باشد.';
  }
  if (!form.consent) return 'برای ارسال درخواست، صحت اطلاعات را تأیید کنید.';
  return '';
}

function splitList(raw: string): string[] {
  return raw.split(/[،,]/).map((item) => item.trim()).filter(Boolean);
}

function parsePrice(raw: string): number {
  return Number(raw.replace(/[,٬،\s]/g, ''));
}

export default function TeacherRegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<WizardForm>(EMPTY_FORM);
  const [restored, setRestored] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  // بازیابی پیش‌نویس ذخیره‌شده — یک بار در اولین رندر سمت کلاینت.
  useEffect(() => {
    const draft = loadDraft();
    if (draft) {
      setForm(draft);
      setRestored(true);
    }
  }, []);

  // ذخیرهٔ خودکار پیش‌نویس با هر تغییر.
  useEffect(() => {
    if (!submitted) saveDraft(form);
  }, [form, submitted]);

  const patch = useCallback((next: Partial<WizardForm>) => {
    setForm((current) => ({ ...current, ...next }));
    setError('');
    setRestored(false);
  }, []);

  const summary = useMemo(() => form, [form]);

  function goNext() {
    const problem = validateStep(step, form);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goBack() {
    setError('');
    setStep((current) => Math.max(current - 1, 0));
  }

  async function submit() {
    const token = getToken();
    if (!token) {
      // باگ refresh-loop: replace به‌جای push تا تاریخچهٔ مرورگر به صفحهٔ ورود آلوده نشود.
      router.replace(`/panel/login?redirect=${encodeURIComponent('/panel/teacher/register')}`);
      return;
    }
    for (let index = 0; index < STEPS.length; index += 1) {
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
    setError('');
    try {
      await api.becomeTeacher(token, {
        field: form.field.trim(),
        tag: form.tag.trim(),
        city: form.city.trim(),
        level: form.level.trim(),
        female: form.female === 'female',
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
      });
      if (typeof window !== 'undefined') window.localStorage.removeItem(DRAFT_KEY);
      setSubmitted(true);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'خطا در ثبت درخواست استادی');
    } finally {
      setSubmitting(false);
    }
  }

  /* ── صفحهٔ موفقیت پس از ثبت درخواست ── */
  if (submitted) {
    return (
      <div style={shellStyle}>
        <div style={cardStyle}>
          <div style={{ textAlign: 'center', marginBottom: 22 }}>
            <div style={{ width: 72, height: 72, borderRadius: 20, background: 'var(--olive-100)', color: 'var(--olive-600)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <Icon name="checkCircle" size={38} />
            </div>
            <h1 style={{ fontSize: 23, fontWeight: 800, marginBottom: 8 }}>درخواست شما ثبت شد</h1>
            <p style={{ fontSize: 14, color: 'var(--ink-3)', lineHeight: 2 }}>
              پروفایل استادی شما وارد صف بررسی مدیریت وُدّا شد و نتیجه از طریق اعلان‌ها به شما اطلاع داده می‌شود.
            </p>
          </div>

          <section style={{ background: 'var(--sand-50)', borderRadius: 18, padding: 18, display: 'grid', gap: 12, marginBottom: 20 }}>
            <strong style={{ fontSize: 13.5 }}>در این فاصله چه کنید؟</strong>
            {[
              'از بخش «پروفایل مدرسی» تصویر خود را در تنظیمات حساب کامل کنید؛ پروفایل با تصویر شانس تأیید بالاتری دارد.',
              'حداقل یک «خدمت» و «زمان کاری» ثبت کنید تا پس از تأیید، بی‌درنگ قابل رزرو باشید.',
              'درخواست شما معمولاً کمتر از ۲۴ ساعت بررسی می‌شود.',
            ].map((item) => (
              <div key={item} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 12.5, color: 'var(--ink-2s)', lineHeight: 1.9 }}>
                <Icon name="checkCircle" size={16} style={{ color: 'var(--olive-600)', flex: '0 0 16px', marginTop: 3 }} />
                <span>{item}</span>
              </div>
            ))}
          </section>

          <button type="button" onClick={() => router.replace('/panel/teacher')} style={primaryButtonStyle}>
            رفتن به داشبورد استاد
          </button>
        </div>
      </div>
    );
  }

  const progress = Math.round(((step + (submitting ? 1 : 0)) / STEPS.length) * 100);

  return (
    <div style={shellStyle}>
      <div style={{ ...cardStyle, maxWidth: 680 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: 'var(--olive-100)', color: 'var(--olive-600)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
            <Icon name="award" size={32} />
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 8 }}>استاد وُدّا شوید</h1>
          <p style={{ fontSize: 14, color: 'var(--ink-3)', lineHeight: 2 }}>
            در چهار گام اطلاعات حرفه‌ای خود را ثبت کنید؛ پروفایل پس از بررسی مدیر فعال می‌شود.
          </p>
        </div>

        {/* نوار مراحل */}
        <nav aria-label="مراحل ثبت‌نام" style={{ display: 'grid', gridTemplateColumns: `repeat(${STEPS.length}, 1fr)`, gap: 6, marginBottom: 8 }}>
          {STEPS.map((item, index) => {
            const done = index < step;
            const active = index === step;
            return (
              <button
                key={item.title}
                type="button"
                disabled={index > step}
                onClick={() => index < step && setStep(index)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5,
                  padding: '10px 4px 12px', borderRadius: 14, border: '1px solid',
                  cursor: done ? 'pointer' : 'default',
                  fontFamily: 'inherit',
                  borderColor: active || done ? 'var(--olive-600)' : 'var(--sand-150)',
                  background: active ? 'var(--olive-100)' : done ? 'transparent' : 'var(--sand-50)',
                  opacity: index > step ? 0.55 : 1,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 26, height: 26, borderRadius: '50%', display: 'grid', placeItems: 'center',
                    background: active || done ? 'var(--olive-600)' : 'var(--sand-200)', color: '#fff', fontSize: 12, fontWeight: 800,
                  }}
                >
                  {done ? <Icon name="check" size={14} /> : toFaDigits(index + 1)}
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--ink-2s)' }}>{item.title}</span>
                <span style={{ fontSize: 9.5, color: 'var(--ink-4)', lineHeight: 1.5, display: 'none', textAlign: 'center' }}>{item.hint}</span>
              </button>
            );
          })}
        </nav>
        <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="پیشرفت ثبت‌نام" style={{ height: 5, borderRadius: 999, background: 'var(--sand-100)', overflow: 'hidden', marginBottom: 22 }}>
          <div style={{ width: `${progress}%`, height: '100%', borderRadius: 999, background: 'var(--olive-600)', transition: 'width .3s ease' }} />
        </div>

        {restored && (
          <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '10px 14px', borderRadius: 14, background: 'var(--olive-100)', color: 'var(--olive-700)', fontSize: 12, fontWeight: 600, marginBottom: 16 }}>
            <span>پیش‌نویس ثبت‌نام قبلی شما بازیابی شد.</span>
            <button type="button" onClick={() => { setForm(EMPTY_FORM); setRestored(false); }} style={{ border: 'none', background: 'none', color: 'var(--olive-700)', fontSize: 11.5, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}>
              پاک‌کردن
            </button>
          </div>
        )}

        {/* ── گام ۱: هویت حرفه‌ای ── */}
        {step === 0 && (
          <section style={stepSectionStyle}>
            <div style={{ marginBottom: 18 }}>
              <label style={labelStyle}>حوزهٔ فعالیت</label>
              <div style={chipRowStyle}>
                {FIELD_OPTIONS.map((item) => (
                  <Chip key={item} label={item} selected={form.field === item} onSelect={() => patch({ field: item })} />
                ))}
              </div>
              <input className="input-base" type="text" maxLength={60} value={FIELD_OPTIONS.includes(form.field) ? '' : form.field} onChange={(event) => patch({ field: event.target.value })} placeholder="یا حوزهٔ دلخواه خود را بنویسید…" style={inputStyle} aria-label="حوزهٔ فعالیت دلخواه" />
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={labelStyle}>عنوان مدرسی</label>
              <div style={chipRowStyle}>
                {TAG_OPTIONS.map((item) => (
                  <Chip key={item} label={item} selected={form.tag === item} onSelect={() => patch({ tag: item })} tone="soft" />
                ))}
              </div>
              <input className="input-base" type="text" maxLength={60} value={TAG_OPTIONS.includes(form.tag) ? '' : form.tag} onChange={(event) => patch({ tag: event.target.value })} placeholder="یا عنوان تخصصی خودتان را وارد کنید…" style={inputStyle} aria-label="عنوان مدرسی دلخواه" />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 14, marginBottom: 18 }}>
              <div>
                <label htmlFor="teacher-city" style={labelStyle}>شهر</label>
                <input className="input-base" id="teacher-city" type="text" maxLength={80} value={form.city} onChange={(event) => patch({ city: event.target.value })} placeholder="مثلاً کرمان" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>سطح تدریس</label>
                <div style={chipRowStyle}>
                  {LEVEL_OPTIONS.map((item) => (
                    <Chip key={item} label={item} selected={form.level === item} onSelect={() => patch({ level: item })} tone="soft" />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label style={labelStyle}>پذیرش شاگرد از</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8 }}>
                {[
                  { value: 'female', label: 'بانوان' },
                  { value: 'male', label: 'آقایان' },
                  { value: '', label: 'همه' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    aria-pressed={form.female === item.value}
                    onClick={() => patch({ female: item.value as WizardForm['female'] })}
                    style={{
                      padding: '11px 12px', borderRadius: 13, border: '1px solid', cursor: 'pointer', fontFamily: 'inherit',
                      fontSize: 12.5, fontWeight: 700,
                      background: form.female === item.value ? 'var(--olive-600)' : '#fff',
                      color: form.female === item.value ? '#fff' : 'var(--ink-2s)',
                      borderColor: form.female === item.value ? 'var(--olive-600)' : 'var(--sand-200)',
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span style={hintStyle}>این انتخاب فقط برای رزروِ شاگردان هم‌جنس نمایش داده می‌شود و هر زمان قابل تغییر است.</span>
            </div>
          </section>
        )}

        {/* ── گام ۲: سوابق ── */}
        {step === 1 && (
          <section style={stepSectionStyle}>
            <div style={{ marginBottom: 18 }}>
              <label htmlFor="teacher-education" style={labelStyle}>تحصیلات</label>
              <input className="input-base" id="teacher-education" type="text" maxLength={255} value={form.education} onChange={(event) => patch({ education: event.target.value })} placeholder="مثلاً: دانش‌آموختهٔ علوم قرآنی" style={inputStyle} />
            </div>

            <TagListEditor
              label="گواهی‌ها و افتخارات"
              hint="گواهی‌ها را یکی‌یکی اضافه کنید (حداکثر ۲۰ مورد)"
              items={form.certificates}
              placeholder="مثلاً: گواهی روخوانی دورهٔ اخیر"
              addLabel="افزودن گواهی"
              onChange={(items) => patch({ certificates: items })}
            />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 14, marginBottom: 18 }}>
              <div>
                <label htmlFor="teacher-experience" style={labelStyle}>سابقهٔ تدریس (سال)</label>
                <input className="input-base" id="teacher-experience" type="text" inputMode="numeric" value={toFaDigits(form.experienceYears)} onChange={(event) => patch({ experienceYears: digitsOnly(event.target.value) })} placeholder="مثلاً ۵" style={inputStyle} />
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={labelStyle}>زبان‌های تدریس</label>
              <div style={chipRowStyle}>
                {LANGUAGE_OPTIONS.map((item) => (
                  <Chip
                    key={item}
                    label={item}
                    selected={form.languages.includes(item)}
                    onSelect={() => patch({ languages: form.languages.includes(item) ? form.languages.filter((lang) => lang !== item) : [...form.languages, item] })}
                    tone="soft"
                  />
                ))}
              </div>
              <span style={hintStyle}>حداکثر ۸ زبان قابل انتخاب است.</span>
            </div>

            <div>
              <label htmlFor="teacher-skills" style={labelStyle}>مهارت‌ها</label>
              <input className="input-base" id="teacher-skills" type="text" value={form.skills} onChange={(event) => patch({ skills: event.target.value })} placeholder="مهارت‌ها را با ویرگول جدا کنید: تجوید، روخوانی، حفظ جزء ۳۰" style={inputStyle} />
              <span style={hintStyle}>مهارت‌ها به‌صورت چیپ روی پروفایل عمومی شما نمایش داده می‌شوند.</span>
            </div>
          </section>
        )}

        {/* ── گام ۳: خدمات و تعرفه ── */}
        {step === 2 && (
          <section style={stepSectionStyle}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 14, marginBottom: 16 }}>
              <div>
                <label htmlFor="teacher-price30" style={labelStyle}>هزینهٔ جلسهٔ ۳۰ دقیقه (تومان)</label>
                <input className="input-base" id="teacher-price30" type="text" inputMode="numeric" value={toFaDigits(form.price30)} onChange={(event) => patch({ price30: digitsOnly(event.target.value) })} placeholder="مثلاً ۱۵۰۰۰۰" style={inputStyle} />
              </div>
              <div>
                <label htmlFor="teacher-price60" style={labelStyle}>هزینهٔ جلسهٔ ۶۰ دقیقه (تومان)</label>
                <input className="input-base" id="teacher-price60" type="text" inputMode="numeric" value={toFaDigits(form.price60)} onChange={(event) => patch({ price60: digitsOnly(event.target.value) })} placeholder={form.price30 ? `خالی = ${formatNumber(parsePrice(form.price30) * 2)} تومان` : 'خالی = دو برابر جلسهٔ ۳۰ دقیقه'} style={inputStyle} />
              </div>
            </div>

            <div>
              <label htmlFor="teacher-style" style={labelStyle}>سبک تدریس شما</label>
              <textarea className="input-base" id="teacher-style" maxLength={500} value={form.teachingStyle} onChange={(event) => patch({ teachingStyle: event.target.value })} placeholder="چگونه کلاس برگزار می‌کنید؟ مثلاً: هر جلسه با مرور جلسهٔ قبل شروع می‌شود و تمرین عملی دارد…" style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }} />
              <div style={{ marginTop: 5, fontSize: 11.5, color: 'var(--ink-4)' }}>{formatNumber(form.teachingStyle.length)} از {formatNumber(500)} کاراکتر — اختیاری اما بسیار تأثیرگذار در انتخاب شما</div>
            </div>

            <div style={{ background: 'var(--sand-50)', borderRadius: 14, padding: '12px 15px', fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.9 }}>
              <strong style={{ display: 'block', marginBottom: 3, color: 'var(--ink-2s)', fontSize: 12.5 }}>راهنمای تعیین قیمت</strong>
              میانگین تعرفهٔ جلسات ۳۰ دقیقه‌ای وُدّا حدوداً ۱۰۰ تا ۲۵۰ هزار تومان است؛ در روزهای اول پیشنهاد می‌شود با قیمت پایین‌تر شروع کنید تا نظرات اولیه را جمع کنید.
            </div>
          </section>
        )}

        {/* ── گام ۴: معرفی و بازبینی ── */}
        {step === 3 && (
          <section style={stepSectionStyle}>
            <div style={{ marginBottom: 18 }}>
              <label htmlFor="teacher-bio" style={labelStyle}>دربارهٔ شما</label>
              <textarea className="input-base" id="teacher-bio" value={form.bio} maxLength={1000} onChange={(event) => patch({ bio: event.target.value })} placeholder="سوابق، تجربیات و تخصص خود را بنویسید…" style={{ ...inputStyle, minHeight: 130, resize: 'vertical' }} />
              <div style={{ marginTop: 5, fontSize: 11.5, color: 'var(--ink-4)' }}>{formatNumber(form.bio.length)} از {formatNumber(1000)} کاراکتر</div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label htmlFor="teacher-video" style={labelStyle}>لینک ویدیوی معرفی (اختیاری)</label>
              <input className="input-base" id="teacher-video" type="url" dir="ltr" value={form.introVideoURL} onChange={(event) => patch({ introVideoURL: event.target.value })} placeholder="https://aparat.com/v/…" style={{ ...inputStyle, textAlign: 'left' }} />
              <span style={hintStyle}>آدرس https معتبر — ویدیوی کوتاه معرفی، اعتماد شاگردان را چند برابر می‌کند.</span>
            </div>

            {/* خلاصهٔ بازبینی */}
            <div style={{ background: 'var(--sand-50)', borderRadius: 16, padding: 16, display: 'grid', gap: 9, marginBottom: 16 }}>
              <strong style={{ fontSize: 13 }}>بازبینی نهایی</strong>
              {[
                ['حوزه / عنوان', `${summary.field}${summary.tag ? ` · ${summary.tag}` : ''}`],
                ['شهر / سطح', [summary.city || '—', summary.level || '—'].join(' · ')],
                ['پذیرش شاگرد', summary.female === 'female' ? 'بانوان' : summary.female === 'male' ? 'آقایان' : 'همه'],
                ['تحصیلات', summary.education || '—'],
                ['گواهی‌ها', summary.certificates.length ? `${toFaDigits(summary.certificates.length)} مورد` : '—'],
                ['سابقه', summary.experienceYears ? `${toFaDigits(summary.experienceYears)} سال` : '—'],
                ['مهارت‌ها', splitList(summary.skills).length ? `${toFaDigits(splitList(summary.skills).length)} مورد` : '—'],
                ['تعرفه', `${formatNumber(parsePrice(summary.price30) || 0)} تومان (۳۰ دقیقه)`],
                ['ویدیوی معرفی', summary.introVideoURL ? 'دارد' : '—'],
              ].map(([label, value]) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12 }}>
                  <span style={{ color: 'var(--ink-4)' }}>{label}</span>
                  <span style={{ fontWeight: 700, color: 'var(--ink-2s)', textAlign: 'left' }}>{value}</span>
                </div>
              ))}
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer', fontSize: 12.5, color: 'var(--ink-2s)', lineHeight: 1.9 }}>
              <input type="checkbox" checked={form.consent} onChange={(event) => patch({ consent: event.target.checked })} style={{ marginTop: 4, accentColor: 'var(--olive-600)' }} />
              اطلاعات بالا راست است و اجازه می‌دهم پس از بررسی مدیر، پروفایل من در وُدّا منتشر شود.
            </label>
          </section>
        )}

        {error && <div role="alert" style={{ fontSize: 13, color: 'var(--rose)', marginBottom: 14, marginTop: 14 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          {step > 0 && (
            <button type="button" onClick={goBack} style={{ ...primaryButtonStyle, flex: '0 0 auto', background: '#fff', color: 'var(--ink-2s)', border: '1px solid var(--sand-200)' }} aria-label="مرحلهٔ قبل">
              مرحلهٔ قبل
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={goNext} style={{ ...primaryButtonStyle, flex: 1 }}>
              مرحلهٔ بعد
            </button>
          ) : (
            <button type="button" onClick={submit} disabled={submitting} style={{ ...primaryButtonStyle, flex: 1, opacity: submitting ? 0.6 : 1, cursor: submitting ? 'wait' : 'pointer' }}>
              {submitting ? 'در حال ارسال…' : 'ارسال درخواست استادی'}
            </button>
          )}
        </div>

        <Link href="/" style={{ display: 'block', textAlign: 'center', marginTop: 16, fontSize: 13, color: 'var(--ink-3)', textDecoration: 'none' }}>انصراف</Link>
      </div>
    </div>
  );
}

/* ── اجزای کمکی ── */

function Chip({ label, selected, onSelect, tone = 'solid' }: { label: string; selected: boolean; onSelect: () => void; tone?: 'solid' | 'soft' }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={{
        padding: tone === 'solid' ? '10px 18px' : '7px 14px', borderRadius: 999, border: 'none', cursor: 'pointer',
        fontSize: tone === 'solid' ? 13 : 12.5, fontWeight: tone === 'solid' ? 700 : 600, fontFamily: 'inherit',
        background: selected ? 'var(--olive-600)' : tone === 'solid' ? 'var(--sand-100)' : 'var(--sand-50)',
        color: selected ? '#fff' : 'var(--ink-2s)',
      }}
    >
      {label}
    </button>
  );
}

function TagListEditor({
  label, hint, items, placeholder, addLabel, onChange,
}: {
  label: string;
  hint?: string;
  items: string[];
  placeholder: string;
  addLabel: string;
  onChange: (items: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  function add() {
    const value = draft.trim();
    if (!value || value.length > 100 || items.includes(value) || items.length >= 20) return;
    onChange([...items, value]);
    setDraft('');
  }

  return (
    <div style={{ marginBottom: 18 }}>
      <label style={labelStyle}>{label}{hint && <span style={hintInlineStyle}>{hint}</span>}</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input className="input-base" type="text" maxLength={100} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add(); } }} placeholder={placeholder} style={{ ...inputStyle, flex: 1 }} />
        <button type="button" onClick={add} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '0 16px', borderRadius: 13, border: '1px solid var(--olive-600)', background: 'var(--olive-100)', color: 'var(--olive-700)', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          <Icon name="plus" size={15} /> {addLabel}
        </button>
      </div>
      {items.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
          {items.map((item, index) => (
            <span key={`${item}-${index}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 999, background: 'var(--sand-100)', fontSize: 11.5, fontWeight: 600, color: 'var(--ink-2s)' }}>
              {item}
              <button
                type="button"
                aria-label={`حذف ${item}`}
                onClick={() => onChange(items.filter((_, position) => position !== index))}
                style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: 'var(--ink-4)', display: 'inline-flex' }}
              >
                <Icon name="x" size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── استایل‌های مشترک ── */

const shellStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: 'var(--sand-50)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 20,
};

const cardStyle: React.CSSProperties = {
  maxWidth: 560,
  width: '100%',
  background: '#fff',
  borderRadius: 24,
  padding: 36,
  boxShadow: 'var(--sh-lg)',
};

const stepSectionStyle: React.CSSProperties = { animation: 'fadeIn .25s ease' };

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 8,
};

const hintStyle: React.CSSProperties = {
  display: 'block', marginTop: 6, fontSize: 11, color: 'var(--ink-4)', lineHeight: 1.8,
};

const hintInlineStyle: React.CSSProperties = {
  fontWeight: 500, fontSize: 10, color: 'var(--ink-3)', opacity: 0.75, marginRight: 6,
};

const chipRowStyle: React.CSSProperties = {
  display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8,
};

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '12px 16px', borderRadius: 14,
  border: '1px solid var(--sand-200)', fontFamily: 'inherit', fontSize: 14,
  outline: 'none', background: '#fff',
};

const primaryButtonStyle: React.CSSProperties = {
  width: '100%', padding: '14px', borderRadius: 999, border: 'none', cursor: 'pointer',
  background: 'var(--olive-600)', color: '#fff', fontSize: 15, fontWeight: 700, fontFamily: 'inherit',
};
