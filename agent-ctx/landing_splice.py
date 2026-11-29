# -*- coding: utf-8 -*-
"""landing-focus-v1 — جراحی sections.tsx:
حذف بلوک‌های کشف از لندینگ + Hero تازه + AppEnterButton + HowItWorks چهارگامی."""
import io, sys

path = '/home/z/my-project/frontend/src/components/web/sections.tsx'
src = io.open(path, encoding='utf-8').read()

def idx(marker, start=0):
    i = src.find(marker, start)
    if i < 0:
        sys.exit('MARKER NOT FOUND: ' + marker)
    return i

# ── ۱) [Hero .. HowItWorks) → AppEnterButton + Hero تازه (حذف DispatchCallout،
#      CATEGORY_ICONS، VerseOfDayCard، CategoryTiles، Categories، StartPath)
new_hero_block = u'''/* ═══ لندینگ متمرکز — دکمهٔ اصلی «ورود به اپ» ═══
 * CTA واحد برند در سه نسخه (nav/hero/band): گرادیان زیتونی، درخشش عبوری ملایم و
 * بازخورد هاور — همهٔ مسیرهای ورود به اپ از همین مؤلفهٔ واحد می‌گذرند. */
export function AppEnterButton({ variant = 'hero' }: { variant?: 'nav' | 'hero' | 'band' }) {
  const compact = variant === 'nav';
  return (
    <Link href="/app" className={`app-cta-btn app-cta-btn-${variant}`} aria-label="ورود به اپ وُدّا">
      <span className="app-cta-icon"><Icon name="grid" size={compact ? 15 : 19} /></span>
      <span className="app-cta-text">
        <strong>ورود به اپ وُدّا</strong>
        {!compact && <small>همین حالا · در وب و موبایل</small>}
      </span>
      {!compact && <span className="app-cta-arrow"><Icon name="arrowL" size={15} /></span>}
    </Link>
  );
}

export function Hero() {
  /* لندینگ متمرکز — هیروی معرفیِ اپ: فرم جستجو حذف شد (جستجو و رزرو، کار اپ است)؛
   * تمرکز روی معرفی و دکمهٔ «ورود به اپ» با نمونهٔ رابط اپ در سوی دیگر. */
  return (
    <section className="landing-hero">
      <div className="landing-hero-glow" aria-hidden="true" />
      <div className="public-container landing-hero-grid">
        <div className="landing-hero-copy">
          <div className="landing-eyebrow"><Icon name="sparkle" size={16} />سکوی آنلاین آموزش قرآن کریم</div>
          <h1>قرآن را آنلاین،<br /><span>با استادِ مناسبِ خود یاد بگیرید.</span></h1>
          <p>
            وُدّا مسیر یادگیری قرآن را ساده می‌کند: موضوع و سطح خود را انتخاب می‌کنید، از میان
            استادان تأییدشده استاد مناسب را می‌یابید، جلسهٔ آنلاین را رزرو می‌کنید و پیشرفت‌تان
            قدم‌به‌قدم در اپ پیگیری می‌شود — از روخوانی و تجوید تا حفظ و صوت و لحن.
          </p>

          <div className="landing-hero-actions">
            <AppEnterButton variant="hero" />
            <WebBtn href="/#how" size="lg" variant="ghost" icon="arrowL">فرآیند یادگیری را ببینید</WebBtn>
          </div>

          <p className="landing-hero-more">
            <Icon name="award" size={14} />
            استاد هستید؟ <Link href="/panel/teacher/register">در وُدّا تدریس کنید</Link>
          </p>

          <div className="landing-trust-row">
            <span><Icon name="shield" size={16} /> استادان تأییدشده</span>
            <span><Icon name="calendar" size={16} /> جلسهٔ آنلاین و رزرو ساده</span>
            <span><span className="landing-trust-free"><Icon name="gift" size={16} /></span> خدمات رایگان برای شروع</span>
          </div>
        </div>

        <AppPreview />
      </div>
    </section>
  );
}

'''
a = idx('export function Hero() {')
b = idx('export function HowItWorks() {')
src = src[:a] + new_hero_block + src[b:]

# ── ۲) [HowItWorks .. «/* کارت استاد وب») → HowItWorks چهارگامی + CTA
#      (حذف bioIntro و TIER1_BADGE_ITEMS در همین برش)
new_hiw_block = u'''export function HowItWorks() {
  /* لندینگ متمرکز — فرآیند یادگیری در چهار گام؛ همهٔ گام‌ها داخل اپ انجام می‌شود
   * و پایان بخش، با همان CTA اصلی به اپ هدایت می‌کند. */
  const steps = [
    ['sparkle' as const, 'هدف و سطح خود را مشخص کنید', 'بخوانید، حفظ کنید یا روخوانی را تقویت کنید؛ اگر در انتخاب تردید دارید، ارزیابی سطح در اپ نقطهٔ شروع را روشن می‌کند.'],
    ['search' as const, 'موضوع و استاد مناسب را انتخاب کنید', 'از کاتالوگ رسمی خدمات وُدّا، استاد تأییدشدهٔ همان موضوع را با پروفایل و تعرفهٔ شفاف بیابید.'],
    ['calendar' as const, 'جلسهٔ آنلاین را رزرو کنید', 'از زمان‌های آزادِ واقعی استاد، ساعت دلخواه را رزرو کنید و در جلسهٔ آنلاین شرکت کنید.'],
    ['refresh' as const, 'مسیر یادگیری را پیگیری کنید', 'پیشرفت، امتیازها و چالش‌های قرآنی شما در اپ ثبت می‌شود و انگیزهٔ ادامهٔ راه می‌شود.'],
  ] as const;

  return (
    <section id="how" className="landing-section landing-how">
      <div className="public-container">
        <SectionTitle
          kicker="فرآیند کار و یادگیری"
          title="از انتخاب هدف تا نخستین جلسه — چهار گامِ روشن"
          sub="همهٔ مراحل داخل اپ وُدّا انجام می‌شود؛ این‌جا مسیر را ببینید، بعد با یک کلیک وارد اپ شوید."
        />
        <div className="landing-steps landing-steps-4">
          {steps.map(([icon, title, description], index) => (
            <article key={title} className="landing-step-card">
              <span className="landing-step-number">{toFaDigits(index + 1)}</span>
              <span className="landing-step-icon"><Icon name={icon} size={24} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
        <div className="landing-how-cta">
          <AppEnterButton variant="hero" />
          <span className="landing-how-cta-note">
            <Icon name="shield" size={14} />
            ورود آزاد است؛ برای شروع، خدمات رایگان هم در اپ موجود است.
          </span>
        </div>
      </div>
    </section>
  );
}

'''
a = idx('export function HowItWorks() {')
b = idx('/* کارت استاد وب')
src = src[:a] + new_hiw_block + src[b:]

# ── ۳) [FeaturedTeachers .. «خدمات رایگان (وب)») → حذف FeaturedTeachers و PopularServices
a = idx('export function FeaturedTeachers')
b = idx('/* ═════════ ۱.ب.۴ — خدمات رایگان (وب) ═════════ */', a)
src = src[:a] + src[b:]

# ── ۴) [FreeServicesSection .. WhyVodda) → حذف رایگان‌بخش، پیشنهادی و بانو
#      (FreeServiceCardRow پیش از این نقطه است و برای FreeServicesBrowser می‌ماند)
a = idx('export function FreeServicesSection')
b = idx('export function WhyVodda', a)
src = src[:a] + src[b:]

# ── ۵) [TeacherDashboardPreview .. DownloadApp) → حذف پیش‌نمایش پنل و BecomeTeacher
a = idx('function TeacherDashboardPreview() {')
b = idx('export function DownloadApp', a)
src = src[:a] + src[b:]

io.open(path, 'w', encoding='utf-8').write(src)
print('OK — splices applied')
