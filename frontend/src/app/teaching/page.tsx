import type { Metadata } from 'next';
import { Nav, Footer } from '@/components/web/sections';
import { Icon } from '@/components/Icon';
import { PublicPageHero, PublicSurface, SectionTitle, WebBtn } from '@/components/web/ui';

export const metadata: Metadata = {
  title: 'تدریس در وُدّا · ثبت‌نام استاد قرآن کریم',
  description:
    'مسیر شفاف استاد شدن در وُدّا: ثبت‌نام چهارمرحله‌ای درون اپ، بررسی توسط تیم وُدّا، تأیید و انتشار عمومی پروفایل. درآمد شفاف، امتیاز معتبر و برنامهٔ کاری خودتان.',
};

/* صفحهٔ عمومی جذب استاد — هر ادعای این صفحه با قابلیت واقعی محصول هم‌خوان است:
 * ثبت‌نام از مسیر /app/t/register (فرم چهارمرحله‌ای)، وضعیت pending → بررسی ادمین →
 * تأیید و انتشار در جستجوی عمومی، و در صورت رد، دلیل رد در پنل استاد نمایش داده می‌شود. */
export default function TeachingPage() {
  const benefits = [
    {
      icon: 'wallet' as const,
      title: 'درآمد شفاف و قابل پیگیری',
      desc: 'موجودی، درآمد جلسات و درخواست برداشت در کیف پول استاد ثبت می‌شود و مسیر تسویه روشن است.',
    },
    {
      icon: 'shield' as const,
      title: 'اعتبار پروفایل تأییدشده',
      desc: 'پروفایل شما پیش از تأیید تیم وُدّا در جستجو منتشر نمی‌شود؛ همین تأیید برای قرآن‌آموز اعتماد می‌سازد.',
    },
    {
      icon: 'star' as const,
      title: 'امتیاز معتبر پس از هر جلسه',
      desc: 'هر جلسه فقط یک‌بار و تنها توسط قرآن‌آموز همان جلسه قابل امتیازدهی است؛ امتیاز شما ساختگی نیست.',
    },
    {
      icon: 'megaphone' as const,
      title: 'فراخوان‌های تدریس',
      desc: 'درخواست‌های آنی قرآن‌آموزان در صندوق فراخوان پنل شما می‌رسد؛ پیشنهاد بدهید و درخواست را بپذیرید.',
    },
    {
      icon: 'pin' as const,
      title: 'آنلاین و حضوری',
      desc: 'جلسات آنلاین برگزار کنید یا حضوری را در محل خودتان (دفتر یا مؤسسه) تعریف کنید.',
    },
    {
      icon: 'clock' as const,
      title: 'برنامهٔ کاری خودتان',
      desc: 'ساعات آزاد تدریس را یک‌بار تعریف می‌کنید؛ رزرو قرآن‌آموزان فقط در همان بازه‌ها انجام می‌شود.',
    },
  ];

  const steps = [
    {
      icon: 'user' as const,
      title: 'ساخت حساب',
      desc: 'با شمارهٔ موبایل و کد یک‌بارمصرف وارد اپ وُدّا شوید و «ثبت‌نام استاد» را آغاز کنید.',
    },
    {
      icon: 'edit' as const,
      title: 'تکمیل پروفایل حرفه‌ای',
      desc: 'زمینهٔ تدریس، سوابق، گواهی‌ها، تعرفهٔ ۳۰ و ۶۰ دقیقه و متن معرفی را در فرم چهارمرحله‌ای کامل کنید.',
    },
    {
      icon: 'shield' as const,
      title: 'بررسی توسط وُدّا',
      desc: 'پروفایل با وضعیت «در انتظار بررسی» ثبت می‌شود؛ نتیجهٔ بررسی — تأیید یا رد با دلیل — در پنل شما اعلام می‌شود.',
    },
    {
      icon: 'sparkle' as const,
      title: 'انتشار عمومی',
      desc: 'پس از تأیید، پروفایل شما در جستجوی وُدّا برای همهٔ قرآن‌آموزان دیده می‌شود و رزرو جلسه آغاز می‌شود.',
    },
  ];

  const checklist = [
    { text: 'زمینهٔ اصلی تدریس — مانند آموزش قرآن کریم یا مشاورهٔ صوتی', required: true },
    { text: 'متن معرفی کوتاه و صادقانه از سوابق و سبک تدریس شما', required: true },
    { text: 'تعرفهٔ پیشنهادی برای جلسات ۳۰ و ۶۰ دقیقه‌ای', required: true },
    { text: 'گواهی‌ها و مدارک علمی (اختیاری، اما در تأیید اثرگذار)', required: false },
    { text: 'ویدئو یا نمونهٔ صوتی معرفی (اختیاری)', required: false },
  ];

  const faqs = [
    {
      q: 'اگر پروفایل من تأیید نشد چه می‌شود؟',
      a: 'دلیل رد دقیقاً در پنل استاد شما ثبت می‌شود. اطلاعات حرفه‌ای را بر اساس همان دلیل اصلاح می‌کنید و با یک کلیک پروفایل دوباره برای بررسی ارسال می‌شود.',
    },
    {
      q: 'از چه زمانی در جستجوی عمومی دیده می‌شوم؟',
      a: 'فقط پس از تأیید پروفایل. تا پیش از آن، پروفایل شما در جستجو و صفحات عمومی نمایش داده نمی‌شود — این حفاظ برای اعتبار شما و شفافیت وُدّاست.',
    },
    {
      q: 'درآمد من چطور تسویه می‌شود؟',
      a: 'درآمد هر جلسه به کیف پول استاد اضافه می‌شود. از بخش کیف پول درخواست برداشت ثبت می‌کنید و تسویه بر اساس همان دفتر تراکنش‌ها انجام می‌شود.',
    },
    {
      q: 'تعرفه را کی تعیین می‌کند؟',
      a: 'خودتان. تعرفهٔ جلسات ۳۰ و ۶۰ دقیقه‌ای را هنگام ثبت‌نام تعیین می‌کنید و هر وقت خواستید می‌توانید آن را به‌روز کنید.',
    },
    {
      q: 'برنامهٔ کاری من چگونه اعمال می‌شود؟',
      a: 'بازه‌های آزاد تدریس را در پنل استاد تعریف می‌کنید؛ سامانه فقط رزرو داخل همان بازه‌ها را برای قرآن‌آموزان فعال می‌کند.',
    },
  ];

  return (
    <div style={{ background: 'var(--sand-50)', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Nav />
      <main style={{ flex: 1 }} className="public-container public-content">
        <PublicPageHero
          kicker="تدریس در وُدّا"
          title="استاد وُدّا شوید؛ از ثبت‌نام تا انتشار عمومی، مسیر شفاف است"
          description="وُدّا پلتفرم آموزش قرآن کریم است با پروفایل تأییدشده، رزرو آنلاین و حضوری، کیف پول و تسویهٔ شفاف. ثبت‌نام استادی چهار گام دارد و نتیجهٔ هر گام برای شما روشن است."
          icon="megaphone"
        />

        <section style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 26 }}>
          <WebBtn href="/app/t/register" size="lg" icon="arrowUpRight">شروع ثبت‌نام استادی</WebBtn>
          <WebBtn href="/faq" variant="ghost" size="lg" icon="info">پرسش‌های متداول</WebBtn>
        </section>

        <section style={{ marginTop: 54 }}>
          <SectionTitle
            kicker="چرا وُدّا"
            title="ابزاری که هنگام تدریس لازم دارید، از قبل آماده است"
            sub="از رزرو و برنامهٔ کاری تا درآمد و امتیاز؛ همهٔ این‌ها قابلیت فعال امروز وُدّاست، نه وعدهٔ آینده."
          />
          <div className="public-principles-grid">
            {benefits.map((item) => (
              <PublicSurface key={item.title} style={{ padding: 22 }}>
                <span className="public-principle-icon"><Icon name={item.icon} size={23} /></span>
                <h3>{item.title}</h3>
                <p>{item.desc}</p>
              </PublicSurface>
            ))}
          </div>
        </section>

        <section style={{ marginTop: 54 }}>
          <SectionTitle
            kicker="مسیر ثبت‌نام"
            title="چهار گام تا پروفایل عمومی شما"
            sub="ثبت‌نام داخل خود اپ وُدّا انجام می‌شود؛ نتیجهٔ بررسی با دلیل در پنل استاد اعلام می‌شود."
          />
          <div className="landing-steps landing-steps-4">
            {steps.map((step, index) => (
              <div key={step.title} className="landing-step-card">
                <span className="landing-step-number">{index + 1}</span>
                <span className="landing-step-icon"><Icon name={step.icon} size={24} /></span>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </div>
            ))}
          </div>
          <PublicSurface style={{ padding: 18, marginTop: 18, display: 'flex', gap: 11, alignItems: 'center' }}>
            <span className="public-principle-icon" style={{ flex: '0 0 auto' }}>
              <Icon name="refresh" size={21} />
            </span>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 2, color: 'var(--ink-2)' }}>
              اگر پروفایل نیازمند اصلاح باشد، <strong>دلیل دقیق رد</strong> در پنل استاد شما ثبت می‌شود؛ پس از ویرایش اطلاعات، دوباره برای بررسی ارسال می‌کنید و مسیر ادامه دارد.
            </p>
          </PublicSurface>
        </section>

        <section style={{ marginTop: 54 }}>
          <SectionTitle
            kicker="پیش از شروع"
            title="این‌ها را آماده کنید تا بررسی سریع‌تر شود"
          />
          <PublicSurface style={{ padding: 24 }}>
            <div style={{ display: 'grid', gap: 12 }}>
              {checklist.map((item) => (
                <div key={item.text} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <span style={{ color: 'var(--olive-700)', flex: '0 0 auto', marginTop: 3 }}>
                    <Icon name={item.required ? 'checkCircle' : 'info'} size={19} />
                  </span>
                  <span style={{ fontSize: 14, lineHeight: 2, color: 'var(--ink-2)' }}>
                    {item.text}
                    {item.required ? (
                      <small style={{ marginRight: 7, color: 'var(--ink-3)', fontSize: 12 }}>(الزامی)</small>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </PublicSurface>
        </section>

        <section style={{ marginTop: 54 }}>
          <SectionTitle
            kicker="سوالات پرتکرار"
            title="چیزهایی که استادان بیشترین پرسش را دربارهٔ آن دارند"
          />
          <div style={{ display: 'grid', gap: 12 }}>
            {faqs.map((faq) => (
              <PublicSurface key={faq.q} style={{ padding: 20 }}>
                <h3 style={{ margin: '0 0 8px', fontSize: 14.5, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icon name="message" size={18} />
                  {faq.q}
                </h3>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 2, color: 'var(--ink-2)' }}>{faq.a}</p>
              </PublicSurface>
            ))}
          </div>
        </section>

        <section className="public-inline-cta" style={{ marginTop: 54 }}>
          <div>
            <small>آمادهٔ شروع هستید؟</small>
            <strong>همین امروز ثبت‌نام استادی را آغاز کنید</strong>
          </div>
          <WebBtn href="/app/t/register" size="lg" icon="arrowUpRight">شروع ثبت‌نام استادی</WebBtn>
        </section>
      </main>
      <Footer />
    </div>
  );
}
