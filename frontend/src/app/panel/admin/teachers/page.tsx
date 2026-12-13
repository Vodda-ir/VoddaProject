'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Avatar } from '@/components/web/ui';
import { Icon } from '@/components/Icon';
import {
  PanelButton,
  PanelEmpty,
  PanelPageHeader,
  PanelStatus,
} from '@/components/panel/PanelUI';
import {
  DataTable,
  Drawer,
  exportCsv,
  FilterTabs,
  KeyValueRow,
  SearchInput,
  TablePagination,
} from '@/components/admin/AdminUI';
import { fullUrl, getToken } from '@/lib/auth';
import { formatFaNumber, toFaDigits } from '@/lib/persian';
import { confirmDialog } from '@/lib/confirm';

type TeacherStatus = '' | 'pending' | 'approved' | 'rejected';
type TeacherTier = '' | 'international' | 'grade2' | 'grade3';

type TeacherRow = {
  id: number;
  field?: string;
  tag?: string;
  level?: string;
  city?: string;
  rating?: number;
  sessions?: number;
  reviews?: number;
  price30?: number;
  price60?: number;
  tier?: TeacherTier;
  /** کارت درجه ۱ — از overlay محلی BFF (۱.الف.۵) */
  is_tier1?: boolean;
  status?: Exclude<TeacherStatus, ''>;
  verified?: boolean;
  available?: boolean;
  /** آخرین دلیل رد ثبت‌شدهٔ مدیر */
  reject_reason?: string;
  // ── بند ۵ — سوابق حرفه‌ای متقاضی ──
  education?: string;
  certificates?: string[];
  experience_years?: number;
  languages?: string[];
  teaching_style?: string;
  intro_video_url?: string;
  bio?: string;
  user?: {
    id?: number;
    name?: string;
    mobile?: string;
    avatar_url?: string;
    active?: boolean;
    updated_at?: string;
  };
};

const FILTERS: Array<{ value: TeacherStatus; label: string }> = [
  { value: '', label: 'همه' },
  { value: 'pending', label: 'در انتظار' },
  { value: 'approved', label: 'تأییدشده' },
  { value: 'rejected', label: 'ردشده' },
];

const TIER_BADGE: Record<string, { label: string; tone: string }> = {
  international: { label: 'بین‌المللی (تیک آبی)', tone: 'info' },
  grade2: { label: 'کشوری (تیک سبز)', tone: 'green' },
  grade3: { label: 'استانی (تیک قرمز)', tone: 'rose' },
};

const TIER_OPTIONS: Array<{ value: TeacherTier; label: string }> = [
  { value: '', label: 'بدون نشان' },
  { value: 'international', label: 'بین‌المللی — تیک آبی (درجه ۱)' },
  { value: 'grade2', label: 'کشوری — تیک سبز (درجه ۲)' },
  { value: 'grade3', label: 'استانی — تیک قرمز (درجه ۳)' },
];

const STATUS_BADGE: Record<string, { label: string; tone: string }> = {
  pending: { label: 'در انتظار بررسی', tone: 'gold' },
  approved: { label: 'تأییدشده', tone: 'green' },
  rejected: { label: 'ردشده', tone: 'rose' },
};

/* پیشنهادهای آمادهٔ دلیل رد — کلیک، متن را در باکس می‌ریزد و ادمین می‌تواند ویرایش کند */
const REJECT_PRESETS = [
  'متن معرفی خیلی کوتاه است؛ لطفاً سوابق، روش تدریس و تجربهٔ خود را کامل‌تر بنویسید (حداقل چند خط).',
  'تصویر پروفایل مناسب نیست؛ لطفاً یک تصویر واقعی و شفاف از خودتان تنظیم کنید.',
  'تعرفهٔ ثبت‌شده از محدودهٔ معمول پلتفرم خارج است؛ لطفاً بازنگری کنید.',
  'عنوان مدرسی و حوزهٔ فعالیت هم‌خوان نیستند؛ لطفاً اصلاح کنید.',
  'برای این حوزه در حال حاضر ظرفیت تأیید نداریم؛ پس از تکمیل سوابق دوباره اقدام کنید.',
];

const PAGE_SIZE = 30;

function faRating(value?: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(Number(value || 0));
}

export default function AdminTeachers() {
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [status, setStatus] = useState<TeacherStatus>('');
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [field, setField] = useState('');
  const [counts, setCounts] = useState<Record<TeacherStatus, number>>({
    '': 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [selected, setSelected] = useState<TeacherRow | null>(null);
  /* رد با دلیل — مودال جدا از drawer تا متن دلیل پیش‌نویس‌شده هنگام بستن drawer گم نشود */
  const [rejectTarget, setRejectTarget] = useState<TeacherRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const token = getToken();

  const fetchCounts = useCallback(async () => {
    if (!token) return;
    const urls = FILTERS.map(({ value }) => {
      const sp = new URLSearchParams({ limit: '1', offset: '0' });
      if (value) sp.set('status', value);
      return `/api/backend/admin/teachers?${sp.toString()}`;
    });
    try {
      const responses = await Promise.all(urls.map((url) => fetch(url, { cache: 'no-store' })));
      const bodies = await Promise.all(responses.map((response) => response.json().catch(() => ({}))));
      if (responses.some((response) => !response.ok)) return;
      setCounts({
        '': Number(bodies[0]?.total || 0),
        pending: Number(bodies[1]?.total || 0),
        approved: Number(bodies[2]?.total || 0),
        rejected: Number(bodies[3]?.total || 0),
      });
    } catch {
      // Counts are supplementary; the directory itself still remains usable.
    }
  }, [token]);

  const fetchTeachers = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const sp = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(page * PAGE_SIZE),
      });
      if (status) sp.set('status', status);
      if (query.trim()) sp.set('q', query.trim());
      if (city.trim()) sp.set('city', city.trim());
      if (field.trim()) sp.set('field', field.trim());

      const response = await fetch(`/api/backend/admin/teachers?${sp.toString()}`, { cache: 'no-store' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'فهرست استادان دریافت نشد.');
      setTeachers(body.data || []);
      setTotal(Number(body.total || 0));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'فهرست استادان دریافت نشد.');
      setTeachers([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [token, page, status, query, city, field]);

  useEffect(() => {
    void fetchTeachers();
    void fetchCounts();
  }, [fetchTeachers, fetchCounts]);

  async function review(teacher: TeacherRow, approve: boolean, reason = '') {
    if (!token || busyId !== null || teacher.status !== 'pending') return;
    if (approve) {
      if (!(await confirmDialog(`پروفایل «${teacher.user?.name || 'استاد'}» تأیید شود؟`))) return;
    } else {
      if (!reason.trim()) {
        setRejectTarget(teacher);
        setRejectReason('');
        return;
      }
      setRejectTarget(null);
    }

    setBusyId(teacher.id);
    setError('');
    try {
      const response = await fetch(`/api/backend/admin/teachers/${teacher.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approve, reason }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `${approve ? 'تأیید' : 'رد'} استاد انجام نشد.`);
      await Promise.all([fetchTeachers(), fetchCounts()]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `${approve ? 'تأیید' : 'رد'} استاد انجام نشد.`);
    } finally {
      setBusyId(null);
    }
  }

  /** Verified badge + quality tier — the public trust markers learners see. */
  async function patchSettings(teacher: TeacherRow, payload: { verified?: boolean; tier?: TeacherTier }) {
    if (!token || busyId !== null) return;
    setBusyId(teacher.id);
    setError('');
    try {
      const response = await fetch(`/api/backend/admin/teachers/${teacher.id}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'ثبت تغییرات انجام نشد.');
      const updated = body.data as TeacherRow;
      setTeachers((previous) => previous.map((item) => (item.id === teacher.id ? { ...item, verified: updated.verified, tier: updated.tier } : item)));
      setSelected((current) => (current && current.id === teacher.id ? { ...current, verified: updated.verified, tier: updated.tier } : current));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ثبت تغییرات انجام نشد.');
    } finally {
      setBusyId(null);
    }
  }

  /** ۱.الف.۵ — پرچم درجه ۱ روی overlay محلی BFF (تایید ادمین). */
  async function patchTier1(teacher: TeacherRow, isTier1: boolean | null) {
    if (!token || busyId !== null) return;
    setBusyId(teacher.id);
    setError('');
    try {
      const response = await fetch('/api/backend/teacher-flags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacherId: teacher.id, isTier1 }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'ثبت درجه ۱ انجام نشد.');
      setTeachers((previous) => previous.map((item) => (item.id === teacher.id ? { ...item, is_tier1: isTier1 === null ? undefined : isTier1 } : item)));
      setSelected((current) => (current && current.id === teacher.id ? { ...current, is_tier1: isTier1 === null ? undefined : isTier1 } : current));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ثبت درجه ۱ انجام نشد.');
    } finally {
      setBusyId(null);
    }
  }

  const hasFilters = Boolean(query.trim() || city.trim() || field.trim() || status);

  return (
    <main className="ops-page">
      <PanelPageHeader
        eyebrow="مدیریت محتوا و اعتماد"
        title="مدیریت اساتید"
        description="بررسی درخواست استادی، کنترل نشان درجه و تأیید حساب — مهر رنگی درجه مستقیماً روی آواتار پروفایل عمومی استاد دیده می‌شود."
        actions={
          <>
            <PanelButton
              icon="download"
              onClick={() =>
                exportCsv(
                  'vodda-teachers',
                  ['شناسه', 'نام', 'موبایل', 'حوزه', 'شهر', 'وضعیت', 'درجه', 'امتیاز', 'جلسات', 'نظرها'],
                  teachers.map((teacher) => [
                    teacher.id,
                    teacher.user?.name || '',
                    teacher.user?.mobile || '',
                    teacher.field || '',
                    teacher.city || '',
                    STATUS_BADGE[teacher.status || 'pending']?.label ?? '',
                    TIER_BADGE[teacher.tier ?? '']?.label ?? 'بدون نشان',
                    Number(teacher.rating || 0),
                    Number(teacher.sessions || 0),
                    Number(teacher.reviews || 0),
                  ]),
                )
              }
            >
              خروجی CSV
            </PanelButton>
            <PanelButton icon="refresh" onClick={() => { void fetchTeachers(); void fetchCounts(); }}>
              به‌روزرسانی
            </PanelButton>
          </>
        }
      />

      <div className="adm-toolbar">
        <FilterTabs
          ariaLabel="وضعیت استادان"
          items={FILTERS}
          value={status}
          counts={counts}
          onChange={(value) => { setStatus(value); setPage(0); }}
        />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label className="adm-search" style={{ maxWidth: 150 }}>
            <Icon name="pin" size={15} />
            <input value={city} onChange={(event) => { setCity(event.target.value); setPage(0); }} placeholder="شهر" aria-label="فیلتر شهر" />
          </label>
          <label className="adm-search" style={{ maxWidth: 150 }}>
            <Icon name="book" size={15} />
            <input value={field} onChange={(event) => { setField(event.target.value); setPage(0); }} placeholder="حوزه" aria-label="فیلتر حوزه" />
          </label>
          <SearchInput value={query} onChange={(value) => { setQuery(value); setPage(0); }} placeholder="جست‌وجوی استاد…" />
          {hasFilters && <PanelButton icon="x" onClick={() => { setQuery(''); setCity(''); setField(''); setStatus(''); setPage(0); }}>پاک‌کردن</PanelButton>}
        </div>
      </div>

      {error && (
        <div className="ops-error" role="alert">
          <span>{error}</span>
          <PanelButton onClick={() => void fetchTeachers()}>تلاش دوباره</PanelButton>
        </div>
      )}

      <DataTable
        columns={[
          {
            key: 'teacher',
            header: 'استاد',
            render: (teacher) => (
              <div className="adm-cell-main">
                <Avatar size={40} imageUrl={fullUrl(teacher.user?.avatar_url)} />
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    {teacher.user?.name || 'استاد بدون نام'}
                    {teacher.verified && <Icon name="checkCircle" size={14} style={{ color: 'var(--olive-600)' }} />}
                  </strong>
                  <small>{teacher.tag || teacher.field || 'حوزه ثبت نشده'}{teacher.city ? ` · ${teacher.city}` : ''}</small>
                </div>
              </div>
            ),
          },
          {
            key: 'status',
            header: 'وضعیت',
            width: 120,
            render: (teacher) => {
              const normalized = teacher.status || 'pending';
              return <span className="adm-badge" data-tone={STATUS_BADGE[normalized]?.tone}>{STATUS_BADGE[normalized]?.label}</span>;
            },
          },
          {
            key: 'tier',
            header: 'درجه',
            width: 130,
            render: (teacher) =>
              teacher.tier ? (
                <span className="adm-badge" data-tone={TIER_BADGE[teacher.tier]?.tone}>{TIER_BADGE[teacher.tier]?.label}</span>
              ) : (
                <span style={{ color: 'var(--ink-4)', fontSize: 10.5 }}>—</span>
              ),
          },
          {
            key: 'score',
            header: 'عملکرد',
            width: 170,
            render: (teacher) => (
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'var(--ink-3)', fontSize: 10.5, whiteSpace: 'nowrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#8d6d1f', fontWeight: 700 }}>
                  <Icon name="star" size={12} fill />{Number(teacher.reviews) > 0 ? faRating(teacher.rating) : '—'}
                </span>
                <span>{toFaDigits(Number(teacher.sessions) || 0)} جلسه</span>
                <span>{toFaDigits(Number(teacher.reviews) || 0)} نظر</span>
              </div>
            ),
          },
          {
            key: 'actions',
            header: '',
            width: 210,
            align: 'end',
            render: (teacher) => {
              const normalized = teacher.status || 'pending';
              const busy = busyId === teacher.id;
              return (
                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  {normalized === 'approved' && (
                    <>
                      <PanelButton icon="settings" onClick={() => setSelected(teacher)}>مدیریت نشان</PanelButton>
                      <Link href={`/teachers/${teacher.id}`} target="_blank" className="ops-button" aria-label="مشاهده پروفایل">
                        <Icon name="user" size={15} />
                      </Link>
                    </>
                  )}
                  {normalized === 'pending' && (
                    <>
                      <PanelButton tone="danger" icon="x" disabled={busy} onClick={() => { setRejectTarget(teacher); setRejectReason(''); }}>رد</PanelButton>
                      <PanelButton tone="success" icon="check" disabled={busy} onClick={() => void review(teacher, true)}>
                        {busy ? '…' : 'تأیید'}
                      </PanelButton>
                    </>
                  )}
                  {normalized === 'rejected' && <PanelButton icon="doc" onClick={() => setSelected(teacher)}>مشخصات</PanelButton>}
                </div>
              );
            },
          },
        ]}
        rows={teachers}
        loading={loading}
        emptyIcon="users"
        emptyTitle="استادی با این فیلتر پیدا نشد"
        emptyDescription={hasFilters ? 'فیلترها را تغییر دهید یا همه استادان را نمایش دهید.' : 'هنوز پروفایل استادی ثبت نشده است.'}
        onRowClick={(teacher) => setSelected(teacher)}
      />

      <TablePagination page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />

      <Drawer
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.user?.name || 'استاد'}
      >
        {selected && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 2px 14px' }}>
              <Avatar size={56} imageUrl={fullUrl(selected.user?.avatar_url)} />
              <div>
                <strong style={{ display: 'block', fontSize: 14 }}>{selected.user?.name || 'استاد بدون نام'}</strong>
                <div style={{ display: 'flex', gap: 5, marginTop: 5, flexWrap: 'wrap' }}>
                  <span className="adm-badge" data-tone={STATUS_BADGE[selected.status || 'pending']?.tone}>{STATUS_BADGE[selected.status || 'pending']?.label}</span>
                  {selected.tier && <span className="adm-badge" data-tone={TIER_BADGE[selected.tier]?.tone}>{TIER_BADGE[selected.tier]?.label}</span>}
                  {selected.is_tier1 && <span className="adm-badge" data-tone="gold">🏆 کارت درجه ۱</span>}
                  {!selected.user?.active && <PanelStatus status="inactive">حساب غیرفعال</PanelStatus>}
                </div>
              </div>
            </div>

            <KeyValueRow label="حوزه / تخصص">{selected.field || '—'}{selected.tag ? ` · ${selected.tag}` : ''}</KeyValueRow>
            <KeyValueRow label="شهر">{selected.city || '—'}</KeyValueRow>
            <KeyValueRow label="مدرک">{selected.level || '—'}</KeyValueRow>
            <KeyValueRow label="موبایل"><span dir="ltr">{toFaDigits(selected.user?.mobile || '—')}</span></KeyValueRow>
            <KeyValueRow label="امتیاز">{Number(selected.reviews) > 0 ? `${faRating(selected.rating)} از ۵ (${toFaDigits(Number(selected.reviews) || 0)} نظر)` : 'بدون امتیاز'}</KeyValueRow>
            <KeyValueRow label="جلسات برگزارشده">{toFaDigits(Number(selected.sessions) || 0)}</KeyValueRow>
            <KeyValueRow label="تعرفه ۳۰ دقیقه">{formatFaNumber(Number(selected.price30 || 0))} تومان</KeyValueRow>
            <KeyValueRow label="تعرفه ۶۰ دقیقه">{formatFaNumber(Number(selected.price60 || 0))} تومان</KeyValueRow>

            {/* ── سوابق حرفه‌ای متقاضی (بند ۵) — برای قضاوت کامل ادمین ── */}
            {(selected.bio || selected.education || (selected.certificates && selected.certificates.length > 0) || Number(selected.experience_years) > 0 || (selected.languages && selected.languages.length > 0) || selected.teaching_style || selected.intro_video_url) && (
              <section style={{ marginTop: 14, padding: 14, border: '1px solid var(--sand-150)', borderRadius: 15, background: 'var(--sand-50)', display: 'grid', gap: 9 }}>
                <strong style={{ fontSize: 12.5 }}>سوابق حرفه‌ای</strong>
                {selected.bio && (
                  <div style={{ fontSize: 11.5, lineHeight: 2, color: 'var(--ink-2s)' }}>
                    <span style={{ fontWeight: 800, color: 'var(--ink-3)' }}>معرفی: </span>{selected.bio}
                  </div>
                )}
                {selected.education && <KeyValueRow label="تحصیلات">{selected.education}</KeyValueRow>}
                {Number(selected.experience_years) > 0 && <KeyValueRow label="سابقهٔ تدریس">{toFaDigits(Number(selected.experience_years))} سال</KeyValueRow>}
                {selected.certificates && selected.certificates.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {selected.certificates.map((item, index) => (
                      <span key={`${item}-${index}`} style={{ padding: '4px 9px', borderRadius: 999, background: 'var(--olive-100)', color: 'var(--olive-700)', fontSize: 10.5, fontWeight: 700 }}>{item}</span>
                    ))}
                  </div>
                )}
                {selected.languages && selected.languages.length > 0 && <KeyValueRow label="زبان‌ها">{selected.languages.join('، ')}</KeyValueRow>}
                {selected.teaching_style && (
                  <div style={{ fontSize: 11.5, lineHeight: 2, color: 'var(--ink-2s)' }}>
                    <span style={{ fontWeight: 800, color: 'var(--ink-3)' }}>سبک تدریس: </span>{selected.teaching_style}
                  </div>
                )}
                {selected.intro_video_url && (
                  <a href={selected.intro_video_url} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, color: 'var(--olive-700)', fontWeight: 700, textDecoration: 'underline' }}>
                    مشاهده ویدیوی معرفی ↗
                  </a>
                )}
              </section>
            )}

            {selected.status === 'rejected' && selected.reject_reason && (
              <section style={{ marginTop: 12, padding: '12px 14px', borderRadius: 14, background: 'rgba(196,74,74,.07)', border: '1px solid rgba(196,74,74,.25)' }}>
                <strong style={{ display: 'block', marginBottom: 3, fontSize: 12, color: 'var(--rose, #c44a4a)' }}>آخرین دلیل رد</strong>
                <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.9, color: 'var(--ink-2s)' }}>{selected.reject_reason}</p>
              </section>
            )}

            {(selected.status === 'approved' || selected.status === 'rejected') && (
              <section style={{ marginTop: 16, padding: 14, border: '1px solid var(--sand-150)', borderRadius: 15, background: 'var(--surface-warm)' }}>
                <strong style={{ display: 'block', marginBottom: 3, fontSize: 12.5 }}>نشان‌های عمومی</strong>
                <p style={{ margin: '0 0 12px', color: 'var(--ink-3)', fontSize: 10.5, lineHeight: 1.9 }}>
                  مهر رنگی درجه استاد روی آواتار پروفایل عمومی و نتایج جست‌وجو نمایش داده می‌شود؛ اساتید بدون درجه هیچ مهر و تیکی ندارند.
                </p>

                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12, cursor: 'pointer' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                    <Icon name="checkCircle" size={16} style={{ color: selected.verified ? 'var(--olive-600)' : 'var(--ink-4)' }} />
                    استاد تأییدشده (تأیید حساب استاد)
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(selected.verified)}
                    disabled={busyId === selected.id}
                    onClick={() => void patchSettings(selected, { verified: !selected.verified })}
                    style={{
                      width: 42,
                      height: 24,
                      borderRadius: 999,
                      border: 0,
                      cursor: 'pointer',
                      background: selected.verified ? 'var(--olive-600)' : 'var(--sand-200)',
                      position: 'relative',
                      transition: 'background .18s ease',
                    }}
                  >
                    <span style={{
                      position: 'absolute',
                      top: 3,
                      insetInlineStart: selected.verified ? 21 : 3,
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      background: '#fff',
                      boxShadow: '0 1px 4px rgba(0,0,0,.2)',
                      transition: 'inset-inline-start .18s ease',
                    }} />
                  </button>
                </label>

                <label style={{ display: 'grid', gap: 6, fontSize: 11, color: 'var(--ink-3)' }}>
                  درجه استاد
                  <select
                    value={selected.tier ?? ''}
                    disabled={busyId === selected.id}
                    onChange={(event) => void patchSettings(selected, { tier: event.target.value as TeacherTier })}
                    style={{
                      minHeight: 40,
                      padding: '8px 11px',
                      border: '1px solid var(--sand-200)',
                      borderRadius: 11,
                      background: '#fff',
                      color: 'var(--ink)',
                      fontFamily: 'inherit',
                      fontSize: 12,
                    }}
                  >
                    {TIER_OPTIONS.map((option) => (
                      <option key={option.value || 'none'} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
                {busyId === selected.id && <small style={{ display: 'block', marginTop: 8, color: 'var(--olive-700)' }}>در حال ثبت تغییر…</small>}

                {/* ۱.الف.۵ — پرچم کارت درجه ۱ (تایید ادمین) */}
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 14, marginBottom: 4, cursor: 'pointer' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                    <span aria-hidden="true">🏆</span>
                    کارت درجه ۱ (برگزیده)
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(selected.is_tier1)}
                    disabled={busyId === selected.id}
                    onClick={() => void patchTier1(selected, selected.is_tier1 ? null : true)}
                    style={{
                      width: 42,
                      height: 24,
                      borderRadius: 999,
                      border: 0,
                      cursor: 'pointer',
                      background: selected.is_tier1 ? '#bf9540' : 'var(--sand-200)',
                      position: 'relative',
                      transition: 'background .18s ease',
                    }}
                  >
                    <span style={{
                      position: 'absolute',
                      top: 3,
                      insetInlineStart: selected.is_tier1 ? 21 : 3,
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      background: '#fff',
                      boxShadow: '0 1px 4px rgba(0,0,0,.2)',
                      transition: 'inset-inline-start .18s ease',
                    }} />
                  </button>
                </label>
                <p style={{ margin: '0 0 12px', color: 'var(--ink-3)', fontSize: 10.5, lineHeight: 1.9 }}>
                  درجه ۱ وقتی فعال است که حداقل ۲ شرط برقرار باشد: تیک بین‌المللی، خدمات رایگان فعال، جلسات فوری با امتیاز ≥ ۲۰۰.
                  روشن‌کردن این سوییچ تأیید صریح ادمین را ثبت می‌کند؛ خاموش‌کردن آن به حالت خودکار برمی‌گردد.
                </p>
              </section>
            )}

            {selected.status === 'pending' && (
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <PanelButton tone="danger" icon="x" disabled={busyId === selected.id} onClick={() => { setRejectTarget(selected); setRejectReason(''); }}>رد پروفایل</PanelButton>
                <PanelButton tone="success" icon="check" disabled={busyId === selected.id} onClick={() => void review(selected, true)}>
                  {busyId === selected.id ? 'در حال ثبت…' : 'تأیید پروفایل'}
                </PanelButton>
              </div>
            )}

            {selected.status === 'approved' && (
              <Link href={`/teachers/${selected.id}`} target="_blank" className="ops-button" style={{ marginTop: 14, justifyContent: 'center' }}>
                <Icon name="user" size={15} /> مشاهده پروفایل عمومی
              </Link>
            )}
          </>
        )}
      </Drawer>

      {/* ── مودال رد با دلیل — دلیل برای استاد نمایش داده می‌شود و در درخواست بعدی به کمکش می‌آید ── */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ثبت دلیل رد"
          style={{
            position: 'fixed', inset: 0, zIndex: 90, display: 'grid', placeItems: 'center',
            background: 'rgba(32,39,25,.45)', padding: 16,
          }}
          onClick={(event) => { if (event.target === event.currentTarget) setRejectTarget(null); }}
        >
          <div style={{ width: 'min(520px, 100%)', maxHeight: '85vh', overflowY: 'auto', background: '#fff', borderRadius: 20, padding: 22, boxShadow: '0 20px 60px rgba(0,0,0,.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <span style={{ width: 38, height: 38, borderRadius: 12, display: 'grid', placeItems: 'center', background: 'rgba(196,74,74,.12)', color: 'var(--rose, #c44a4a)' }}><Icon name="info" size={19} /></span>
              <div>
                <strong style={{ fontSize: 14 }}>رد پروفایل «{rejectTarget.user?.name || 'استاد'}»</strong>
                <div style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 2 }}>دلیل ثبت‌شده برای استاد نمایش داده می‌شود؛ مشخص و سازنده بنویسید.</div>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {REJECT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRejectReason(preset)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 999,
                    border: '1px solid var(--sand-200)', background: '#fff', color: 'var(--ink-2s)',
                    fontFamily: 'inherit', fontSize: 10.5, fontWeight: 600, cursor: 'pointer', textAlign: 'right',
                  }}
                >
                  <Icon name="plus" size={11} /> {preset.length > 34 ? `${preset.slice(0, 34)}…` : preset}
                </button>
              ))}
            </div>

            <textarea
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value.slice(0, 500))}
              placeholder="مثلاً: متن معرفی خیلی کوتاه است؛ لطفاً سوابق تدریس خود را کامل‌تر بنویسید…"
              rows={4}
              style={{
                width: '100%', padding: '11px 13px', borderRadius: 13, border: '1px solid var(--sand-200)',
                fontFamily: 'inherit', fontSize: 12.5, lineHeight: 1.9, resize: 'vertical', background: '#fff', color: 'var(--ink)',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, marginBottom: 16 }}>
              <span style={{ fontSize: 10.5, color: 'var(--ink-4)' }}>{toFaDigits(rejectReason.length)} / {toFaDigits(500)} کاراکتر</span>
              {!rejectReason.trim() && <span style={{ fontSize: 10.5, color: 'var(--rose, #c44a4a)', fontWeight: 700 }}>ثبت دلیل رد الزامی است</span>}
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <PanelButton onClick={() => setRejectTarget(null)}>انصراف</PanelButton>
              <PanelButton
                tone="danger"
                icon="x"
                disabled={busyId === rejectTarget.id || !rejectReason.trim()}
                onClick={() => {
                  const target = rejectTarget;
                  const reason = rejectReason.trim();
                  if (!target || !reason) return;
                  setRejectTarget(null);
                  void review(target, false, reason);
                }}
              >
                {busyId === rejectTarget.id ? 'در حال ثبت…' : 'ثبت رد با این دلیل'}
              </PanelButton>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
