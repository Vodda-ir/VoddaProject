import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import { serviceImageKey, serviceImageSrc } from '@/lib/home/discover';
import { formatFaNumber } from '@/lib/persian';
import { Nav, Footer } from '@/components/web/sections';
import { Icon } from '@/components/Icon';
import { PublicPageHero } from '@/components/web/ui';

/*
 * فاز صفر — «همهٔ خدمات و دسته‌های رسمی» (/catalog):
 * صفحهٔ عمومیِ کاتالوگ کامل؛ هر دسته یک بخش با لنگر cat-N و هر خدمت یک کارت
 * با تصویر موضوعی باندل‌شده و لینک مستقیم به اساتید همان خدمت + رزرو جلسهٔ آنلاین.
 * داده از همان api.catalog() صفحهٔ نخست می‌آید (پارتی کامل)؛ خطا → حالت خالی مهربان.
 */

export const metadata: Metadata = {
  title: 'کاتالوگ رسمی خدمات · وُدّا',
  description:
    'همهٔ خدمات و دسته‌های رسمی وُدّا در یک نگاه — عنوان‌های رسمی و بررسی‌شده، با لینک مستقیم به اساتید هر خدمت و رزرو جلسهٔ آنلاین.',
};

type CatalogGroup = { category: string; services: Array<{ id: number; title: string; description: string; icon: string }> };

/** واکشی کاتالوگ با سبک خطانگاری صفحهٔ نخست (getCatalogCategories) — خطا → حالت خالی. */
async function getCatalog(): Promise<{ groups: CatalogGroup[]; unavailable: boolean }> {
  try {
    const response = await api.catalog();
    return { groups: response.data?.categories ?? [], unavailable: false };
  } catch {
    return { groups: [], unavailable: true };
  }
}

export default async function CatalogPage() {
  const { groups, unavailable } = await getCatalog();
  const totalServices = groups.reduce((sum, group) => sum + group.services.length, 0);

  return (
    <div style={{ background: 'var(--sand-50)', minHeight: '100vh' }}>
      <Nav />
      <PublicPageHero
        kicker="همهٔ خدمات و دسته‌های رسمی"
        title="کاتالوگ رسمی خدمات وُدّا"
        description="هر عنوانی که در وُدّا می‌بینید، عنوان رسمی و بررسی‌شدهٔ همان خدمت است؛ چیزی ساختگی یا موقت در فهرست نیست. خدمت را انتخاب کنید تا اساتید همان موضوع و زمان‌های آزادشان را ببینید."
        icon="quran"
      />

      <main className="public-container public-content">
        {groups.length > 0 ? (
          <>
            {/* لنگرهای پرش به دسته‌ها — id هر بخش در پایین صفحه cat-N است */}
            <nav className="cat-anchor-row" aria-label="پرش به دسته‌های کاتالوگ">
              {groups.map((group, index) => (
                <a key={group.category} href={`#cat-${index + 1}`} className="cat-anchor-chip">
                  {group.category}
                </a>
              ))}
            </nav>

            {groups.map((group, index) => (
              <section key={group.category} id={`cat-${index + 1}`} className="cat-section" aria-label={`دستهٔ ${group.category}`}>
                <div className="vcat-hero">
                  {/* تصویر موضوعی دسته — همان تصویرسازی باندل‌شدهٔ کاتالوگ */}
                  <img
                    className="vcat-hero-img"
                    src={serviceImageSrc(serviceImageKey(group.category))}
                    alt=""
                    width={88}
                    height={88}
                    loading="lazy"
                  />
                  <span className="vcat-hero-text">
                    <span className="vcat-kicker">
                      <Icon name="quran" size={14} />
                      دستهٔ رسمی
                    </span>
                    <h2 className="vcat-title">{group.category}</h2>
                    <p className="vcat-sub">
                      {formatFaNumber(group.services.length)} خدمت رسمی — خدمت را انتخاب کنید تا اساتید همان موضوع را ببینید و جلسهٔ آنلاین رزرو کنید.
                    </p>
                  </span>
                </div>

                <div className="vcat-grid cat-grid">
                  {group.services.map((service, serviceIndex) => (
                    <Link
                      key={service.id}
                      href={`/services/${service.id}/teachers`}
                      className="vodda-service-card vsc-popular"
                      style={{ animationDelay: `${Math.min(serviceIndex, 8) * 40}ms` }}
                      aria-label={`اساتید و رزرو جلسهٔ آنلاین ${service.title}`}
                    >
                      <span className="vsc-banner" aria-hidden="true">
                        <img
                          src={serviceImageSrc(serviceImageKey(`${service.title} ${group.category}`))}
                          alt=""
                          width={252}
                          height={96}
                          loading="lazy"
                        />
                        <span className="vsc-banner-tint" />
                      </span>
                      <span className="vsc-body">
                        <strong className="vsc-title">{service.title}</strong>
                        {service.description ? <span className="cat-desc">{service.description}</span> : null}
                        <span className="vsc-foot">
                          <span className="vsc-cta">مشاهدهٔ اساتید<Icon name="arrowL" size={13} /></span>
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            ))}

            <p className="cat-total-line">
              {formatFaNumber(groups.length)} دستهٔ رسمی · {formatFaNumber(totalServices)} خدمت تأییدشده — همهٔ عنوان‌ها پیش از انتشار بررسی می‌شوند.
            </p>
          </>
        ) : (
          <div className="landing-empty-state" role="status">
            <span><Icon name="book" size={27} /></span>
            <strong>{unavailable ? 'ارتباط با کاتالوگ خدمات برقرار نیست' : 'کاتالوگ خدمات هنوز منتشر نشده'}</strong>
            <p>{unavailable ? 'چند لحظه بعد دوباره تلاش کنید.' : 'پس از انتشار خدمت‌های رسمی، فهرست کامل این‌جا نمایش داده می‌شود.'}</p>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
