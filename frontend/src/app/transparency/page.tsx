import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Nav, Footer } from '@/components/web/sections';
import { Icon } from '@/components/Icon';
import { PublicPageHero, WebBtn } from '@/components/web/ui';
import { platformEconomics, type PlatformEconomics } from '@/lib/api';
import { toFaDigits } from '@/lib/persian';

/*
 * بند ۷ — «مدل اقتصادی و شفافیت» (/transparency):
 * صفحهٔ عمومی مالی وُدّا — هم‌پوستهٔ /content-policy با همان چیدمان حقوقی
 * (legal-layout). اعداد از GET /platform/economics خوانده می‌شود و در نبود
 * بک‌اند با پیش‌فرض‌های رسمی صفحه رندر می‌شود. کاملاً سمت سرور رندر می‌شود —
 * بدون کامپوننت کلاینت.
 */

export const metadata: Metadata = {
  title: 'مدل اقتصادی و شفافیت · وُدّا',
  description:
    'کارمزد پلتفرم، سیاست لغو و بازگشت وجه، جبران غیبت استاد، تسویه و برداشت، معیار امتیازدهی و حق اعتراض در وُدّا — با اعداد واقعی سامانه.',
};

/* پیش‌فرض‌های رسمی مدل اقتصادی — اگر سرویس اقتصادی در دسترس نباشد صفحه بی‌عدد نمی‌ماند */
const DEFAULT_ECONOMICS: PlatformEconomics = {
  commission_percent: 15,
  refund_full_hours: 12,
  refund_half_hours: 4,
  no_show_compensation_percent: 10,
  withdrawal_review_hours: 48,
  settlement_max_days: 7,
  refund_tiers: [
    { min_hours_before: 12, refund_percent: 100, title: 'بازگشت کامل وجه' },
    { min_hours_before: 4, refund_percent: 50, title: 'بازگشت ۵۰٪ + سهم رزرو وقت استاد' },
    { min_hours_before: 0, refund_percent: 0, title: 'بدون بازگشت — کل مبلغ به استاد' },
  ],
};

const faPercent = (value: number) => `${toFaDigits(value)}٪`;

/* شرط هر پلهٔ بازگشت وجه از مرز ساعت‌های پله‌ها ساخته می‌شود (مرتب نزولی) */
function refundTierCondition(index: number, tiers: PlatformEconomics['refund_tiers']): string {
  const sorted = [...tiers].sort((a, b) => b.min_hours_before - a.min_hours_before);
  const upper = sorted[index - 1]?.min_hours_before ?? 0;
  const lower = sorted[index]?.min_hours_before ?? 0;
  const hours = (value: number) => `${toFaDigits(value)} ساعت`;
  if (index === 0) return `لغو ${hours(lower)} یا بیشتر پیش از شروع جلسه`;
  if (lower > 0) return `لغو بین ${hours(lower)} تا ${hours(upper)} پیش از جلسه`;
  return `لغو کمتر از ${hours(upper)} پیش از جلسه`;
}

/* رنگ نشان درصد هر پله — بازگشت کامل اُلیو، جزئی روشن، صفر خنثی */
function refundTierBadge(percent: number): { background: string; color: string } {
  if (percent >= 100) return { background: 'var(--olive-600)', color: '#fff' };
  if (percent > 0) return { background: 'var(--olive-100)', color: 'var(--olive-700)' };
  return { background: 'var(--sand-150)', color: 'var(--ink-3)' };
}

const tierRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '11px 14px',
  borderRadius: 14,
  background: 'var(--sand-50)',
  border: '1px solid var(--sand-100)',
};

const chipStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '7px 13px',
  borderRadius: 999,
  background: 'var(--olive-50)',
  border: '1px solid var(--olive-100)',
  color: 'var(--olive-700)',
  fontSize: 11.5,
  fontWeight: 800,
};

const stepChipStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '7px 13px',
  borderRadius: 999,
  background: 'var(--sand-50)',
  border: '1px solid var(--sand-150)',
  color: 'var(--ink-2s)',
  fontSize: 11.5,
  fontWeight: 800,
};

const scaleChipStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '6px 11px',
  borderRadius: 999,
  background: 'var(--sand-50)',
  border: '1px solid var(--sand-150)',
  fontSize: 11,
  fontWeight: 700,
  color: 'var(--ink-2s)',
};

const noteBoxStyle: CSSProperties = {
  display: 'flex',
  gap: 9,
  alignItems: 'flex-start',
  marginTop: 14,
  padding: '11px 14px',
  borderRadius: 14,
  background: 'var(--sand-50)',
  border: '1px solid var(--sand-100)',
};

/* معیار نمرهٔ ۱ تا ۵ — همان مقیاسی که در فرم امتیاز جلسه به کاربر نشان داده می‌شود */
const RATING_SCALE: Array<[string, string]> = [
  ['۵', 'عالی'],
  ['۴', 'خوب'],
  ['۳', 'متوسط'],
  ['۲', 'ضعیف'],
  ['۱', 'ناکافی'],
];

export default async function TransparencyPage() {
  let econ: PlatformEconomics | null = null;
  try {
    econ = (await platformEconomics()).data;
  } catch {
    /* بک‌اند در دسترس نیست — صفحه با پیش‌فرض‌های رسمی رندر می‌شود */
  }
  const economics = econ ?? DEFAULT_ECONOMICS;
  const teacherShare = 100 - economics.commission_percent;
  const sortedTiers = [...economics.refund_tiers].sort((a, b) => b.min_hours_before - a.min_hours_before);

  return (
    <div style={{ background: 'var(--sand-50)', minHeight: '100vh' }}>
      <Nav />
      <PublicPageHero
        kicker="شفافیت مالی"
        title="مدل اقتصادی و شفافیت وُدّا"
        description="کارمزد، سیاست لغو و بازگشت وجه، جبران غیبت، تسویهٔ استادان و معیار امتیازدهی — همه در یک صفحه و بر پایهٔ اعداد واقعی سامانه."
        icon="coins"
      />

      <main className="public-container public-content">
        <div className="legal-layout">
          <aside className="legal-side">
            <span className="public-principle-icon"><Icon name="coins" size={22} /></span>
            <strong>مدل اقتصادی وُدّا</strong>
            <p>کارمزد واحد، بازگشت وجه مرحله‌ای و تسویهٔ شفاف — آنچه در اپ فعال است، همان است که در این صفحه منتشر می‌شود.</p>
            <div className="legal-side-meta">
              <span><Icon name="checkCircle" size={16} />بدون هزینهٔ پنهان</span>
              <span><Icon name="info" size={16} />اعداد مستقیم از سامانه</span>
            </div>
          </aside>

          <article className="legal-document">
            {/* ۱ — کارمزد پلتفرم */}
            <section className="legal-section">
              <span className="legal-index">{toFaDigits(1)}</span>
              <div>
                <h2>کارمزد پلتفرم</h2>
                <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
                  <strong style={{ fontSize: 44, fontWeight: 800, lineHeight: 1, color: 'var(--olive-700)', letterSpacing: '-1px' }}>{faPercent(economics.commission_percent)}</strong>
                  <span style={{ color: 'var(--ink-2s)', fontSize: 12.5, fontWeight: 700 }}>کارمزد پلتفرم از هر جلسهٔ برگزارشده</span>
                </div>
                <p style={{ marginTop: 10 }}>
                  از هر جلسهٔ برگزارشده فقط همین یک کارمزد گرفته می‌شود؛ {faPercent(teacherShare)} مبلغ جلسه مستقیم به استاد می‌رسد. هزینهٔ ثبت‌نام، اشتراک ماهانه یا کارمزد برداشت در وُدّا وجود ندارد.
                </p>
                <div
                  role="img"
                  aria-label={`تقسیم مبلغ هر جلسه: ${faPercent(teacherShare)} سهم استاد و ${faPercent(economics.commission_percent)} کارمزد پلتفرم`}
                  style={{ display: 'flex', height: 36, marginTop: 14, borderRadius: 999, overflow: 'hidden', border: '1px solid var(--sand-150)', background: '#fff' }}
                >
                  <div style={{ width: `${teacherShare}%`, display: 'grid', placeItems: 'center', background: 'var(--olive-600)', color: '#fff', fontSize: 11.5, fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {faPercent(teacherShare)} سهم استاد
                  </div>
                  <div style={{ width: `${economics.commission_percent}%`, display: 'grid', placeItems: 'center', background: 'var(--sand-150)', color: 'var(--ink-2s)', fontSize: 11.5, fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {faPercent(economics.commission_percent)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 16, marginTop: 8, fontSize: 10.5, color: 'var(--ink-3)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--olive-600)' }} aria-hidden="true" />
                    سهم استاد
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--sand-150)' }} aria-hidden="true" />
                    کارمزد پلتفرم
                  </span>
                </div>
                <div style={noteBoxStyle}>
                  <Icon name="info" size={15} style={{ color: 'var(--olive-600)', flexShrink: 0, marginTop: 3 }} />
                  <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.95, color: 'var(--ink-3)' }}>
                    استاندارد بازار جهانی آموزش آنلاین ۱۵ تا ۳۳ درصد است (italki و Verbling ۱۵٪، Preply تا ۳۳٪)؛ وُدّا در پایین‌ترین پلهٔ این استاندارد قرار دارد.
                  </p>
                </div>
              </div>
            </section>

            {/* ۲ — سیاست لغو و بازگشت وجه */}
            <section className="legal-section">
              <span className="legal-index">{toFaDigits(2)}</span>
              <div>
                <h2>سیاست لغو و بازگشت وجه</h2>
                <p>مبلغ هر رزرو هنگام ثبت مسدود می‌شود و اگر جلسه لغو شود، بازگشت وجه بر پایهٔ فاصلهٔ زمانی تا شروع جلسه در سه پله محاسبه می‌شود؛ پیش‌نمایش دقیق مبلغ، پیش از تأیید لغو در جزئیات همان جلسه در اپ نشان داده می‌شود.</p>
                <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
                  {sortedTiers.map((tier, index) => (
                    <div key={`${tier.min_hours_before}-${index}`} style={tierRowStyle}>
                      <span style={{ minWidth: 54, textAlign: 'center', padding: '7px 10px', borderRadius: 10, fontSize: 12.5, fontWeight: 800, whiteSpace: 'nowrap', ...refundTierBadge(tier.refund_percent) }}>
                        {faPercent(tier.refund_percent)}
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong style={{ display: 'block', fontSize: 12.5, color: 'var(--ink)' }}>{tier.title}</strong>
                        <small style={{ display: 'block', marginTop: 2, color: 'var(--ink-3)', fontSize: 11 }}>{refundTierCondition(index, economics.refund_tiers)}</small>
                      </span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, background: 'var(--olive-50)', border: '1px solid var(--olive-100)' }}>
                    <span style={{ width: 34, height: 34, flex: '0 0 34px', display: 'grid', placeItems: 'center', borderRadius: 11, background: 'var(--olive-100)', color: 'var(--olive-700)' }}>
                      <Icon name="shield" size={17} />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ display: 'block', fontSize: 12.5, color: 'var(--ink)' }}>لغو توسط استاد</strong>
                      <small style={{ display: 'block', marginTop: 2, color: 'var(--ink-3)', fontSize: 11 }}>بازگشت ۱۰۰٪ وجه به قرآن‌آموز در هر شرایطی — حتی در آخرین دقیقه.</small>
                    </span>
                    <span style={{ padding: '7px 10px', borderRadius: 10, background: 'var(--olive-600)', color: '#fff', fontSize: 12.5, fontWeight: 800, whiteSpace: 'nowrap' }}>۱۰۰٪</span>
                  </div>
                </div>
                <p style={{ marginTop: 10 }}>
                  مرزهای پله‌ها {toFaDigits(economics.refund_full_hours)} ساعت و {toFaDigits(economics.refund_half_hours)} ساعت پیش از جلسه‌اند؛ مبلغ سهم رزرو وقت استاد در پلهٔ میانی، جبران زمان رزروشدهٔ استاد است.
                </p>
              </div>
            </section>

            {/* ۳ — غیبت استاد و جبران */}
            <section className="legal-section">
              <span className="legal-index">{toFaDigits(3)}</span>
              <div>
                <h2>غیبت استاد و جبران</h2>
                <p>اگر استاد در زمان جلسهٔ رزروشده حاضر نشود، قرآن‌آموز می‌تواند از جزئیات همان جلسه «غیبت استاد» را ثبت کند. پس از رسیدگی مدیریت، کل مبلغ جلسه به‌صورت کامل به کیف پول بازمی‌گردد و جدا از آن، پاداش دلجویی از سمت پلتفرم به‌صورت اعتباری اضافه می‌شود.</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  <span style={chipStyle}>بازگشت کامل وجه جلسه</span>
                  <span style={chipStyle}>پاداش دلجویی {faPercent(economics.no_show_compensation_percent)} از سمت پلتفرم (اعتباری)</span>
                </div>
                <ul className="legal-list">
                  <li>ثبت غیبت از جزئیات جلسه در اپ — بدون نیاز به تماس با پشتیبانی.</li>
                  <li>رسیدگی توسط مدیریت و اعلام نتیجه به دو طرف جلسه.</li>
                  <li>اعتبار پاداش دلجویی برای رزرو جلسه‌های بعدی قابل استفاده است.</li>
                </ul>
              </div>
            </section>

            {/* ۴ — تسویه و برداشت */}
            <section className="legal-section">
              <span className="legal-index">{toFaDigits(4)}</span>
              <div>
                <h2>تسویه و برداشت</h2>
                <p>درآمد جلسات استاد پس از کسر کارمزد در کیف پول ثبت می‌شود و برداشت با فرآیند روشن و زمان‌های اعلام‌شده انجام می‌گیرد.</p>
                <ul className="legal-list">
                  <li>بررسی درخواست برداشت تا {toFaDigits(economics.withdrawal_review_hours)} ساعت.</li>
                  <li>واریز وجه به حساب بانکی تا {toFaDigits(economics.settlement_max_days)} روز کاری.</li>
                  <li>بدون کارمزد برداشت — کل موجودی قابل برداشت است.</li>
                  <li>گزارش تسویهٔ ماهانهٔ شفاف در پنل استاد — درآمد ناخالص، کارمزد، تعدیل و تسویهٔ خالص هر ماه جداگانه ثبت می‌شود.</li>
                </ul>
              </div>
            </section>

            {/* ۵ — امتیازدهی شفاف */}
            <section className="legal-section">
              <span className="legal-index">{toFaDigits(5)}</span>
              <div>
                <h2>امتیازدهی شفاف</h2>
                <p>امتیاز هر جلسه از سه عامل تشکیل می‌شود و هر عامل از ۱ تا ۵ نمره می‌گیرد؛ ستارهٔ کلی جلسه از ترکیب همین سه عامل ساخته می‌شود.</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  <span style={chipStyle}><Icon name="star" size={13} />کیفیت آموزش</span>
                  <span style={chipStyle}><Icon name="clock" size={13} />رعایت وقت</span>
                  <span style={chipStyle}><Icon name="message" size={13} />تعامل و برخورد</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
                  {RATING_SCALE.map(([value, label]) => (
                    <span key={value} style={scaleChipStyle}>
                      <strong style={{ color: 'var(--ink)' }}>{value}</strong>
                      {label}
                    </span>
                  ))}
                </div>
                <ul className="legal-list">
                  <li>امتیازها فقط از جلسات واقعی ثبت‌شده پذیرفته می‌شوند — هر جلسه فقط یک‌بار و تنها توسط قرآن‌آموز همان جلسه.</li>
                  <li>میانگین امتیازها عمومی است و در پروفایل استاد نمایش داده می‌شود.</li>
                </ul>
              </div>
            </section>

            {/* ۶ — حق اعتراض */}
            <section className="legal-section">
              <span className="legal-index">{toFaDigits(6)}</span>
              <div>
                <h2>حق اعتراض</h2>
                <p>هر طرف جلسه می‌تواند از جزئیات همان جلسه در اپ، «اختلاف جلسه» را با ذکر دلیل ثبت کند؛ موضوع توسط مدیریت رسیدگی و نتیجه با توضیح به دو طرف اعلام می‌شود.</p>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 7, marginTop: 12 }}>
                  <span style={stepChipStyle}>ثبت‌شده</span>
                  <Icon name="chevronL" size={13} style={{ color: 'var(--ink-3)' }} />
                  <span style={stepChipStyle}>در حال بررسی</span>
                  <Icon name="chevronL" size={13} style={{ color: 'var(--ink-3)' }} />
                  <span style={stepChipStyle}>تأیید یا رد با توضیح مدیریت</span>
                </div>
                <ul className="legal-list">
                  <li>همهٔ جابه‌جایی‌های مالی — کسر، بازگشت وجه، کارمزد و تسویه — در دفتر تراکنش‌ها قابل ردیابی است.</li>
                  <li>نتیجهٔ رسیدگی همراه با توضیح مدیریت برای هر دو طرف ثبت می‌شود.</li>
                </ul>
              </div>
            </section>
          </article>
        </div>

        <section className="public-inline-cta">
          <div>
            <small>مسیر یادگیری</small>
            <strong>همین حالا استاد مناسب را پیدا کنید و نخستین جلسه را با خیال راحت رزرو کنید.</strong>
          </div>
          <WebBtn href="/app" icon="arrowL">ورود به اپ</WebBtn>
        </section>
        <div className="legal-links-row" style={{ marginTop: 14 }}>
          <Link href="/content-policy"><Icon name="doc" size={14} />قوانین انتشار محتوا</Link>
          <Link href="/terms"><Icon name="doc" size={14} />قوانین استفاده</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
