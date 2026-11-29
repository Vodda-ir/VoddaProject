'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Teacher } from '@/lib/api';
import { clearToken, avatarUrl } from '@/lib/auth';
import { formatFaNumber, toFaDigits } from '@/lib/persian';
import { Icon, type IconName } from '../Icon';
import { Avatar, GeoPattern, SectionTitle, WebBtn } from './ui';
import { TierSeal, TierChip } from './tier';
import { serviceImageSrc, type FreeServiceCard } from '@/lib/home/discover';

function PanelLink({ href, icon, label }: { href: string; icon: 'shield' | 'award' | 'user'; label: string }) {
  return (
    <Link href={href} style={panelLinkStyle}>
      <Icon name={icon} size={18} />
      <span style={{ flex: 1 }}>{label}</span>
      <Icon name="chevronL" size={14} />
    </Link>
  );
}

function UserMenu({ name, role, avatar, avatarVersion, hasTeacherProfile }: { name: string; role: string; avatar?: string; avatarVersion?: string | number | null; hasTeacherProfile: boolean }) {
  const [open, setOpen] = useState(false);
  const roleLabel = role === 'admin' ? 'ادمین' : role === 'teacher' ? 'استاد' : 'قرآن‌آموز';

  return (
    <div style={{ position: 'relative' }}>
      <button aria-label="منوی کاربر" aria-expanded={open} onClick={() => setOpen((value) => !value)} style={userButtonStyle}>
        <Icon name="user" size={20} stroke={1.8} />
      </button>
      {open && (
        <>
          <button aria-label="بستن منوی کاربر" style={menuBackdropStyle} onClick={() => setOpen(false)} />
          <div style={menuStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 14, borderBottom: '1px solid var(--sand-100)', marginBottom: 8 }}>
              {/* آواتار مربعی واحد — آواتار خود کاربر با کش‌باستینگ ?v= تا پس از تغییر، نسخهٔ جدید فوراً دیده شود */}
              <Avatar size={46} name={name} ring={!avatar} imageUrl={avatar ? avatarUrl(avatar, avatarVersion) : undefined} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
                <div style={{ marginTop: 2, color: 'var(--ink-3)', fontSize: 11.5 }}>{roleLabel}</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* همسان‌سازی با اپ — پنل‌های قدیمی بازنشسته شدند؛ همهٔ نقش‌ها به رابط اپ می‌روند */}
              {role === 'admin' && <PanelLink href="/app/a" icon="shield" label="پنل مدیریت" />}
              {hasTeacherProfile && <PanelLink href="/app/t" icon="award" label="پنل استاد" />}
              <PanelLink href="/app" icon="user" label="پنل کاربری" />
            </div>
            <div style={{ borderTop: '1px solid var(--sand-100)', marginTop: 8, paddingTop: 8 }}>
              <button
                onClick={async () => {
                  await clearToken();
                  window.location.assign('/');
                }}
                style={logoutStyle}
              >
                <Icon name="logout" size={18} />
                خروج از حساب
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function Nav() {
  const [user, setUser] = useState<{ name: string; role: string; avatar_url?: string; avatar_updated_at?: string | null; hasTeacherProfile: boolean } | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [announcement, setAnnouncement] = useState<{ text: string; link: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/backend/me', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (body?.data) {
          setUser({
            name: body.data.name || 'کاربر',
            role: body.data.role || 'learner',
            avatar_url: body.data.avatar_url,
            avatar_updated_at: body.data.updated_at ?? null,
            hasTeacherProfile: Boolean(body.data.teacher?.id),
          });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let cancelled = false;
    try {
      if (sessionStorage.getItem('vodda-announcement-dismissed') === '1') return;
    } catch { /* storage unavailable */ }
    fetch('/api/backend/settings', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (cancelled || !body?.data?.settings) return;
        const settings = body.data.settings as Record<string, string>;
        if (settings.announcement_on === 'true' && settings.announcement_text?.trim()) {
          setAnnouncement({ text: settings.announcement_text.trim(), link: settings.announcement_link || '' });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  /* لندینگ متمرکز — ناوبری سبک: فرآیند و چرایی برای آشنایی، «درباره» برای اعتماد؛
     کشف اساتید و رزرو، داخل اپ انجام می‌شود. */
  const links = [
    ['فرآیند یادگیری', '/#how'],
    ['چرا وُدّا', '/#why'],
    ['دربارهٔ وُدّا', '/about'],
  ];

  return (
    <header className="public-nav">
      {announcement && (
        <div
          className="public-announcement"
          role="status"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
            padding: '9px 40px 9px 14px', position: 'relative',
            background: 'linear-gradient(90deg, var(--olive-700), var(--olive-600))',
            color: '#fff', fontSize: 12.5, textAlign: 'center',
          }}
        >
          <Icon name="bell" size={14} />
          {announcement.link ? (
            <a href={announcement.link} style={{ color: '#fff', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>
              {announcement.text}
            </a>
          ) : (
            <strong style={{ fontWeight: 700 }}>{announcement.text}</strong>
          )}
          <button
            type="button"
            aria-label="بستن اعلان"
            onClick={() => {
              setAnnouncement(null);
              try { sessionStorage.setItem('vodda-announcement-dismissed', '1'); } catch { /* ignore */ }
            }}
            style={{ position: 'absolute', insetInlineEnd: 10, top: '50%', transform: 'translateY(-50%)', border: 0, background: 'rgba(255,255,255,.16)', color: '#fff', width: 24, height: 24, borderRadius: 999, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
          >
            <Icon name="x" size={13} />
          </button>
        </div>
      )}
      <div className="public-container public-nav-inner">
        {/* لندینگ متمرکز — chip شهر از ناوبری حذف شد؛ انتخاب شهر، بخشی از تجربهٔ کشف اپ است */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <Link href="/" style={brandStyle} aria-label="صفحه اصلی وُدّا">
            <img src="/vodda-logo.svg" alt="" style={{ width: 38, height: 38 }} />
            <span>
              <strong style={{ display: 'block', fontSize: 18, lineHeight: 1.2 }}>وُدّا</strong>
              <span className="brand-subtitle">همراه یادگیری</span>
            </span>
          </Link>
        </div>

        <nav className="desktop-nav" aria-label="ناوبری اصلی">
          {links.map(([label, href]) => (
            <Link key={href} href={href} className="public-nav-link">{label}</Link>
          ))}
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* دکمهٔ اصلی «ورود به اپ» — برجسته و همیشه در دسترس، حتی موبایل */}
          <AppEnterButton variant="nav" />
          {user ? <UserMenu name={user.name} role={user.role} avatar={user.avatar_url} avatarVersion={user.avatar_updated_at} hasTeacherProfile={user.hasTeacherProfile} /> : <span className="nav-login-wrap"><WebBtn size="sm" href="/panel/login" style={{ minHeight: 40, display: 'inline-flex', alignItems: 'center', borderRadius: 12 }}>ورود</WebBtn></span>}
          <button
            type="button"
            className="mobile-nav-toggle"
            aria-label={mobileOpen ? 'بستن منو' : 'باز کردن منو'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((value) => !value)}
          >
            <Icon name={mobileOpen ? 'x' : 'list'} size={21} />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <>
          <button className="mobile-menu-backdrop" aria-label="بستن منو" onClick={() => setMobileOpen(false)} />
          <div className="mobile-menu">
            {/* نخستین گزینهٔ منوی موبایل — همان CTA اصلی لندینگ */}
            <Link href="/app" onClick={() => setMobileOpen(false)} className="mobile-menu-teacher">
              <Icon name="grid" size={18} />
              <span style={{ flex: 1 }}>ورود به اپ وُدّا</span>
              <Icon name="arrowL" size={15} />
            </Link>
            {links.map(([label, href]) => (
              <Link key={href} href={href} onClick={() => setMobileOpen(false)}>
                <span>{label}</span>
                <Icon name="chevronL" size={16} />
              </Link>
            ))}
            {user ? (
              <Link href={user.hasTeacherProfile ? "/panel/teacher" : "/panel/teacher/register"} onClick={() => setMobileOpen(false)} className="mobile-menu-teacher">
                <Icon name="award" size={18} />
                {user.hasTeacherProfile ? 'پنل استاد' : 'ثبت درخواست استادی'}
              </Link>
            ) : (
              <Link href="/panel/login" onClick={() => setMobileOpen(false)}>
                <span>ورود</span>
                <Icon name="chevronL" size={16} />
              </Link>
            )}
          </div>
        </>
      )}
    </header>
  );
}

function AppPreview() {
  /* «landing-app-preview-v2» — نمونهٔ دقیق رابط تازهٔ اپ یونیورسال (نه نسخهٔ قدیمی):
   * هدر خانهٔ اپ (chip شهر + آواتار حرف‌نشان طلایی + سلام ساعت‌محور + اعلان‌ها)،
   * بنر تیرهٔ لوگو-محور «منافسه»، کارت اسلایدی صوتی/تلاوت با پس‌زمینهٔ تصویری و
   * دکمهٔ شیشه‌ای، کادر نئونی طلایی دسته‌بندی ۲×۲ و نوار پایین با دکمهٔ میانی
   * «فراخوان استاد» — همه با توکن‌های همان پالت اپ (متغیرهای زیتونی و طلایی). */
  const catTiles: Array<{ icon: IconName; name: string; count: string; img: string }> = [
    { icon: 'quran', name: 'قرآن‌آموزی پایه', count: '۱۹۶', img: '/images/home/cat-quran.webp' },
    { icon: 'book', name: 'تجوید و علوم قرائت', count: '۶۶', img: '/images/home/cat-tajweed.webp' },
    { icon: 'mic', name: 'صوت و لحن و هنر قرآنی', count: '۴۶', img: '/images/home/cat-voice.webp' },
    { icon: 'star', name: 'حفظ قرآن', count: '۶۴', img: '/images/home/cat-hifz.webp' },
  ];

  return (
    <div className="landing-app-stage" aria-label="نمایی از رابط تازهٔ اپ وُدّا">
      <div className="landing-orb landing-orb-gold" />
      <div className="landing-orb landing-orb-olive" />

      <span className="landing-preview-label">نمونه رابط تازهٔ اپ</span>
      <div className="landing-phone">
        {/* ── هدر خانهٔ اپ — chip شهر + آواتار حرف‌نشان + سلام + اعلان ── */}
        <div className="landing-app-head">
          <span className="landing-app-city"><Icon name="pin" size={11} /> تهران</span>
          <span className="landing-app-user">
            <span className="landing-app-avatar" aria-hidden="true">ق</span>
            <span className="landing-app-user-text">
              <small>عصر بخیر · یکشنبه ۱ آذر</small>
              <strong>قرآن‌آموز جان 🌿</strong>
            </span>
          </span>
          <span className="landing-app-bell"><Icon name="bell" size={17} /></span>
        </div>

        {/* ── بنر تیرهٔ لوگو-محور «منافسه» — هنر در سمت انتهایی مثل خود اپ ── */}
        <div className="landing-mona-mini" aria-hidden="true">
          <div className="landing-mona-mini-body">
            <span className="landing-mona-mini-kicker"><Icon name="award" size={10} /> سکوی رسمی مسابقات قرآنی</span>
            <strong className="landing-mona-mini-title">منافسه</strong>
            <small className="landing-mona-mini-desc">رقابت قرآنی آنلاین؛ ثبت‌نام، ارتقای سطح و جوایز.</small>
            <span className="landing-mona-mini-cta">همین حالا وارد شوید<Icon name="arrowL" size={11} /></span>
          </div>
          <span className="landing-mona-mini-art">
            <img src="/banners/monafeseh-logo.webp" alt="" loading="lazy" />
          </span>
        </div>

        {/* ── کارت اسلاید تلاوت — صحنهٔ تصویری با دکمهٔ شیشه‌ای (مثل ریل خانهٔ اپ) ── */}
        <div className="landing-picks" aria-hidden="true">
          <img src="/avatars/services/srv-quran.png" alt="" loading="lazy" />
          <span className="landing-picks-veil" />
          <span className="landing-picks-count"><Icon name="users" size={10} /> ۲۵ استاد</span>
          <strong className="landing-picks-title">تلاوت و روخوانی قرآن کریم</strong>
          <span className="landing-picks-cta">استاد این خدمت<Icon name="arrowL" size={11} /></span>
        </div>
        <div className="landing-mini-dots" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((d) => (
            <i key={d} className={d === 0 ? 'active' : undefined} />
          ))}
        </div>

        {/* ── دسته‌بندی موضوعات — کادر نئونی طلایی ۲×۲ مثل اپ ── */}
        <div className="landing-mini-cats-wrap">
          <div className="landing-mini-cats-head">
            <strong>دسته‌بندی موضوعات قرآنی</strong>
            <small>روی هر موضوع بزنید تا صفحهٔ زیردسته‌ها باز شود.</small>
          </div>
          <div className="landing-mini-cats">
            {catTiles.map((tile, index) => (
              <span key={tile.name} className="landing-mini-cat" data-vline={index % 2 === 0 ? 'y' : undefined} data-hline={index < 2 ? 'y' : undefined}>
                <span className="landing-mini-cat-icon">
                  <Icon name={tile.icon} size={20} />
                  <img src={tile.img} alt="" loading="lazy" />
                </span>
                <strong>{tile.name}</strong>
                <span className="landing-mini-cat-count"><Icon name="users" size={11} /> {tile.count} استاد فعال</span>
              </span>
            ))}
          </div>
        </div>

        {/* ── نوار پایین اپ — با دکمهٔ میانی «فراخوان استاد» ── */}
        <div className="landing-mini-bottom-nav">
          {([
            ['home', 'خانه', true],
            ['search', 'جستجو', false],
          ] as const).map(([icon, label, active]) => (
            <span key={label} className={active ? 'active' : undefined}>
              <Icon name={icon} size={15} />
              <small>{label}</small>
            </span>
          ))}
          <span className="landing-nav-fab-item">
            <span className="landing-nav-fab">
              <Icon name="megaphone" size={19} />
            </span>
            <small>فراخوان استاد</small>
          </span>
          {([
            ['calendar', 'جلسات', false],
            ['user', 'پروفایل', false],
          ] as const).map(([icon, label]) => (
            <span key={label}>
              <Icon name={icon} size={15} />
              <small>{label}</small>
            </span>
          ))}
        </div>
      </div>

      <div className="landing-floating-card landing-floating-card-top">
        <span className="landing-floating-icon"><Icon name="checkCircle" size={18} /></span>
        <span><strong>استاد درجه‌دار</strong><small>مهر بین‌المللی، درجه ۲ و درجه ۳</small></span>
      </div>
      <div className="landing-floating-card landing-floating-card-bottom">
        <span className="landing-floating-icon gold"><Icon name="megaphone" size={18} /></span>
        <span><strong>فراخوان استاد</strong><small>ثبت فوری درخواست جلسه</small></span>
      </div>
    </div>
  );
}

/* ═══ لندینگ متمرکز — دکمهٔ اصلی «ورود به اپ» ═══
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
            <span><Icon name="gift" size={16} /> خدمات رایگان برای شروع</span>
          </div>
        </div>

        <AppPreview />
      </div>
    </section>
  );
}

export function HowItWorks() {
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

/* کارت استاد وب — ۰.۷.۴ سبک اسنپ‌داکتر (دقیقاً مطابق snapp.doctor):
   کارت سفید تخت ۱۶۵×۲۰۰ با گوشهٔ ۱۲px و حاشیهٔ روشن؛ ردیف بالا: آواتار ۶۴px در یک سمت +
   ستون دو بج در سمت دیگر (امتیاز کهربایی با ستاره / قیمت یا تعداد جلسه با زمینهٔ زیتونی روشن)؛
   نام ۱۴px یک‌خطی با 🏆 برای درجهٔ ۱؛ تخصص ۱۲px دوخطی خاکستری؛ دکمهٔ outline تمام‌عرض پایین.
   با href کل کارت لینک می‌شود (نتایج جستجو)؛ بدون href فقط دکمهٔ پایین لینک است (صفحهٔ نخست). */
export function WebTeacherCard({ teacher, href }: { teacher: Teacher; href?: string }) {
  const name = teacher.user?.name || 'استاد وُدّا';
  const price = Math.max(0, teacher.price30 || teacher.services?.[0]?.price || 0);
  const sessions = Math.max(0, teacher.sessions || 0);
  /* ۱.الف.۴ — چراغ حضور روی آواتار (last_seen واقعی از بک‌اند) */
  const lastSeen = teacher.last_seen ?? null;
  const tier1 = teacher.is_tier1 === true;
  const profileHref = href ?? `/teachers/${teacher.id}`;
  const rating = teacher.rating > 0 ? toFaDigits(teacher.rating.toFixed(1)) : '';

  const card = (
    <article className={`vodda-teacher-card${tier1 ? ' vodda-card-tier1' : ''}`}>
      <span className="vtc-top">
        <span className="vtc-head">
          <span className="vtc-avatar">
            <Avatar
              size={64}
              ring
              tier={teacher.tier}
              imageUrl={avatarUrl(teacher.user?.avatar_url, teacher.user?.updated_at)}
              name={name}
              online={teacher.available !== false}
              lastSeen={lastSeen}
            />
          </span>
          <span className="vtc-pills">
            {rating ? (
              <span className="vtc-pill vtc-pill-rating">
                <Icon name="star" size={12} fill style={{ color: 'var(--gold, #bf9540)' }} />
                {rating}
              </span>
            ) : tier1 ? (
              <span className="vtc-pill vtc-pill-gold">🏆 استاد درجه ۱</span>
            ) : (
              <TierChip tier={teacher.tier} size={10.5} />
            )}
            {price > 0 ? (
              <span className="vtc-pill vtc-pill-info">{formatFaNumber(price)} تومان</span>
            ) : sessions > 0 ? (
              <span className="vtc-pill vtc-pill-info">
                <Icon name="clock" size={11} />
                {toFaDigits(sessions)} جلسه
              </span>
            ) : null}
          </span>
        </span>
        <strong className="vtc-name">
          {tier1 ? (
            <span className="vtc-trophy" title="استاد درجه ۱" aria-label="استاد درجه ۱">🏆</span>
          ) : null}
          <span className="vtc-name-text">{name}</span>
        </strong>
        <span className="vtc-tag">{teacher.tag || teacher.field || 'آموزش قرآن'}</span>
      </span>
      {href ? (
        <span className="vtc-cta">پروفایل و رزرو<Icon name="arrowL" size={14} /></span>
      ) : (
        <Link href={profileHref} className="vtc-cta" aria-label={`${name} — پروفایل و رزرو`}>
          پروفایل و رزرو<Icon name="arrowL" size={14} />
        </Link>
      )}
    </article>
  );

  if (!href) return card;
  return (
    <Link href={href} className="vodda-teacher-link" aria-label={`${name} — پروفایل و رزرو`}>
      {card}
    </Link>
  );
}

/* ═════════ ۱.ب.۴ — خدمات رایگان (وب) ═════════ */

/* ۰.۷.۵ — هویت دوم کارت خدمت (زیتونی/نعنایی): بنر تصویر با ته‌رنگ سبز + برچسب «رایگان»
   + ردیف استاد + دکمهٔ پر «رزرو جلسهٔ رایگان» — شکل و رنگ کاملاً جدا از هویت طلایی. */
export function FreeServiceCardRow({ card }: { card: FreeServiceCard }) {
  return (
    <Link
      href={`/teachers/${card.teacherId}?service=${card.id}`}
      className="vodda-service-card vsc-free"
      aria-label={`${card.title} رایگان با ${card.teacherName}`}
    >
      <span className="vsc-banner vsc-banner-free" aria-hidden="true">
        <img
          src={serviceImageSrc(card.imageKey)}
          alt=""
          width={236}
          height={98}
          loading="lazy"
          onError={(event) => { event.currentTarget.style.display = 'none'; }}
        />
        <span className="vsc-banner-tint vsc-banner-tint-free" />
        <span className="vsc-freebadge">
          <Icon name="gift" size={11} />
          رایگان
        </span>
      </span>
      <span className="vsc-body">
        <strong className="vsc-title">{card.title}</strong>
        <span className="vsc-teacher">
          <Avatar
            size={24}
            imageUrl={avatarUrl(card.avatarUrl || undefined)}
            name={card.teacherName}
            alt={card.teacherName}
          />
          <span className="vsc-teacher-name">{card.teacherName}</span>
          {card.tier ? <TierSeal tier={card.tier} size={13} /> : null}
        </span>
        <span className="vsc-foot">
          <span className="vsc-duration">
            <Icon name="clock" size={12} />
            {card.duration > 0 ? `${formatFaNumber(card.duration)} دقیقه` : 'جلسهٔ رایگان'}
          </span>
          <span className="vsc-cta vsc-cta-free">رزرو جلسهٔ رایگان<Icon name="arrowL" size={13} /></span>
        </span>
      </span>
    </Link>
  );
}

export function WhyVodda() {
  const items = [
    ['shield' as const, 'پروفایل بررسی‌شده', 'استاد پیش از تأیید مدیر در نتایج عمومی نمایش داده نمی‌شود.'],
    ['calendar' as const, 'زمان واقعی رزرو', 'بازه‌ها از برنامهٔ کاری استاد و تداخل جلسات فعال محاسبه می‌شوند.'],
    ['wallet' as const, 'جریان مالی شفاف', 'کسر، بازگشت وجه، درآمد و برداشت در دفتر تراکنش‌ها ثبت می‌شوند.'],
    ['star' as const, 'بازخورد معتبرتر', 'امتیاز فقط برای قرآن‌آموز همان جلسه و پس از تکمیل جلسه ثبت می‌شود.'],
  ] as const;

  return (
    <section id="why" className="landing-proof">
      <GeoPattern color="#fff" opacity={0.045} />
      <div className="public-container landing-proof-grid">
        <div style={{ position: 'relative', maxWidth: 420 }}>
          <span className="landing-proof-kicker">چرا وُدّا؟</span>
          <h2>شفافیت در مسیری که قرار است ساده باشد.</h2>
          <p>وُدّا تلاش می‌کند آنچه واقعاً در محصول فعال است، همان چیزی باشد که در صفحه عمومی وعده داده می‌شود.</p>
          <WebBtn href="/about" variant="white" icon="arrowL">بیشتر درباره وُدّا</WebBtn>
        </div>
        <div className="landing-proof-cards">
          {items.map(([icon, title, description]) => (
            <article key={title}>
              <span><Icon name={icon} size={23} /></span>
              <strong>{title}</strong>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function DownloadApp() {
  /* لندینگ متمرکز — فراخوان نهایی: پنل تیرهٔ برند با دکمهٔ معکوس؛
   * بزرگ‌ترین «ورود به اپ» صفحه، پس از معرفی و فرآیند. */
  return (
    <section id="enter" className="landing-app-cta">
      <div className="public-container">
        <div className="landing-app-cta-inner">
          <GeoPattern color="#fff" opacity={0.05} />
          <div className="landing-app-cta-copy">
            <span className="landing-app-cta-badge"><Icon name="sparkle" size={13} /> تجربهٔ کامل وُدّا در اپ</span>
            <strong>همین حالا مسیر یادگیری قرآن را شروع کنید</strong>
            <p>موضوع و سطح خود را انتخاب کنید، استاد تأییدشده بیابید و نخستین جلسهٔ آنلاین را رزرو کنید — همه در یک فضای امن و شفاف.</p>
          </div>
          <AppEnterButton variant="band" />
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  const productLinks = [
    ['فراخوان اساتید', '/app/dispatch'],
    ['جستجوی استاد', '/search'],
    ['همهٔ خدمات', '/catalog'],
    ['اپ وُدّا', '/app'],
    ['استاد شوید', '/panel/teacher/register'],
    ['ورود', '/panel/login'],
  ];
  const companyLinks = [
    ['درباره وُدّا', '/about'],
    ['تماس با ما', '/contact'],
    ['سؤالات متداول', '/faq'],
    ['وبلاگ', '/blog'],
  ];
  const legalLinks = [
    ['قوانین استفاده', '/terms'],
    ['حریم خصوصی', '/privacy'],
    ['قوانین انتشار محتوا', '/content-policy'],
    ['مدل اقتصادی و شفافیت', '/transparency'],
  ];

  return (
    <footer className="public-footer">
      <div className="public-container">
        <div className="public-footer-grid">
          <div className="public-footer-brand">
            <Link href="/" style={brandStyle}>
              <img src="/vodda-logo.svg" alt="" style={{ width: 40, height: 40 }} />
              <span><strong style={{ display: 'block', color: '#fff', fontSize: 19 }}>وُدّا</strong><small>همراه یادگیری قرآن کریم</small></span>
            </Link>
            <p>فضایی برای پیدا کردن استاد، رزرو زمان و مدیریت شفاف مسیر آموزشی.</p>
          </div>

          <FooterColumn title="محصول" links={productLinks} />
          <FooterColumn title="وُدّا" links={companyLinks} />
          <FooterColumn title="حقوقی" links={legalLinks} />
        </div>

        <div className="public-footer-bottom">
          <span>© {toFaDigits(new Date().getFullYear())} وُدّا</span>
          <a
            referrerPolicy="origin"
            target="_blank"
            rel="noopener noreferrer"
            href="https://trustseal.enamad.ir/?id=347889&Code=VR2ZLPGKpieibMTazPEF"
            style={{ display: 'inline-flex', alignItems: 'center', background: '#fff', borderRadius: 10, padding: '4px 10px' }}
          >
            <img
              referrerPolicy="origin"
              src="https://trustseal.enamad.ir/logo.aspx?id=347889&Code=VR2ZLPGKpieibMTazPEF"
              alt="نماد اعتماد الکترونیکی اینماد"
              {...{ code: 'VR2ZLPGKpieibMTazPEF' }}
              style={{ height: 44, width: 'auto', display: 'block', cursor: 'pointer' }}
            />
          </a>
          <span>همراه فارسی آموزش و خدمات قرآن کریم</span>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: string[][] }) {
  return (
    <div className="public-footer-column">
      <strong>{title}</strong>
      {links.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
    </div>
  );
}

const brandStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 9,
  color: 'var(--ink)',
};

const panelLinkStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 9,
  padding: '9px 10px',
  borderRadius: 10,
  color: 'var(--ink-2s)',
  fontSize: 13,
  fontWeight: 600,
};

const userButtonStyle: CSSProperties = {
  width: 40,
  height: 40,
  display: 'grid',
  placeItems: 'center',
  padding: 0,
  border: '1px solid var(--sand-200)',
  borderRadius: 13,
  color: 'var(--olive-700)',
  background: '#fff',
  cursor: 'pointer',
};

const menuBackdropStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 89,
  border: 0,
  background: 'transparent',
};

const menuStyle: CSSProperties = {
  position: 'absolute',
  zIndex: 90,
  insetInlineEnd: 0,
  top: 48,
  width: 245,
  padding: 12,
  border: '1px solid var(--sand-150)',
  borderRadius: 18,
  background: '#fff',
  boxShadow: 'var(--sh-lg)',
};

const logoutStyle: CSSProperties = {
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 9,
  padding: '9px 10px',
  border: 0,
  borderRadius: 10,
  color: 'var(--rose)',
  background: 'transparent',
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
};
