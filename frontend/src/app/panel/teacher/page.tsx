'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Avatar } from '@/components/web/ui';
import { Icon } from '@/components/Icon';
import {
  PanelButton,
  PanelEmpty,
  PanelMetric,
  PanelPageHeader,
  PanelSection,
  PanelStatus,
} from '@/components/panel/PanelUI';
import { api, type SessionListItem, type Teacher } from '@/lib/api';
import { avatarUrl, getToken } from '@/lib/auth';
import { formatFaNumber, toFaDigits } from '@/lib/persian';
import { formatLocalDate } from '@/lib/datetime';
import { confirmDialog } from '@/lib/confirm';

type TeacherScoreSnapshot = {
  points: number;
  levelLabel: string;
  levelIcon: string;
  progress: { current: number; next: number; pct: number; nextLabel: string | null };
  events: Array<{ label: string; points: number; createdAt: string }>;
};

function parseScoreSnapshot(value: unknown): TeacherScoreSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  const progress = data.progress as Record<string, unknown> | undefined;
  if (!progress) return null;
  const events = Array.isArray(data.events) ? data.events : [];
  return {
    points: Number(data.points) || 0,
    levelLabel: typeof data.levelLabel === 'string' ? data.levelLabel : 'مبتدی',
    levelIcon: typeof data.levelIcon === 'string' ? data.levelIcon : '🌱',
    progress: {
      current: Number(progress.current) || 0,
      next: Number(progress.next) || 0,
      pct: Number(progress.pct) || 0,
      nextLabel: typeof progress.nextLabel === 'string' ? progress.nextLabel : null,
    },
    events: events
      .map((event) => {
        if (!event || typeof event !== 'object') return null;
        const record = event as Record<string, unknown>;
        return {
          label: typeof record.label === 'string' ? record.label : '',
          points: Number(record.points) || 0,
          createdAt: typeof record.createdAt === 'string' ? record.createdAt : '',
        };
      })
      .filter((event): event is { label: string; points: number; createdAt: string } => Boolean(event && event.label)),
  };
}

export default function TeacherDashboard() {
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [wallet, setWallet] = useState(0);
  const [pending, setPending] = useState<SessionListItem[]>([]);
  const [upcoming, setUpcoming] = useState<SessionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  /* ۱.الف.۶ — امتیاز/سطح استاد (best-effort) */
  const [score, setScore] = useState<TeacherScoreSnapshot | null>(null);
  /* مسیر استادی — شمارندهٔ زمان‌های کاری برای چک‌لیست + وضعیت ارسال مجدد */
  const [workTimesCount, setWorkTimesCount] = useState(0);
  const [resubmitting, setResubmitting] = useState(false);
  const token = getToken();

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [meResponse, teacherResponse, pendingResponse, upcomingResponse] = await Promise.all([
        api.me(token),
        api.teacherMe(token),
        api.teacherSessions(token, 'pending'),
        api.teacherSessions(token, 'upcoming'),
      ]);
      setWallet(Number(meResponse.data.wallet) || 0);
      setTeacher(teacherResponse.data);
      setPending(pendingResponse.data || []);
      setUpcoming(upcomingResponse.data || []);
      // چک‌لیست مسیر استادی — شکست بی‌صدا است چون فقط پیشنهاد راهنماست.
      try {
        const workTimesResponse = await api.teacherWorkTimesMine(token);
        setWorkTimesCount((workTimesResponse.data || []).length);
      } catch {
        setWorkTimesCount(0);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'اطلاعات داشبورد استاد دریافت نشد.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  /* ۱.الف.۶ — امتیاز استاد پس از شناسه‌شدن پروفایل؛ خطا بی‌صدا نادیده گرفته می‌شود. */
  useEffect(() => {
    const teacherId = teacher?.id || 0;
    if (!teacherId) return;
    let cancelled = false;
    fetch(`/api/backend/score/teacher/${teacherId}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (!cancelled) setScore(parseScoreSnapshot(body?.data));
      })
      .catch(() => {
        if (!cancelled) setScore(null);
      });
    return () => {
      cancelled = true;
    };
  }, [teacher?.id]);

  async function respond(session: SessionListItem, approve: boolean) {
    if (!token || busyId !== null) return;
    const action = approve ? 'تأیید' : 'رد';
    if (!(await confirmDialog(`درخواست این جلسه ${action} شود؟`))) return;
    setBusyId(session.id);
    setError('');
    try {
      if (approve) await api.teacherAcceptSession(token, session.id);
      else await api.teacherRejectSession(token, session.id);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `${action} جلسه انجام نشد.`);
    } finally {
      setBusyId(null);
    }
  }

  const confirmedUpcoming = useMemo(
    () => upcoming.filter((session) => session.status === 'confirmed'),
    [upcoming],
  );

  const profileStatus = teacher?.status || 'pending';
  const servicesCount = teacher?.services?.filter((service) => service.active !== false).length || 0;

  /** استادِ ردشده پس از اصلاح، دوباره وارد صف بررسی می‌شود. */
  async function resubmitProfile() {
    if (!token || resubmitting) return;
    setResubmitting(true);
    setError('');
    try {
      await api.teacherResubmit(token);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ارسال دوباره انجام نشد.');
    } finally {
      setResubmitting(false);
    }
  }

  return (
    <main className="ops-page">
      <PanelPageHeader
        eyebrow="فضای کاری استاد"
        title="داشبورد استاد"
        description="درخواست‌های جدید، جلسه‌های پیش‌رو، وضعیت پروفایل و درآمد قابل برداشت را از یک نمای متمرکز مدیریت کنید."
        actions={<PanelButton icon="refresh" onClick={() => void load()}>به‌روزرسانی</PanelButton>}
      />

      {error && (
        <div className="ops-error" role="alert">
          <span>{error}</span>
          <PanelButton onClick={() => void load()}>تلاش دوباره</PanelButton>
        </div>
      )}

      <section style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0,1fr) auto',
        gap: 18,
        alignItems: 'center',
        marginBottom: 18,
        padding: '20px 22px',
        border: '1px solid var(--sand-150)',
        borderRadius: 20,
        background: 'linear-gradient(120deg,#fff,var(--olive-50))',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <Avatar size={58} ring tier={teacher?.tier} imageUrl={avatarUrl(teacher?.user?.avatar_url, teacher?.user?.updated_at)} />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 16 }}>{teacher?.user?.name || 'استاد وُدّا'}</strong>
              <PanelStatus status={profileTone(profileStatus)}>{profileLabel(profileStatus)}</PanelStatus>
            </div>
            <div style={{ marginTop: 4, color: 'var(--olive-700)', fontSize: 11.5, fontWeight: 700 }}>
              {teacher?.tag || teacher?.field || 'پروفایل استادی'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', marginTop: 7, color: 'var(--ink-3)', fontSize: 10 }}>
              {teacher?.city && <span><Icon name="pin" size={12} /> {teacher.city}</span>}
              <span>{servicesCount > 0 ? `${toFaDigits(servicesCount)} خدمت` : 'بدون خدمت ثبت‌شده'}</span>
              <span>{teacher?.available ? 'رزرو فعال' : 'رزرو غیرفعال'}</span>
            </div>
          </div>
        </div>
        {teacher?.status === 'approved' && (
          <Link href={`/teachers/${teacher.id}`} target="_blank" className="ops-button">
            <Icon name="user" size={16} /> پروفایل عمومی
          </Link>
        )}
      </section>

      {/* ── مسیر استادی — نقشهٔ راه برای پروفایل‌های در انتظار یا ردشده ── */}
      {profileStatus !== 'approved' && (
        <section style={{
          marginBottom: 18,
          padding: '20px 22px',
          border: `1px solid ${profileStatus === 'rejected' ? 'rgba(196,74,74,.35)' : 'var(--sand-150)'}`,
          borderRadius: 20,
          background: profileStatus === 'rejected' ? 'linear-gradient(120deg,#fff,#fdf1f1)' : 'linear-gradient(120deg,#fff,var(--sand-50))',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <span style={{ width: 38, height: 38, borderRadius: 12, display: 'grid', placeItems: 'center', background: profileStatus === 'rejected' ? 'rgba(196,74,74,.12)' : 'var(--olive-100)', color: profileStatus === 'rejected' ? 'var(--rose, #c44a4a)' : 'var(--olive-600)' }}>
              <Icon name={profileStatus === 'rejected' ? 'info' : 'trending'} size={19} />
            </span>
            <div>
              <strong style={{ fontSize: 14 }}>مسیر استادی شما</strong>
              <div style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 2 }}>
                {profileStatus === 'rejected'
                  ? 'با اصلاح موارد ذکرشده، درخواست خود را دوباره ارسال کنید'
                  : 'پروفایل شما در صف بررسی است؛ تکمیل موارد زیر بررسی را سریع‌تر و تأیید را محتمل‌تر می‌کند'}
              </div>
            </div>
          </div>

          {profileStatus === 'rejected' && teacher?.reject_reason && (
            <div role="status" style={{ marginTop: 10, padding: '12px 15px', borderRadius: 14, background: 'rgba(196,74,74,.08)', border: '1px solid rgba(196,74,74,.25)', fontSize: 12.5, lineHeight: 1.9, color: 'var(--ink-2s)' }}>
              <strong style={{ display: 'block', marginBottom: 3, color: 'var(--rose, #c44a4a)', fontSize: 12.5 }}>دلیل رد توسط مدیریت</strong>
              {teacher.reject_reason}
            </div>
          )}

          <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
            {[
              {
                label: 'پروفایل حداقلی: معرفی (۲۰ کاراکتر) و تعرفه',
                done: Boolean(teacher?.bio && teacher.bio.trim().length >= 20 && teacher?.price30 && teacher.price30 > 0),
                href: '/panel/teacher/profile',
              },
              {
                label: 'ثبت حداقل یک خدمت فعال',
                done: servicesCount > 0,
                href: '/panel/teacher/services',
              },
              {
                label: 'ثبت حداقل یک زمان کاری',
                done: workTimesCount > 0,
                href: '/panel/teacher/worktimes',
              },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px',
                  borderRadius: 13, border: '1px solid var(--sand-150)', background: '#fff',
                  textDecoration: 'none', transition: 'border-color .15s ease',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', flex: '0 0 22px',
                    background: item.done ? 'var(--olive-600)' : 'var(--sand-100)', color: item.done ? '#fff' : 'var(--ink-4)',
                  }}
                >
                  <Icon name={item.done ? 'check' : 'clock'} size={13} />
                </span>
                <span style={{ fontSize: 12.5, fontWeight: item.done ? 600 : 700, color: item.done ? 'var(--ink-3)' : 'var(--ink-2s)', textDecoration: item.done ? 'line-through' : 'none' }}>
                  {item.label}
                </span>
                {!item.done && <span style={{ marginInlineStart: 'auto', fontSize: 10.5, color: 'var(--olive-700)', fontWeight: 700 }}>تکمیل</span>}
              </Link>
            ))}
          </div>

          {profileStatus === 'rejected' && (
            <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
              <Link href="/panel/teacher/profile" className="ops-button" data-tone="primary">
                <Icon name="edit" size={15} /> اصلاح پروفایل
              </Link>
              <button
                type="button"
                onClick={() => void resubmitProfile()}
                disabled={resubmitting}
                className="ops-button"
                style={{ opacity: resubmitting ? 0.6 : 1 }}
              >
                <Icon name="refresh" size={15} /> {resubmitting ? 'در حال ارسال…' : 'ارسال دوباره برای بررسی'}
              </button>
            </div>
          )}
        </section>
      )}

      <div className="ops-metric-grid">
        <PanelMetric icon="wallet" label="موجودی قابل برداشت" value={loading ? '—' : `${formatFaNumber(wallet)} ت`} hint="موجودی فعلی حساب" />
        <PanelMetric icon="message" label="درخواست جدید" value={loading ? '—' : toFaDigits(pending.length)} hint="نیازمند پاسخ شما" tone={pending.length ? 'clay' : 'olive'} />
        <PanelMetric icon="calendar" label="جلسات تأییدشده پیش‌رو" value={loading ? '—' : toFaDigits(confirmedUpcoming.length)} hint="بدون احتساب pending" tone="info" />
        <PanelMetric icon="star" label="امتیاز" value={teacher && teacher.reviews > 0 ? toFaDigits(teacher.rating.toFixed(1)) : '—'} hint={`${toFaDigits(teacher?.reviews || 0)} نظر ثبت‌شده`} tone="gold" />
      </div>

      <div className="ops-two-column">
        <PanelSection
          title="درخواست‌های نیازمند پاسخ"
          description="درخواست‌های pending را تأیید یا رد کنید تا وضعیت جلسه مشخص شود."
          action={<Link href="/panel/teacher/requests" className="ops-button">مشاهده همه</Link>}
        >
          {loading ? (
            <div style={{ padding: 34, textAlign: 'center', color: 'var(--ink-3)', fontSize: 12 }}>در حال دریافت درخواست‌ها…</div>
          ) : pending.length === 0 ? (
            <PanelEmpty icon="checkCircle" title="درخواستی در انتظار نیست" description="در حال حاضر همه درخواست‌ها تعیین تکلیف شده‌اند." />
          ) : (
            pending.slice(0, 5).map((session) => {
              const busy = busyId === session.id;
              return (
                <article className="ops-row" key={session.id} style={{ opacity: busy ? .55 : 1 }}>
                  <Avatar size={42} imageUrl={avatarUrl(session.learner?.avatar_url, session.learner?.updated_at)} />
                  <div className="ops-row-main">
                    <div className="ops-row-title">
                      <strong>{session.learner?.name || 'قرآن‌آموز'}</strong>
                      <PanelStatus status="pending">در انتظار</PanelStatus>
                    </div>
                    <div className="ops-row-sub">
                      <span>{session.service}</span>
                      <span>· {formatLocalDate(session.local_date, 'fa', 'dayMonth') || session.local_date}</span>
                      <span>· {toFaDigits(session.local_start)}</span>
                    </div>
                    <div className="ops-row-meta">
                      <span>{toFaDigits(session.duration)} دقیقه</span>
                      <span>{formatFaNumber(session.price)} تومان</span>
                    </div>
                  </div>
                  <div className="ops-row-actions">
                    <PanelButton tone="danger" icon="x" disabled={busy} onClick={() => void respond(session, false)}>رد</PanelButton>
                    <PanelButton tone="success" icon="check" disabled={busy} onClick={() => void respond(session, true)}>
                      {busy ? 'در حال ثبت…' : 'تأیید'}
                    </PanelButton>
                  </div>
                </article>
              );
            })
          )}
        </PanelSection>

        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          {/* ۱.الف.۶ — کارت «سطح استاد» با نوار پیشرفت */}
          {score ? (
            <PanelSection
              title="سطح استاد"
              description="امتیاز از فعالیت واقعی شما ساخته می‌شود؛ سطح هرگز خودکار کاهش نمی‌یابد."
            >
              <div style={{ padding: 14, display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 42,
                      height: 42,
                      display: 'grid',
                      placeItems: 'center',
                      flex: '0 0 42px',
                      borderRadius: 13,
                      fontSize: 20,
                      background: 'var(--gold-bg, #f7efd9)',
                      border: '1px solid rgba(191,149,64,.35)',
                    }}
                  >
                    {score.levelIcon}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ display: 'block', fontSize: 13.5 }}>سطح فعلی: {score.levelLabel}</strong>
                    <span style={{ display: 'block', marginTop: 2, color: 'var(--ink-3)', fontSize: 11 }}>
                      {toFaDigits(String(score.points))} امتیاز
                      {score.progress.nextLabel
                        ? ` · ${toFaDigits(String(Math.max(0, score.progress.next - score.points)))} تا سطح «${score.progress.nextLabel}»`
                        : ' · بالاترین سطح' }
                    </span>
                  </div>
                </div>
                <div
                  role="progressbar"
                  aria-label="پیشرفت امتیاز تا سطح بعدی"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={score.progress.pct}
                  style={{ height: 9, borderRadius: 999, background: 'var(--sand-100)', overflow: 'hidden' }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(4, score.progress.pct))}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: 'linear-gradient(90deg,#bf9540,#e7d5a8)',
                      transition: 'width 420ms ease',
                    }}
                  />
                </div>
                {score.events.length > 0 ? (
                  <div style={{ display: 'grid', gap: 5 }}>
                    {score.events.slice(0, 4).map((event) => (
                      <div
                        key={`${event.label}-${event.createdAt}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: 10.5,
                          color: 'var(--ink-2s)',
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{event.label}</span>
                        <span style={{ fontWeight: 800, color: event.points >= 0 ? 'var(--olive-600)' : 'var(--rose)' }}>
                          {event.points >= 0 ? '+' : '−'}{toFaDigits(String(Math.abs(event.points)))}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </PanelSection>
          ) : null}

          <PanelSection title="دسترسی سریع" description="کارهای پرتکرار مدیریت آموزش.">
            <div className="ops-quick-actions">
              <TeacherQuickAction href="/panel/teacher/dispatch" icon="bell" label="فراخوان‌های زنده" />
              <TeacherQuickAction href="/panel/teacher/services" icon="book" label="مدیریت خدمات" />
              <TeacherQuickAction href="/panel/teacher/worktimes" icon="clock" label="زمان‌های کاری" />
              <TeacherQuickAction href="/panel/teacher/sessions" icon="calendar" label="جلسات" />
              <TeacherQuickAction href="/panel/teacher/wallet" icon="wallet" label="کیف پول" />
            </div>
          </PanelSection>

          <PanelSection title="خلاصه عملکرد">
            <div style={{ padding: 16, display: 'grid', gap: 11 }}>
              <SummaryRow label="جلسات تکمیل‌شده" value={toFaDigits(teacher?.sessions || 0)} />
              <SummaryRow label="نظر ثبت‌شده" value={toFaDigits(teacher?.reviews || 0)} />
              <SummaryRow label="خدمات ثبت‌شده" value={toFaDigits(servicesCount)} />
              <SummaryRow label="وضعیت رزرو" value={teacher?.available ? 'فعال' : 'غیرفعال'} />
            </div>
          </PanelSection>
        </div>
      </div>
    </main>
  );
}

function TeacherQuickAction({
  href,
  icon,
  label,
}: {
  href: string;
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
}) {
  return (
    <Link href={href} className="ops-quick-action">
      <span><Icon name={icon} size={17} /></span>
      <strong>{label}</strong>
    </Link>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ color: 'var(--ink-3)', fontSize: 11 }}>{label}</span>
      <strong style={{ fontSize: 12.5 }}>{value}</strong>
    </div>
  );
}

function profileLabel(status: string) {
  if (status === 'approved') return 'تأییدشده';
  if (status === 'rejected') return 'ردشده';
  return 'در انتظار بررسی';
}

function profileTone(status: string): 'approved' | 'pending' | 'rejected' {
  if (status === 'approved') return 'approved';
  if (status === 'rejected') return 'rejected';
  return 'pending';
}
