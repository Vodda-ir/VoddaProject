import 'server-only';

import type { NextRequest } from 'next/server';

/* ═════════ پیش‌نمایش محلی (فقط dev) ═════════
 * وقتی VODDA_PREVIEW_MOCK=1 روی سرور توسعهٔ محلی ست شده باشد، BFF به‌جای تماس با
 * بک‌اندِ غیرقابل‌دسترس، پاسخ نمونه برمی‌گرداند تا پنل پیش‌نمایش اپ قابل مشاهده باشد.
 * در تولید این فهرست هرگز فعال نمی‌شود (متغیر محیطی ست نمی‌شود) — رفتار BFF دست‌نخورده. */

export function previewMockEnabled(): boolean {
  return process.env.VODDA_PREVIEW_MOCK === '1';
}

type MockLearner = {
  id: number;
  name: string;
  role: string;
  mobile: string;
  avatar_url: string;
  city: string;
  wallet: number;
  created_at: string;
};

const MOCK_LEARNER: MockLearner = {
  id: 95,
  name: 'عارف رضائی',
  role: 'learner',
  mobile: '09121234567',
  avatar_url: '',
  city: 'تهران',
  wallet: 2_500_000,
  created_at: '2025-01-01T00:00:00Z',
};

const MOCK_CATALOG_CATEGORIES: Array<{ category: string; services: Array<{ id: number; title: string; description: string }> }> = [
  {
    category: 'قرآن‌آموزی پایه',
    services: [
      { id: 1, title: 'روخوانی قرآن کریم', description: 'آموزش روخوانی صحیح' },
      { id: 2, title: 'آموزش الفبا و نوآموزان', description: 'از الفبا تا جمله‌خوانی' },
      { id: 3, title: 'روان‌خوانی و اصلاح قرائت', description: 'تقویت روانی تلاوت' },
    ],
  },
  {
    category: 'تجوید و علوم قرائت',
    services: [
      { id: 4, title: 'آموزش تجوید قرآن کریم', description: 'قواعد تجوید عملی' },
      { id: 5, title: 'علوم قرائت', description: 'آشنایی با قرائات' },
      { id: 6, title: 'روایت حفص از عاصم', description: 'روایت رایج قرآن' },
    ],
  },
  {
    category: 'حفظ قرآن',
    services: [
      { id: 7, title: 'حفظ جزء سی قرآن', description: 'شروع حفظ از جزء سی' },
      { id: 8, title: 'حفظ کل قرآن کریم', description: 'برنامه حفظ کامل' },
      { id: 9, title: 'مرور و تثبیت حفظ', description: 'جلسات مرور حفظ' },
    ],
  },
  {
    category: 'صوت و لحن و هنر قرآنی',
    services: [
      { id: 10, title: 'آموزش صوت و لحن', description: 'قوت و ضعف صوت' },
      { id: 11, title: 'تواشیح و همخوانی', description: 'گروه‌خوانی قرآنی' },
      { id: 12, title: 'اذان و ابتهال', description: 'آموزش اذان و مناجات' },
    ],
  },
  {
    category: 'مفاهیم، تفسیر و علوم قرآن',
    services: [
      { id: 13, title: 'تفسیر قرآن کریم', description: 'تفسیر موضوعی و ترتیبی' },
      { id: 14, title: 'علوم قرآن', description: 'مبانی علوم قرآنی' },
      { id: 15, title: 'مفاهیم بنیادی قرآن', description: 'مفاهیم کلیدی آیات' },
    ],
  },
  {
    category: 'آموزش‌های ویژه',
    services: [
      { id: 16, title: 'قرآن‌آموزی کودکان', description: 'آموزش متناسب کودک' },
      { id: 17, title: 'قرآن‌آموزی نوجوانان', description: 'ویژه نوجوانان' },
      { id: 18, title: 'آموزش ادعیه و زیارات', description: 'ادعیه و زیارات مشهور' },
    ],
  },
  {
    category: 'آمادگی و مشاوره قرآنی',
    services: [
      { id: 19, title: 'آمادگی مسابقات قرآن', description: 'آمادگی رقابت‌های قرآنی' },
      { id: 20, title: 'مشاوره و راهبرد حفظ', description: 'برنامه‌ریزی شخصی حفظ' },
    ],
  },
];

type MockService = { id: number; title: string; duration: number; price: number; icon: string; active: boolean; mode?: string };

function mockTeacher(
  id: number,
  name: string,
  city: string,
  female: boolean,
  tier: string,
  rating: number,
  reviews: number,
  services: MockService[],
  avatar: string,
) {
  return {
    id,
    user_id: 100 + id,
    /* آواتار نمونهٔ پیش‌نمایش از دارایی‌های عمومی اپ — فقط در mock؛ تولید از API واقعی می‌آید */
    user: { name, avatar_url: `/avatars/teachers/${avatar}` },
    field: 'آموزش قرآن کریم',
    tag: services[0]?.title ?? 'قرآن',
    level: 'پیشرفته',
    city,
    bio: `مدرس ${services.map((service) => service.title).join(' و ')}`,
    price30: Math.round((services[0]?.price ?? 200_000) * 0.6),
    price60: services[0]?.price ?? 200_000,
    female,
    verified: true,
    /* ۰.۹.۰ — دو استاد mock با درجهٔ ۱ تا قاب نئونی نفس‌کشنده در پیش‌نمایش دیده شود */
    is_tier1: id === 1 || id === 4,
    /* ۱.۲ — یکی دو استاد آفلاین تا چراغ قرمز چشمک‌زن در پیش‌نمایش دیده شود */
    available: id !== 3 && id !== 7,
    /* ۱.۲ — نگاشت درجهٔ نمونه به کلید واقعی tierMeta تا مهر آبی/سبز/قرمز در پیش‌نمایش دیده شود */
    tier: tier === 'gold' ? 'international' : tier === 'silver' ? 'grade2' : 'grade3',
    instant_enabled: id % 3 === 1,
    /* جلسات حضوری (۱.۱۰) — استاد نمونهٔ ۱ نشانی دفتر دارد تا ویزارد حضوری کامل دیده شود */
    in_person_address: id === 1 ? 'تهران، خیابان ولیعصر، کوچهٔ مهر، پلاک ۱۲، واحد ۳' : '',
    free_enabled: id % 5 === 2,
    rating,
    /* بند ۷ — تفکیک سه‌عاملی امتیاز جلسه‌ها (کیفیت آموزش، رعایت وقت، تعامل) — فقط mock */
    rating_breakdown: { quality: 4.9, punctuality: 4.7, interaction: 4.8, rated_factors: 41 },
    /* فاز دو — بند ۵: پروفایل استاد نسخهٔ ۲ — فقط mock؛ در تولید از API واقعی می‌آید */
    education: id % 4 === 3 ? '' : 'کارشناس علوم قرآنی — حوزهٔ علمیه',
    certificates: id % 3 === 2 ? [] : ['اجازهٔ روایت حفص از عاصم', 'مربی‌گری تجوید — سازمان تبلیغات اسلامی'],
    experience_years: id % 4 === 3 ? 0 : 6 + (id % 9),
    languages: id % 2 === 0 ? ['fa', 'ar', 'en'] : ['fa', 'ar'],
    intro_video_url: id === 1 ? 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4' : '',
    teaching_style: id % 4 === 3 ? '' : 'تدریس مبتنی بر تکرار شنیداری و تصحیح لحظه‌ای تلاوت؛ هر جلسه با مرور جلسهٔ پیش آغاز می‌شود.',
    stats: {
      factor_averages: { quality: 4.9, punctuality: 4.7, interaction: 4.8 },
      member_since: '2025-01-10T00:00:00Z',
      completion_rate: id === 3 ? 0 : 96 - id,
    },
    reviews,
    sessions: reviews * 4,
    followers: reviews * 2,
    created_at: '2025-01-10T00:00:00Z',
    services,
  };
}

function service(id: number, title: string, price: number): MockService {
  return { id, title, duration: 60, price, icon: 'book', active: true, mode: '' };
}

/** خدمت رایگان نمونهٔ پیش‌نمایش — مدت ۳۰ دقیقه برای بج ساعت کارت رایگان */
function freeService(id: number, title: string): MockService {
  return { id, title, duration: 30, price: 0, icon: 'gift', active: true, mode: '' };
}

/* ۱.۷ — خدمات آنلاین سه‌حالتهٔ نمونه (تلفنی/متنی/تصویری) تا ویزارد رزرو در
 * پیش‌نمایش با انتخاب روش برگزاری و قیمت‌های مستقل دیده شود — فقط mock. */
function onlineService(id: number, title: string, price: number, mode: 'voice' | 'text' | 'video', duration: number): MockService {
  const icon = mode === 'voice' ? 'phone' : mode === 'text' ? 'message' : 'video';
  return { id, title, duration, price, icon, active: true, mode };
}

/** جلسهٔ حضوری نمونهٔ پیش‌نمایش — مرحلهٔ محل برگزاری + موضوع + زمان + پرداخت */
function inPersonService(id: number, title: string, price: number, duration: number): MockService {
  return { id, title, duration, price, icon: 'pin', active: true, mode: 'in_person' };
}

const MOCK_TEACHERS = [
  mockTeacher(1, 'استاد احمد محمدی', 'تهران', false, 'gold', 4.8, 32, [
    service(1, 'روخوانی قرآن کریم', 320_000),
    onlineService(101, 'تماس تلفنی قرآنی', 180_000, 'voice', 30),
    onlineService(102, 'چت پرسش و پاسخ قرآنی', 120_000, 'text', 40),
    onlineService(103, 'کلاس تصویری تجوید', 350_000, 'video', 60),
    /* جلسهٔ حضوری نمونه — بخش «خدمات حضوری» و ویزارد مخصوص حضور */
    inPersonService(104, 'جلسهٔ حضوری', 300_000, 60),
    service(2, 'آموزش الفبا و نوآموزان', 200_000),
  ], 't-01.png'),
  mockTeacher(2, 'استاد فاطمه حسینی', 'قم', true, 'silver', 4.9, 41, [service(1, 'روخوانی قرآن کریم', 280_000), service(3, 'روان‌خوانی و اصلاح قرائت', 300_000), freeService(19, 'آشنایی با روخوانی — جلسهٔ آغازین')], 't-02.png'),
  mockTeacher(3, 'استاد رضا کریمی', 'مشهد', false, 'bronze', 4.5, 18, [service(2, 'آموزش الفبا و نوآموزان', 220_000)], 't-03.png'),
  mockTeacher(4, 'استاد مریم احمدی', 'تهران', true, 'gold', 4.9, 55, [service(4, 'آموزش تجوید قرآن کریم', 360_000), service(6, 'روایت حفص از عاصم', 380_000)], 't-04.png'),
  mockTeacher(5, 'استاد علی رضایی', 'اصفهان', false, 'silver', 4.6, 27, [service(5, 'علوم قرائت', 300_000), service(4, 'آموزش تجوید قرآن کریم', 300_000)], 't-05.png'),
  mockTeacher(6, 'استاد زهرا موسوی', 'قم', true, 'gold', 5.0, 63, [service(7, 'حفظ جزء سی قرآن', 340_000), service(9, 'مرور و تثبیت حفظ', 190_000), freeService(20, 'مشاورهٔ مسیر حفظ قرآن')], 't-06.png'),
  mockTeacher(7, 'استاد حسین عبدی', 'شیراز', false, 'gold', 4.8, 48, [service(8, 'حفظ کل قرآن کریم', 400_000)], 't-07.png'),
  mockTeacher(8, 'استاد نرگس اسدی', 'تهران', true, 'silver', 4.7, 38, [service(10, 'آموزش صوت و لحن', 380_000), service(12, 'اذان و ابتهال', 320_000)], 't-08.png'),
  mockTeacher(9, 'استاد محمد قاسمی', 'کرج', false, 'silver', 4.4, 21, [service(11, 'تواشیح و همخوانی', 290_000)], 't-09.png'),
  mockTeacher(10, 'استاد سارا نوری', 'یزد', true, 'gold', 4.9, 52, [service(13, 'تفسیر قرآن کریم', 350_000), service(15, 'مفاهیم بنیادی قرآن', 330_000), freeService(21, 'گام نخست تفسیر — رایگان')], 't-10.png'),
  mockTeacher(11, 'استاد جعفر صادقی', 'تهران', false, 'bronze', 4.3, 15, [service(14, 'علوم قرآن', 310_000)], 't-11.png'),
  mockTeacher(12, 'استاد لیلا کاظمی', 'تبریز', true, 'silver', 4.7, 33, [service(16, 'قرآن‌آموزی کودکان', 250_000), service(18, 'آموزش ادعیه و زیارات', 240_000)], 't-12.png'),
];

function jsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/* وضعیت جلسات نمونهٔ پیش‌نمایش — «پایان جلسه» استاد وضعیت را به done می‌برد */
const completedMockSessions = new Set<number>();

/* بند ۷ — لغو جلسه از سمت استاد — وضعیت کارت جلسه به canceled می‌رود */
const canceledMockSessions = new Set<number>();

/* بند ۷ — جابه‌جایی جلسهٔ نمونهٔ پیش‌نمایش: پیشنهاد معلق + زمان پذیرفته‌شدهٔ جلسه */
type MockRescheduleProposal = { new_at: string; proposed_by: string; proposed_at: string };
const mockReschedules = new Map<number, MockRescheduleProposal>();
const mockMovedSessions = new Map<number, string>();

/* بند ۷ — اختلاف جلسات نمونهٔ پیش‌نمایش — سبد مشترک قرآن‌آموز، استاد و ادمین */
type MockDispute = {
  id: number;
  session_id: number;
  reason: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved' | 'rejected';
  opened_by_role: string;
  opened_by_name?: string;
  resolution?: string;
  refund_amount?: number;
  compensation?: number;
  teacher_share?: number;
  session_title?: string;
  created_at: string;
};
let mockDisputeSeq = 502;
const mockDisputes: MockDispute[] = [
  {
    id: 501,
    session_id: 9001,
    reason: 'teacher_absent',
    description: 'استاد در زمان مقرر در کلاس حاضر نشد و به پیام‌ها پاسخ نداد؛ لطفاً وجه جلسه بازگردانده شود.',
    status: 'open',
    opened_by_role: 'learner',
    opened_by_name: 'عارف رضائی',
    session_title: 'آموزش الفبا و قرآن‌آموزی از پایه',
    created_at: '2026-11-28T10:20:00Z',
  },
  {
    id: 500,
    session_id: 9002,
    reason: 'quality_issue',
    description: 'کیفیت صدا در کل جلسه مطلوب نبود و نیمی از جلسه صرف رفع اشکال فنی شد.',
    status: 'resolved',
    opened_by_role: 'learner',
    opened_by_name: 'عارف رضائی',
    resolution: 'پس از بررسی گفته‌های دو طرف، ۵۰٪ وجه به قرآن‌آموز بازگشت داده شد.',
    refund_amount: 150000,
    compensation: 0,
    teacher_share: 0,
    session_title: 'روان‌خوانی و فصالت در تلاوت',
    created_at: '2026-11-15T17:45:00Z',
  },
];

/* بند ۷ — مدل اقتصادی نمونهٔ پیش‌نمایش — همان پیش‌فرض‌های صفحهٔ /transparency */
const MOCK_ECONOMICS = {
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

/* ═══ فاز دو — بند ۴: آزمون تعیین سطح — بانک سؤال نمونهٔ پیش‌نمایش (تطابق seed بک‌اند) ═══ */
type MockPlacementQuestion = {
  id: number;
  skill: 'recitation' | 'tajweed' | 'memorization' | 'comprehension';
  difficulty: number;
  prompt: string;
  options: string[];
  correct: number;
};

const MOCK_PLACEMENT_QUESTIONS: MockPlacementQuestion[] = [
  { id: 1, skill: 'recitation', difficulty: 1, prompt: 'واژهٔ «قَالَ» چگونه خوانده می‌شود؟', options: ['قا-اِل', 'قائِل', 'قالَ (با فتحه)', 'قِيلَ'], correct: 2 },
  { id: 2, skill: 'recitation', difficulty: 2, prompt: 'حرف مشدَّد (دارای « ّ ») چگونه خوانده می‌شود؟', options: ['یک بار آرام', 'دو بار با تأکید', 'حذف می‌شود', 'کشیده خوانده می‌شود'], correct: 1 },
  { id: 3, skill: 'recitation', difficulty: 2, prompt: 'در واژهٔ «مِنْ» حرف «ن» چه حالتی دارد؟', options: ['متحرک است', 'ساکن است', 'مشدَّد است', 'بلند خوانده می‌شود'], correct: 1 },
  { id: 4, skill: 'tajweed', difficulty: 1, prompt: 'قاعدهٔ «إقلاب» هنگام چه چیزی رخ می‌دهد؟', options: ['نون ساکن پیش از حرف «ب»', 'میم پیش از نون', 'لام پیش از ر', 'الف پس از همزه'], correct: 0 },
  { id: 5, skill: 'tajweed', difficulty: 2, prompt: 'حروف قلقله کدام‌اند؟', options: ['ق ط ب ج د', 'س ش ص ض', 'ه ی و ن', 'ا ل م ر'], correct: 0 },
  { id: 6, skill: 'tajweed', difficulty: 3, prompt: 'إخفای حقیقی به چند حرف تعلق می‌گیرد؟', options: ['۶ حرف', '۱۵ حرف', '۴ حرف', '۷ حرف'], correct: 1 },
  { id: 7, skill: 'memorization', difficulty: 1, prompt: 'ادامهٔ آیه: «إِنَّ مَعَ الْعُسْرِ...»', options: ['يُسْرًا', 'بَلَاغًا', 'فَرَحًا', 'عَذَابًا'], correct: 0 },
  { id: 8, skill: 'memorization', difficulty: 2, prompt: 'سورهٔ «الفاتحه» چند آیه دارد؟', options: ['۵', '۶', '۷', '۹'], correct: 2 },
  { id: 9, skill: 'memorization', difficulty: 3, prompt: 'آیهٔ «فَاذْكُرُونِي أَذْكُرْكُمْ» در کدام سوره است؟', options: ['بقره', 'انفال', 'طه', 'مائده'], correct: 0 },
  { id: 10, skill: 'comprehension', difficulty: 1, prompt: '«الرَّحْمَٰن» به چه معناست؟', options: ['صاحب رحمت عام برای همهٔ آفریدگان', 'خداوند حسابگر', 'پادشاه روز جزا', 'یکتای بی‌همتا'], correct: 0 },
  { id: 11, skill: 'comprehension', difficulty: 2, prompt: 'مفهوم «تزکیه» در قرآن چیست؟', options: ['پاک‌سازی نفس', 'روزه گرفتن', 'گردآوری مال', 'سجدهٔ طولانی'], correct: 0 },
  { id: 12, skill: 'comprehension', difficulty: 3, prompt: 'کدام سوره «قلب قرآن» خوانده می‌شود؟', options: ['یس', 'الرحمن', 'کوثر', 'ملک'], correct: 0 },
];

const MOCK_SKILL_LABELS: Record<string, string> = {
  recitation: 'روخوانی',
  tajweed: 'تجوید',
  memorization: 'حفظ',
  comprehension: 'مفاهیم',
};

type MockSkillScore = { skill: string; correct: number; total: number; percent: number };
type MockPlacementAttempt = {
  level: string;
  score: number;
  total: number;
  percent: number;
  skill_scores: MockSkillScore[];
  created_at: string;
};

/* تلاش‌های تعیین سطحِ بینندهٔ پیش‌نمایش — سطح یا هدف ذخیره‌شده */
const mockPlacementAttempts: MockPlacementAttempt[] = [];
const mockLearningPrefs = {
  goals: ['روخوانی', 'حفظ'] as string[],
  interests: ['روخوانی قرآن کریم'] as string[],
  weekly_target_minutes: 120,
};

/* همان نگاشت سطحِ بک‌اند: ۸۵+ خبره، ۷۰+ پیشرفته، ۵۵+ متوسط، ۴۰+ بنیادی، پایین‌تر مبتدی */
function mockPlacementLevel(percent: number): string {
  if (percent >= 85) return 'expert';
  if (percent >= 70) return 'advanced';
  if (percent >= 55) return 'intermediate';
  if (percent >= 40) return 'elementary';
  return 'beginner';
}

/* تصحیح سمت سرور mock — مانند بک‌اند: پاسخ‌های ناشناس نادیده، تکراری آخرین است */
function mockGradePlacement(answers: Array<{ question_id?: unknown; choice?: unknown }>): MockPlacementAttempt {
  const graded = new Map<number, number>();
  for (const row of answers ?? []) {
    const id = Number(row?.question_id) || 0;
    if (id > 0) graded.set(id, Number(row?.choice) || 0);
  }
  const perSkill = new Map<string, { correct: number; total: number }>();
  let score = 0;
  for (const question of MOCK_PLACEMENT_QUESTIONS) {
    const bucket = perSkill.get(question.skill) ?? { correct: 0, total: 0 };
    bucket.total += 1;
    if (graded.get(question.id) === question.correct) {
      bucket.correct += 1;
      score += 1;
    }
    perSkill.set(question.skill, bucket);
  }
  const total = MOCK_PLACEMENT_QUESTIONS.length;
  const percent = Math.round((score / total) * 100);
  const skill_scores: MockSkillScore[] = [...perSkill.entries()].map(([skill, bucket]) => ({
    skill,
    correct: bucket.correct,
    total: bucket.total,
    percent: Math.round((bucket.correct / bucket.total) * 100),
  }));
  return {
    level: mockPlacementLevel(percent),
    score,
    total,
    percent,
    skill_scores,
    created_at: new Date().toISOString(),
  };
}

/* ═══ فاز دو — بند ۳: دوره‌های نمونهٔ پیش‌نمایش ═══ */
type MockLesson = { id: number; title: string; description: string; duration_minutes: number; sort_order: number };
type MockCourse = {
  id: number;
  teacher_id: number;
  title: string;
  description: string;
  category: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  published: boolean;
  price: number;
  lessons: MockLesson[];
  created_at: string;
};

function mockLessons(courseId: number, titles: string[], duration: number): MockLesson[] {
  return titles.map((title, index) => ({
    id: courseId * 100 + index + 1,
    title,
    description: index === 0
      ? 'آشنایی با مسیر دوره، هدف‌گذاری و شروع تمرین'
      : index === titles.length - 1
        ? 'جمع‌بندی آموخته‌ها و نقشهٔ راه ادامهٔ یادگیری'
        : 'تمرین عملی همراه با اصلاح و بازخورد استاد',
    duration_minutes: duration,
    sort_order: index + 1,
  }));
}

const MOCK_COURSES: MockCourse[] = [
  {
    id: 1,
    teacher_id: 6,
    title: 'دورهٔ حفظ جزء سی قرآن',
    description: 'حفظ گام‌به‌گام جزء سی با روش شنیداری-تکراری و مرور اسبوع؛ همراه با آزمون‌های کوتاه هر درس.',
    category: 'حفظ قرآن',
    level: 'beginner',
    published: true,
    price: 0,
    lessons: mockLessons(1, ['آشنایی با روش حفظ و هدف‌گذاری', 'سورهٔ نبا — آیات ۱ تا ۱۰', 'سورهٔ نبا — آیات ۱۱ تا ۲۲', 'سورهٔ نزلات — آیات ۱ تا ۱۴', 'سورهٔ نزلات — آیات ۱۵ تا ۲۷', 'سورهٔ نزلات — آیات ۲۸ تا ۴۰', 'سورهٔ عبس — آیات ۱ تا ۲۴', 'سورهٔ عبس — آیات ۲۵ تا ۴۲', 'مرور اسبوع نیمهٔ اول', 'ادامهٔ جزء و مرور اسبوع دوم', 'تثبیت کل جزء با روخوانی', 'جمع‌بندی و مسیر ادامهٔ حفظ'], 45),
    created_at: '2026-10-02T09:00:00Z',
  },
  {
    id: 2,
    teacher_id: 4,
    title: 'دورهٔ تجوید عملی و قرائت',
    description: 'از قواعد پایهٔ نون ساکن و تنوین تا کاربردهای پیشرفته در تلاوت؛ هر درس با تمرین روی آیات واقعی.',
    category: 'تجوید و علوم قرائت',
    level: 'intermediate',
    published: true,
    price: 0,
    lessons: mockLessons(2, ['جایگاه تجوید و خطاهای رایج', 'نون ساکن و تنوین — اظهار و إخفا', 'نون ساکن و تنوین — إقلاب و إدغام', 'میم ساکن و لب‌های مشبه', 'قلقله و حروف مستثنیات', 'مدهای طبیعی و فرعی', 'وقف و ابتدا — نشانه‌ها و قواعد', 'جمع‌بندی و تلاوت ارزیابی'], 60),
    created_at: '2026-10-11T11:30:00Z',
  },
  {
    id: 3,
    teacher_id: 1,
    title: 'روخوانی از الفبا تا روان‌خوانی',
    description: 'مسیر کامل قرآن‌آموزی پایه: از حروف و حركات تا روان‌خوانی سوره‌های کوتاه با تصحیح لحظه‌ای.',
    category: 'قرآن‌آموزی پایه',
    level: 'beginner',
    published: true,
    price: 0,
    lessons: mockLessons(3, ['حروف، حركات و تمرین شنیداری', 'کلمه‌سازی و جمله‌خوانی پایه', 'تنوین، شدّه و سکون', 'سورهٔ فاتحه — تمرین دقیق', 'سوره‌های کوتاه ۱ (اخلاص و کافرون)', 'سوره‌های کوتاه ۲ (نصر و کوثرو مسد)', 'سوره‌های کوتاه ۳ (فیل و قریش)', 'روان‌خوانی و ریتم تلاوت', 'اصلاح خطاهای رایج روخوانی', 'جمع‌بندی و مسیر ادامه'], 40),
    created_at: '2026-09-21T08:15:00Z',
  },
  {
    id: 4,
    teacher_id: 10,
    title: 'آشنایی با تفسیر سوره‌های کوتاه',
    description: 'مفاهیم و پیام‌های سوره‌های کوتاه قرآن با نگاه کاربردی به زندگی روزمره.',
    category: 'تفسیر و مفاهیم',
    level: 'advanced',
    published: true,
    price: 0,
    lessons: mockLessons(4, ['روش تفسیر موضوعی', 'فاتحه — نقشهٔ زندگی مؤمن', 'اخلاص — توحید در عمل', 'عصر — جادهٔ سعادت و خسران', 'همزه و فجر — آزادشده‌ها', 'جمع‌بندی پیام‌ها'], 50),
    created_at: '2026-11-05T14:00:00Z',
  },
  /* پیش‌نویس — فقط در پنل استاد پیش‌نمایش دیده می‌شود */
  {
    id: 5,
    teacher_id: 7,
    title: 'بنیان‌های حفظ کل قرآن',
    description: 'در حال تکمیل درس‌نامه — هنوز منتشر نشده است.',
    category: 'حفظ قرآن',
    level: 'advanced',
    published: false,
    price: 0,
    lessons: mockLessons(5, ['طراحی نقشهٔ ۵ ساله', 'روش مرور اسبوع و سبع'], 60),
    created_at: '2026-11-26T18:20:00Z',
  },
];

/* ═══ بند ۹ — کتابخانهٔ منابع آموزشی در پیش‌نمایش ═══
 * عیناً همان ۱۲ منبع seed بک‌اند (backend/internal/seed/resources.go)؛
 * فیلترها در حافظه اعمال می‌شوند و پوشهٔ پاسخ با بک‌اند یکسان است. */
type MockResource = {
  id: number;
  title: string;
  description: string;
  category: string;
  kind: 'link' | 'video' | 'audio' | 'pdf';
  level: 'all' | 'beginner' | 'intermediate' | 'advanced';
  url: string;
  tags: string;
  featured: boolean;
  sort_order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
};

const MOCK_RESOURCES: MockResource[] = [
  // ── منابع بیرونی معتبر ──
  { id: 1, title: 'قرآن‌کام — متن و ترجمهٔ تعاملی', category: 'پایه و روخوانی', kind: 'link', level: 'all',
    url: 'https://quran.com', tags: 'متن,ترجمه,قرائت', featured: true, sort_order: 10,
    description: 'خواندن قرآن با ترجمه‌های گوناگون، تلاوت‌های انتخابی و امکان نشان‌گذاری آیه‌ها',
    published: true, created_at: '2026-11-01T08:00:00Z', updated_at: '2026-11-01T08:00:00Z' },
  { id: 2, title: 'تنزیل — متن عثمانی و ترجمه‌ها', category: 'پایه و روخوانی', kind: 'link', level: 'all',
    url: 'https://tanzil.net', tags: 'متن,ترجمه', featured: false, sort_order: 20,
    description: 'متن دقیق مصحف عثمانی همراه با ترجمه‌های معتبر برای مقایسه و جست‌وجو',
    published: true, created_at: '2026-11-01T08:05:00Z', updated_at: '2026-11-01T08:05:00Z' },
  { id: 3, title: 'قرائت‌های صوتی قرآن', category: 'صوت و لحن', kind: 'audio', level: 'all',
    url: 'https://quranicaudio.com', tags: 'تلاوت,قاری', featured: false, sort_order: 30,
    description: 'تلاوت‌های کامل با انتخاب قاری برای تمرین گوش و تقلید لحن',
    published: true, created_at: '2026-11-01T08:10:00Z', updated_at: '2026-11-01T08:10:00Z' },
  { id: 4, title: 'مصحف آنلاین — مرور با ورق‌زدن', category: 'حفظ و مرور', kind: 'link', level: 'all',
    url: 'https://quranflash.com', tags: 'مرور,مصحف', featured: false, sort_order: 40,
    description: 'ورق‌زدن مصحف در مرورگر برای مرور روزانهٔ حفظ به شیوهٔ مصحف سنتی',
    published: true, created_at: '2026-11-01T08:15:00Z', updated_at: '2026-11-01T08:15:00Z' },
  { id: 5, title: 'کتابخانهٔ تفسیر و علوم قرآن', category: 'ترجمه و تفسیر', kind: 'link', level: 'intermediate',
    url: 'https://altafsir.com', tags: 'تفسیر,علوم قرآن', featured: false, sort_order: 50,
    description: 'دسترسی به تفاسیر کلاسیک و منابع علوم قرآن برای تعمق در معانی آیه‌ها',
    published: true, created_at: '2026-11-01T08:20:00Z', updated_at: '2026-11-01T08:20:00Z' },
  { id: 6, title: 'ترجمه‌های چندزبانهٔ قرآن', category: 'ترجمه و تفسیر', kind: 'link', level: 'all',
    url: 'https://quranenc.com', tags: 'ترجمه,چندزبانه', featured: false, sort_order: 60,
    description: 'مقایسهٔ ترجمه‌های معتبر قرآن به زبان‌های گوناگون جهان',
    published: true, created_at: '2026-11-01T08:25:00Z', updated_at: '2026-11-01T08:25:00Z' },
  { id: 7, title: 'پیکرهٔ زبانی قرآن — واژه‌به‌واژه', category: 'ترجمه و تفسیر', kind: 'link', level: 'intermediate',
    url: 'https://corpus.quran.com', tags: 'واژه‌به‌واژه,گرامر', featured: false, sort_order: 70,
    description: 'تحلیل دستوری و ریشه‌شناسی واژه‌های قرآن برای فهم دقیق‌تر ساختار آیه',
    published: true, created_at: '2026-11-01T08:30:00Z', updated_at: '2026-11-01T08:30:00Z' },
  { id: 8, title: 'تارتیل — یار صوتی حفظ', category: 'حفظ و مرور', kind: 'link', level: 'beginner',
    url: 'https://tarteel.ai', tags: 'حفظ,ابزار صوتی', featured: false, sort_order: 80,
    description: 'شناسایی صوتی خطاهای حفظ هنگام مرور؛ یادآور هوشمند برای حافظان قرآن',
    published: true, created_at: '2026-11-01T08:35:00Z', updated_at: '2026-11-01T08:35:00Z' },
  // ── ابزارهای وُدّا — مسیرهای داخلی اپ ──
  { id: 9, title: 'آزمون تعیین‌سطح وُدّا', category: 'ابزارهای وُدّا', kind: 'link', level: 'all',
    url: '/app/placement', tags: 'تعیین‌سطح,سنجش', featured: true, sort_order: 5,
    description: 'سنجش سطح قرآنی خود در چهار مهارت روخوانی، تجوید، حفظ و فهم؛ مسیر پیشنهادی یادگیری می‌سازد',
    published: true, created_at: '2026-11-01T08:40:00Z', updated_at: '2026-11-01T08:40:00Z' },
  { id: 10, title: 'دوره‌های آموزشی وُدّا', category: 'ابزارهای وُدّا', kind: 'link', level: 'all',
    url: '/app/courses', tags: 'دوره,درس‌نامه', featured: true, sort_order: 6,
    description: 'درس‌نامه‌های ساختاریافتهٔ اساتید تأییدشده با پیشرفت مرحله‌به‌مرحله',
    published: true, created_at: '2026-11-01T08:45:00Z', updated_at: '2026-11-01T08:45:00Z' },
  { id: 11, title: 'چالش‌های حفظ و روخوانی', category: 'ابزارهای وُدّا', kind: 'link', level: 'all',
    url: '/app/challenges', tags: 'چالش,انگیزه', featured: false, sort_order: 7,
    description: 'شرکت در چالش‌های قرآنی با داوری اساتید برای تمرین منظم و انگیزهٔ پایدار',
    published: true, created_at: '2026-11-01T08:50:00Z', updated_at: '2026-11-01T08:50:00Z' },
  { id: 12, title: 'جست‌وجوی استاد تخصصی', category: 'ابزارهای وُدّا', kind: 'link', level: 'all',
    url: '/app/search', tags: 'استاد,جست‌وجو', featured: false, sort_order: 8,
    description: 'یافتن استاد مناسب بر اساس تخصص، سطح و سبک تدریس برای ادامهٔ مسیر',
    published: true, created_at: '2026-11-01T08:55:00Z', updated_at: '2026-11-01T08:55:00Z' },
];

/* ثبت‌نام‌های بینندهٔ پیش‌نمایش — شناسهٔ درس تیک‌خورده به‌ازای هر دوره */
const mockLearnerId = 1;
const mockEnrollments = new Map<number, { ticks: Set<number>; enrolled_at: string }>();
let mockEnrollmentSeq = 300;

function mockCourseTeacher(course: MockCourse) {
  const teacher = MOCK_TEACHERS.find((row) => row.id === course.teacher_id) ?? MOCK_TEACHERS[0];
  return {
    id: teacher.id,
    name: teacher.user.name,
    avatar_url: teacher.user.avatar_url,
    tier: teacher.tier,
    rating: teacher.rating,
    level: teacher.level,
    city: teacher.city,
  };
}

function mockCourseSummary(course: MockCourse, enrolledCount: number) {
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    category: course.category,
    level: course.level,
    published: course.published,
    price: course.price,
    lessons_count: course.lessons.length,
    enrolled_count: enrolledCount,
    teacher: mockCourseTeacher(course),
  };
}

function mockEnrollmentView(courseId: number) {
  const enrollment = mockEnrollments.get(courseId);
  if (!enrollment) return null;
  const course = MOCK_COURSES.find((row) => row.id === courseId);
  if (!course) return null;
  const completed = enrollment.ticks.size;
  return {
    course_id: course.id,
    completed_lesson_ids: [...enrollment.ticks],
    completed_lessons: completed,
    percent: course.lessons.length ? Math.round((completed / course.lessons.length) * 100) : 0,
  };
}

/* نقش توکن پیش‌نمایش — از کوکی یا هدر Authorization خوانده می‌شود (شبیه شاخهٔ GET /me) */
function mockTokenRole(request: NextRequest): string {
  try {
    const token = request.cookies.get('vodda_token')?.value
      ?? request.headers.get('authorization')?.replace(/^Bearer /i, '')
      ?? '';
    const payload = token
      ? (JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) as { role?: unknown })
      : {};
    return typeof payload.role === 'string' ? payload.role : '';
  } catch {
    return '';
  }
}

/* ═══ فراخوان اساتید — ماشین حالت نمونهٔ پیش‌نمایش ═══
 * ثبت فراخوان → وضعیت «searching» → پذیرش استادان به‌مرور زمان (تا صفحهٔ انتظار
 * با polling زنده‌اش واقعاً رسیدن پذیرش‌ها را نشان دهد) → انتخاب استاد → جلسهٔ
 * نمونه. فقط پیش‌نمایش؛ در تولید هیچ‌کدام از این مسیرها فعال نمی‌شود. */
type MockDispatchCall = {
  id: number;
  official_service_id: number;
  topic_title: string;
  topic_icon: string;
  note: string;
  flexible: boolean;
  scheduled_at: string | null;
  status: 'searching' | 'matched' | 'canceled';
  matched_teacher_id: number | null;
  session_id: number | null;
  created_at: number;
};

let mockDispatchCall: MockDispatchCall | null = null;
let mockDispatchSeq = 8800;
const mockDeclinedOffers = new Set<number>();
/* صرف‌نظر از رزرو در انتظار پرداخت (فراخوان) — جلسه‌های صرف‌نظرشده با توضیح لغو؛
 * mockSession بدون فروشگاه جلسات، همین نقشهٔ درون‌حافظه را وضعیت canceled می‌کند. */
const abandonedMockSessions = new Map<number, string>();
/* روش پرداخت choose — درگاه یعنی پنجرهٔ پرداخت رها شده و جلسه awaiting_payment می‌ماند */
let mockDispatchAwaitingPayment = false;

function mockDispatchTopic(serviceId: number): { title: string; icon: string } {
  for (const group of MOCK_CATALOG_CATEGORIES) {
    const found = group.services.find((service) => service.id === serviceId);
    if (found) return { title: found.title, icon: 'book' };
  }
  return { title: 'روخوانی قرآن کریم', icon: 'book' };
}

function mockDispatchCandidate(teacherId: number, offerId: number): Record<string, unknown> {
  const teacher = MOCK_TEACHERS.find((row) => row.id === teacherId) ?? MOCK_TEACHERS[0];
  const service = teacher.services[0];
  return {
    offer_id: offerId,
    responded_at: new Date().toISOString(),
    service_id: service.id,
    duration: service.duration,
    price: service.price,
    teacher_id: teacher.id,
    name: teacher.user.name,
    avatar_url: teacher.user.avatar_url,
    tag: teacher.tag,
    field: teacher.field,
    city: teacher.city,
    level: teacher.level,
    tier: teacher.tier,
    female: teacher.female,
    rating: teacher.rating,
    reviews: teacher.reviews,
    sessions: teacher.sessions,
    bio: teacher.bio,
  };
}

function mockDispatchView(): Record<string, unknown> {
  if (!mockDispatchCall) return { data: { call: null, candidates: [], topic_teachable: true } };
  const call = mockDispatchCall;
  /* پذیرش‌های تدریجی — نخستین استاد ~۳ ثانیه و دومی ~۹ ثانیه پس از ثبت پاسخ می‌دهد */
  const elapsed = Date.now() - call.created_at;
  const responders = elapsed > 9_000 ? [4, 1] : elapsed > 3_000 ? [4] : [];
  const candidates = responders
    .filter((teacherId) => !mockDeclinedOffers.has(teacherId))
    .map((teacherId) => mockDispatchCandidate(teacherId, 7000 + teacherId));
  return {
    data: {
      call: {
        id: call.id,
        learner_id: 95,
        official_service_id: call.official_service_id,
        topic_title: call.topic_title,
        topic_icon: call.topic_icon,
        note: call.note,
        flexible: call.flexible,
        scheduled_at: call.scheduled_at,
        status: call.status,
        matched_teacher_id: call.matched_teacher_id,
        session_id: call.session_id,
        expires_at: new Date(call.created_at + 10 * 60_000).toISOString(),
        offer_count: candidates.length,
        created_at: new Date(call.created_at).toISOString(),
      },
      candidates,
      topic_teachable: true,
      // وضعیت پرداخت جلسهٔ رزروشده — درگاهِ رهاشده کارت «پرداخت ناتمام» را با session_id روشن می‌کند
      ...(call.status === 'matched' ? { payment_state: mockDispatchAwaitingPayment ? 'awaiting_payment' : 'paid' } : {}),
    },
  };
}

/** جلسهٔ نمونهٔ پیش‌نمایش — جزئیات جلسهٔ فوری تازه‌ثبت‌شده برای پرش از ویزارد؛
 *  نقش نمایشگر از توکن کوکی خوانده می‌شود تا نمای استاد/شاگرد هر دو تست شود. */
function mockSession(id: number, request: NextRequest): Record<string, unknown> {
  let viewerRole = 'learner';
  try {
    const token = request.cookies.get('vodda_token')?.value ?? '';
    const payload = token
      ? (JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) as { role?: unknown })
      : {};
    if (payload.role === 'teacher' || payload.role === 'admin') viewerRole = 'teacher';
  } catch {
    viewerRole = 'learner';
  }
  /* بند ۷ — اگر پیشنهاد جابه‌جایی پذیرفته شده باشد، زمان جلسه به زمان جدید می‌رود */
  const movedAt = mockMovedSessions.get(id);
  const start = movedAt ? new Date(movedAt) : new Date(Date.now() + 2 * 60_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  const pad = (value: number) => String(value).padStart(2, '0');
  const localDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
  const localStart = `${pad(start.getHours())}:${pad(start.getMinutes())}`;
  const localEnd = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
  const completed = completedMockSessions.has(id);
  const canceled = canceledMockSessions.has(id);
  /* فراخوان — صرف‌نظر از رزرو awaiting جلسه را canceled با توضیح می‌کند */
  const abandoned = abandonedMockSessions.get(id);
  const proposal = mockReschedules.get(id) ?? null;
  return {
    id,
    learner_id: MOCK_LEARNER.id,
    learner: { id: MOCK_LEARNER.id, name: MOCK_LEARNER.name, avatar_url: '' },
    teacher: { id: 1, user_id: 101, user: { name: 'استاد احمد محمدی', avatar_url: '/avatars/teachers/t-01.png' } },
    service: 'تماس تلفنی قرآنی',
    title: 'تماس تلفنی قرآنی',
    scheduled_at: start.toISOString(),
    local_date: localDate,
    local_start: localStart,
    local_end: localEnd,
    duration: 30,
    price: 180_000,
    status: canceled || abandoned ? 'canceled' : completed ? 'done' : 'confirmed',
    note: '',
    reject_note: abandoned ?? '',
    instant: true,
    rated: false,
    mode: id % 2 === 0 ? 'video' : 'voice',
    /* بند ۷ — فیلدهای جابه‌جایی — پیش از پیشنهاد خنثی می‌مانند (null و رشتهٔ خالی) */
    reschedule_new_at: proposal?.new_at ?? null,
    reschedule_proposed_by: proposal?.proposed_by ?? '',
    reschedule_proposed_at: proposal?.proposed_at ?? null,
    viewer_role: viewerRole,
  };
}

/* تقویم آزاد نمونهٔ پیش‌نمایش — دو بازهٔ صبح و عصر در ۱۴ روز آینده */
function mockAvailability(): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = [];
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  for (let day = 1; day <= 14; day++) {
    for (const hour of [9, 10, 11, 16, 17, 18]) {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hour, 0, 0);
      const end = new Date(start.getTime() + 60 * 60_000);
      rows.push({
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        local_date: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`,
        local_start: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
        local_end: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
        weekday: (start.getDay() + 1) % 7,
      });
    }
  }
  return rows;
}

/* ═══ چالش‌های قرآنی — وضعیت درون‌حافظهٔ پیش‌نمایش (فقط dev) ═══
 * قرارداد پاسخ دقیقاً همان بک‌اند است (challenge_handler.go و usecase/challenge.go)
 * تا در پیش‌نمایش ثبت‌نام، ارسال اثر، رأی‌گیری، نتایج و پنل ادمین زنده دیده شوند.
 * فایل صوتی واقعاً ذخیره نمی‌شود؛ نشانی اثر صوتی به نمونهٔ عمومی اشاره می‌کند. */

type MockChallenge = {
  id: number;
  title: string;
  description: string;
  mode: 'audio' | 'description';
  audio_url: string;
  audio_teacher_name: string;
  capacity: number;
  duration_hours: number;
  voting_hours: number;
  weight_audience: number;
  weight_judges: number;
  weight_admin: number;
  banner_visible: boolean;
  status: 'registration' | 'active' | 'judging' | 'finished' | 'canceled';
  started_at: string | null;
  submission_deadline: string | null;
  voting_deadline: string | null;
  published_at: string | null;
  created_by: number;
  created_at: string;
  updated_at: string;
};

type MockParticipant = {
  id: number;
  challenge_id: number;
  user_id: number;
  status: 'joined' | 'submitted';
  visibility: 'public' | 'judges_only';
  submission_text: string;
  submission_audio_url: string;
  submitted_at: string | null;
  admin_score: number;
  audience_votes: number;
  judge_votes: number;
  audience_score: number;
  judge_score: number;
  final_score: number;
  rank: number;
  points_join: number;
  points_bonus: number;
  created_at: string;
  updated_at: string;
};

type MockVote = { id: number; challenge_id: number; participant_id: number; voter_id: number; is_judge: boolean; created_at: string };

type MockContentReport = {
  id: number;
  challenge_id: number;
  participant_id: number;
  reporter_id: number;
  reason: string;
  note: string;
  status: 'pending';
  created_at: string;
};

type MockPointLedgerEntry = {
  id: number;
  user_id: number;
  amount: number;
  balance_after: number;
  reason: string;
  ref_id: number;
  created_at: string;
};

/* کاربر mock — همان قرآن‌آموز پیش‌نمایش؛ ثبت‌نام‌ها، آثار و رأی‌ها به نام اوست */
const MOCK_CHALLENGE_USER_ID = MOCK_LEARNER.id;
const mockChallengeUserName = (userId: number) => (userId === MOCK_CHALLENGE_USER_ID ? MOCK_LEARNER.name : 'شرکت‌کنندهٔ وُدّا');

const mockNowIso = () => new Date().toISOString();
const mockHoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

const mockChallenges: MockChallenge[] = [
  {
    id: 1,
    title: 'چالش تلاوت رمضان',
    description:
      'مقطع صوتی استاد را بشنوید و بخش پایانی آن را با رعایت تجوید بازخوانی کنید؛ بهترین تلاوت‌ها با رأی مخاطبان، داوران و مدیریت برگزیده می‌شوند.',
    mode: 'audio',
    audio_url: '/videos/mock-intro.mp4',
    audio_teacher_name: 'استاد مشهور قرائت',
    capacity: 20,
    duration_hours: 48,
    voting_hours: 24,
    weight_audience: 50,
    weight_judges: 30,
    weight_admin: 20,
    banner_visible: true,
    status: 'registration',
    started_at: null,
    submission_deadline: null,
    voting_deadline: null,
    published_at: null,
    created_by: 1,
    created_at: '2026-02-10T08:00:00Z',
    updated_at: '2026-02-10T08:00:00Z',
  },
  {
    id: 2,
    title: 'چالش تشریح سورهٔ یس',
    description:
      'با متن کوتاه (حداکثر ۲۰۰۰ نویسه) پیام اصلی سورهٔ یس را از نگاه خود تشریح کنید؛ مهلت ارسال گذشته است و آثار در مرحلهٔ رأی‌گیری هستند.',
    mode: 'description',
    audio_url: '',
    audio_teacher_name: '',
    capacity: 30,
    duration_hours: 72,
    voting_hours: 48,
    weight_audience: 40,
    weight_judges: 40,
    weight_admin: 20,
    banner_visible: true,
    status: 'judging',
    started_at: mockHoursFromNow(-80),
    submission_deadline: mockHoursFromNow(-8), // مهلت ارسال گذشته
    voting_deadline: mockHoursFromNow(16),
    published_at: null,
    created_by: 1,
    created_at: '2026-02-01T08:00:00Z',
    updated_at: '2026-02-12T08:00:00Z',
  },
];

const mockChallengeParticipants: MockParticipant[] = [];
const mockChallengeVotes: MockVote[] = [];
const mockChallengeReports: MockContentReport[] = [];
let mockChallengeSeq = 100;
let mockParticipantSeq = 500;
let mockVoteSeq = 900;
let mockReportSeq = 60;
let mockLedgerSeq = 700;
/* موجودی و دفتر امتیاز اینستاقرآن کاربر پیش‌نمایش — ثبت‌نام چالش و پاداش رتبه به آن می‌افزاید */
let mockChallengeBalance = 120;
const mockChallengeLedger: MockPointLedgerEntry[] = [];

/** پاسخ خطای هم‌شکل بک‌اند — {"error": "پیام فارسی"} با وضعیت مناسب. */
function mockChallengeError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/** خواندن بدنهٔ JSON اختیاری — نبودِ بدنه یعنی پذیرفتن پیش‌فرض‌ها. */
async function mockChallengeBody(request: NextRequest): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await request.text()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function mockChallengeParticipantsOf(challengeId: number): MockParticipant[] {
  return mockChallengeParticipants.filter((row) => row.challenge_id === challengeId);
}

/** سطر چالش + شمار شرکت‌کنندگان — نام فیلدها دقیقاً مطابق JSON بک‌اند. */
function mockChallengeRow(challenge: MockChallenge): Record<string, unknown> {
  return { ...challenge, participants_count: mockChallengeParticipantsOf(challenge.id).length };
}

/** نمای اثر برای فهرست رأی‌گیری — همان SubmissionView بک‌اند. */
function mockSubmissionView(row: MockParticipant, myVotes: Set<number>): Record<string, unknown> {
  return {
    participant_id: row.id,
    user_id: row.user_id,
    name: mockChallengeUserName(row.user_id),
    avatar_url: '',
    visibility: row.visibility,
    text: row.submission_text,
    audio_url: row.submission_audio_url,
    audience_votes: row.audience_votes,
    judge_votes: row.judge_votes,
    my_vote: myVotes.has(row.id),
    rank: row.rank,
  };
}

/** ثبت امتیاز اینستاقرآن در mock — موجودی پس از عملیات را برمی‌گرداند. */
function mockGrantPoints(userId: number, amount: number, reason: string, refId: number): number {
  mockChallengeBalance += amount;
  mockLedgerSeq += 1;
  mockChallengeLedger.unshift({
    id: mockLedgerSeq,
    user_id: userId,
    amount,
    balance_after: mockChallengeBalance,
    reason,
    ref_id: refId,
    created_at: mockNowIso(),
  });
  return mockChallengeBalance;
}

/** بازگشت امتیاز ثبت‌نام شرکت‌کننده — در لغو و حذف چالش مثل بک‌اند. */
function mockRefundJoinPoints(participant: MockParticipant, challengeId: number) {
  if (participant.points_join <= 0) return;
  mockGrantPoints(participant.user_id, -participant.points_join, 'challenge_join_refund', challengeId);
  participant.points_join = 0;
}

/** اعتبارسنجی ورودی ساخت/ویرایش چالش ادمین — همان سقف‌های usecase بک‌اند. */
function mockChallengeInput(body: Record<string, unknown>): { challenge: Omit<MockChallenge, 'id' | 'status' | 'started_at' | 'submission_deadline' | 'voting_deadline' | 'published_at' | 'created_by' | 'created_at' | 'updated_at' | 'banner_visible'>; bannerVisible: boolean } | { error: Response } {
  const title = String(body.title ?? '').trim();
  const description = String(body.description ?? '').trim();
  if (!title || !description) return { error: mockChallengeError('اطلاعات نامعتبر است', 400) };
  const mode: MockChallenge['mode'] = body.mode === 'audio' ? 'audio' : 'description';
  const audioUrl = String(body.audio_url ?? '').trim();
  if (mode === 'audio' && !audioUrl) return { error: mockChallengeError('اطلاعات نامعتبر است', 400) };
  const capacity = Math.trunc(Number(body.capacity) || 0);
  if (capacity < 2 || capacity > 500) return { error: mockChallengeError('اطلاعات نامعتبر است', 400) };
  const durationHours = Math.trunc(Number(body.duration_hours) || 72);
  const votingHours = Math.trunc(Number(body.voting_hours) || 48);
  if (durationHours < 1 || durationHours > 720 || votingHours < 1 || votingHours > 336) {
    return { error: mockChallengeError('اطلاعات نامعتبر است', 400) };
  }
  const weightAudience = Math.trunc(Number(body.weight_audience) || 0);
  const weightJudges = Math.trunc(Number(body.weight_judges) || 0);
  const weightAdmin = Math.trunc(Number(body.weight_admin) || 0);
  let weights = [weightAudience, weightJudges, weightAdmin];
  if (weights[0] + weights[1] + weights[2] === 0) weights = [40, 40, 20];
  else if (weights[0] + weights[1] + weights[2] !== 100 || weights.some((value) => value < 0)) {
    return { error: mockChallengeError('اطلاعات نامعتبر است', 400) };
  }
  return {
    challenge: {
      title,
      description,
      mode,
      audio_url: mode === 'audio' ? audioUrl : '',
      audio_teacher_name: mode === 'audio' ? String(body.audio_teacher_name ?? '').trim() : '',
      capacity,
      duration_hours: durationHours,
      voting_hours: votingHours,
      weight_audience: weights[0],
      weight_judges: weights[1],
      weight_admin: weights[2],
    },
    bannerVisible: body.banner_visible === undefined ? true : body.banner_visible === true,
  };
}

/** پاسخ نمونه برای مسیرهای GET پیش‌نمایش — null یعنی این مسیر mock ندارد. */
export async function previewMockResponse(request: NextRequest, path: string[]): Promise<Response | null> {
  const head = path[0] ?? '';

  /* POST رزرو در پیش‌نمایش — جلسهٔ فوری/زمان‌دار نمونه ثبت می‌شود */
  if (request.method === 'POST' && head === 'sessions' && path.length === 1) {
    return jsonResponse({ data: { session: { id: 9001 } } });
  }
  /* POST «پایان جلسه» استاد در پیش‌نمایش — وضعیت جلسه به done می‌رود */
  if (request.method === 'POST' && head === 'teacher' && path[1] === 'sessions' && path[3] === 'complete') {
    completedMockSessions.add(Number(path[2]) || 0);
    return jsonResponse({ data: { ok: true } });
  }
  /* بند ۷ — لغو جلسه از سمت استاد در پیش‌نمایش — وضعیت جلسه به canceled می‌رود */
  if (request.method === 'POST' && head === 'teacher' && path[1] === 'sessions' && path.length === 4 && path[3] === 'cancel') {
    canceledMockSessions.add(Number(path[2]) || 0);
    return jsonResponse({ data: mockSession(Number(path[2]) || 9001, request) });
  }
  /* بند ۷ — پیشنهاد جابه‌جایی جلسه در پیش‌نمایش — پیش‌فرض زمان هفتهٔ بعد */
  if (request.method === 'POST' && head === 'sessions' && path.length === 3 && path[2] === 'reschedule') {
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدنهٔ خالی مجاز است */ }
    const sessionId = Number(path[1]) || 9001;
    mockReschedules.set(sessionId, {
      new_at: typeof body.new_at === 'string' && body.new_at ? body.new_at : new Date(Date.now() + 7 * 86_400_000).toISOString(),
      proposed_by: mockTokenRole(request) || 'learner',
      proposed_at: new Date().toISOString(),
    });
    return jsonResponse({ data: mockSession(sessionId, request) });
  }
  /* بند ۷ — پاسخ به پیشنهاد جابه‌جایی — پذیرش زمان جلسه را جابه‌جا و فیلدها را پاک می‌کند */
  if (request.method === 'POST' && head === 'sessions' && path.length === 4 && path[2] === 'reschedule' && path[3] === 'respond') {
    const sessionId = Number(path[1]) || 9001;
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    const accepted = mockReschedules.get(sessionId);
    mockReschedules.delete(sessionId);
    if (body.accept === true && accepted) mockMovedSessions.set(sessionId, accepted.new_at);
    return jsonResponse({ data: mockSession(sessionId, request) });
  }
  /* بند ۷ — پس‌گرفتن پیشنهاد جابه‌جایی — فیلدها پاک می‌شوند و زمان ثابت می‌ماند */
  if (request.method === 'POST' && head === 'sessions' && path.length === 4 && path[2] === 'reschedule' && path[3] === 'withdraw') {
    const sessionId = Number(path[1]) || 9001;
    mockReschedules.delete(sessionId);
    return jsonResponse({ data: mockSession(sessionId, request) });
  }
  /* بند ۷ — ثبت اختلاف جلسه در پیش‌نمایش — به سبد مشترک اختلاف‌ها اضافه می‌شود */
  if (request.method === 'POST' && head === 'sessions' && path.length === 3 && path[2] === 'dispute') {
    const sessionId = Number(path[1]) || 9001;
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    mockDisputeSeq += 1;
    const dispute: MockDispute = {
      id: mockDisputeSeq,
      session_id: sessionId,
      reason: typeof body.reason === 'string' ? body.reason : '',
      description: typeof body.description === 'string' ? body.description : '',
      status: 'open',
      opened_by_role: mockTokenRole(request) || 'learner',
      opened_by_name: 'عارف رضائی',
      session_title: 'آموزش الفبا و قرآن‌آموزی از پایه',
      created_at: new Date().toISOString(),
    };
    mockDisputes.unshift(dispute);
    return jsonResponse({ data: dispute });
  }
  /* بند ۷ — امتیاز سه‌عاملی جلسه در پیش‌نمایش (کیفیت، رعایت وقت، تعامل) */
  if (request.method === 'POST' && head === 'reviews' && path.length === 1) {
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    return jsonResponse({
      data: {
        id: 601,
        rating: Number(body.rating) || 5,
        quality_score: Number(body.quality_score) || 5,
        punctuality_score: Number(body.punctuality_score) || 5,
        interaction_score: Number(body.interaction_score) || 5,
        text: typeof body.text === 'string' ? body.text : '',
      },
    });
  }
  /* E3+ — عملیات‌های ادمین در پیش‌نمایش (پیش از گارد GET) — پاسخ موفق نمونه */
  if (request.method === 'POST' && head === 'support-staff' && path[1] === 'tickets' && path.length === 4 && path[3] === 'messages') {
    const now = new Date().toISOString();
    return jsonResponse({ data: { message: { id: Date.now() % 100_000_000, sender_id: 1, sender_name: 'مدیر سامانه وُدّا', sender_side: 'staff', kind: 'text', body: 'پاسخ نمونهٔ پیش‌نمایش', attachment_url: '', attachment_mime: '', duration_ms: 0, created_at: now } } });
  }
  if (request.method === 'POST' && head === 'support-staff' && path[1] === 'tickets' && path.length === 4 && (path[3] === 'status' || path[3] === 'assign')) {
    return jsonResponse({ data: { ok: true } });
  }
  if (request.method === 'POST' && head === 'admin' && path[1] === 'teachers' && path.length === 4 && path[3] === 'review') {
    return jsonResponse({ data: { ok: true } });
  }
  if (request.method === 'POST' && head === 'admin' && path[1] === 'withdrawals' && path.length === 4 && path[3] === 'process') {
    return jsonResponse({ data: { ok: true } });
  }
  if (request.method === 'PUT' && head === 'admin' && path[1] === 'services' && path.length === 4 && (path[3] === 'approve' || path[3] === 'reject')) {
    return jsonResponse({ data: { ok: true } });
  }
  if (request.method === 'PATCH' && head === 'admin' && path[1] === 'teachers' && path.length === 4 && path[3] === 'settings') {
    return jsonResponse({ data: { verified: true, tier: 'grade2' } });
  }
  if (request.method === 'DELETE' && head === 'admin' && path[1] === 'reviews' && path.length === 3) {
    return jsonResponse({ data: { ok: true } });
  }
  /* بند ۱۰ — رسیدگی ادمین به اختلاف جلسات (فقط mock): وضعیت صف را در حافظه عوض می‌کند */
  if (request.method === 'POST' && head === 'admin' && path[1] === 'disputes' && path.length === 4 && path[3] === 'resolve') {
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    const dispute = mockDisputes.find((d) => d.id === Number(path[2]));
    if (dispute) {
      dispute.status = body.reject ? 'rejected' : 'resolved';
      dispute.resolution = String(body.resolution ?? '');
      dispute.refund_amount = Number(body.refund_amount ?? 0);
      dispute.compensation = Number(body.compensation ?? 0);
      dispute.teacher_share = Number(body.teacher_share ?? 0);
    }
    return jsonResponse({ data: dispute ?? { ok: true } });
  }
  /* ═══ فراخوان اساتید — پیش‌نمایش چرخهٔ کامل (فقط mock) ═══ */
  if (request.method === 'POST' && head === 'dispatch' && path[1] === 'calls' && path.length === 2) {
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدنهٔ خالی مجاز است */ }
    const serviceId = Number(body.official_service_id) || 1;
    const topic = mockDispatchTopic(serviceId);
    mockDispatchSeq += 1;
    mockDeclinedOffers.clear();
    // فراخوان تازه = وضعیت پرداخت تازه؛ پرچم awaiting از فراخوان قبلی نمی‌ماند
    mockDispatchAwaitingPayment = false;
    mockDispatchCall = {
      id: mockDispatchSeq,
      official_service_id: serviceId,
      topic_title: topic.title,
      topic_icon: topic.icon,
      note: String(body.note ?? ''),
      flexible: body.flexible !== false,
      scheduled_at: typeof body.scheduled_at === 'string' ? body.scheduled_at : null,
      status: 'searching',
      matched_teacher_id: null,
      session_id: null,
      created_at: Date.now(),
    };
    return jsonResponse(mockDispatchView());
  }
  if (request.method === 'POST' && head === 'dispatch' && path[1] === 'calls' && path.length === 4 && path[3] === 'decline') {
    /* شناسهٔ پاسخ در بدنهٔ درخواست است — در mock شناسهٔ پاسخ = شناسهٔ استاد */
    let declineBody: Record<string, unknown> = {};
    try {
      declineBody = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    mockDeclinedOffers.add(Number(declineBody.offer_id) || 0);
    return jsonResponse(mockDispatchView());
  }
  if (request.method === 'POST' && head === 'dispatch' && path[1] === 'calls' && path.length === 4 && path[3] === 'cancel') {
    mockDispatchCall = null;
    return jsonResponse({ data: { ok: true } });
  }
  if (request.method === 'POST' && head === 'dispatch' && path[1] === 'calls' && path.length === 4 && path[3] === 'choose') {
    let chooseBody: Record<string, unknown> = {};
    try {
      chooseBody = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    if (mockDispatchCall) {
      mockDispatchCall.status = 'matched';
      mockDispatchCall.matched_teacher_id = 4;
      mockDispatchCall.session_id = 9002;
    }
    /* درگاه → پنجرهٔ پرداخت رها می‌شود و جلسه awaiting_payment می‌ماند (کارت «پرداخت
     * ناتمام» با session_id ۹۰۰۲)؛ کیف پول/رایگان → رزرو قطعی با payment_state paid. */
    mockDispatchAwaitingPayment = chooseBody.payment_method === 'gateway';
    return jsonResponse({
      data: {
        session: { id: 9002, status: mockDispatchAwaitingPayment ? 'awaiting_payment' : 'awaiting_confirmation', price: 360_000 },
        paid_via_wallet: !mockDispatchAwaitingPayment,
      },
    });
  }
  /* صرف‌نظر از رزرو در انتظار پرداخت (فراخوان) — جلسه canceled می‌شود و فراخوان آزاد می‌ماند */
  if (request.method === 'POST' && head === 'sessions' && path.length === 3 && path[2] === 'abandon') {
    const sessionId = Number(path[1]) || 9002;
    abandonedMockSessions.set(sessionId, 'صرف‌نظر از رزرو در انتظار پرداخت — بدون جابه‌جایی مالی');
    mockDispatchAwaitingPayment = false;
    // فراخوان سمت سرور خودکار آزاد می‌شود — mock هم همین‌جا فراخوان را می‌بندد
    if (mockDispatchCall && mockDispatchCall.session_id === sessionId) mockDispatchCall = null;
    return jsonResponse({ data: { ...mockSession(sessionId, request), status: 'canceled' } });
  }
  /* ═══ فاز دو — بند ۴: ثبت نتیجهٔ آزمون تعیین سطح در پیش‌نمایش ═══ */
  if (request.method === 'POST' && head === 'me' && path[1] === 'placement' && path.length === 2) {
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدنهٔ خالی مجاز است */ }
    const answers = Array.isArray(body.answers) ? (body.answers as Array<{ question_id?: unknown; choice?: unknown }>) : [];
    const attempt = mockGradePlacement(answers);
    mockPlacementAttempts.unshift(attempt);
    return jsonResponse({ data: { level: attempt.level, score: attempt.score, total: attempt.total, percent: attempt.percent, skill_scores: attempt.skill_scores } });
  }
  /* ═══ فاز دو — بند ۴: به‌روزرسانی اهداف پروفایل یادگیری در پیش‌نمایش ═══ */
  if (request.method === 'PUT' && head === 'me' && path[1] === 'learning-profile' && path.length === 2) {
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    if (Array.isArray(body.goals)) mockLearningPrefs.goals = (body.goals as unknown[]).map(String).slice(0, 10);
    if (Array.isArray(body.interests)) mockLearningPrefs.interests = (body.interests as unknown[]).map(String).slice(0, 10);
    const weekly = Number(body.weekly_target_minutes);
    if (Number.isFinite(weekly) && weekly >= 0) mockLearningPrefs.weekly_target_minutes = Math.min(1440, Math.round(weekly));
    return jsonResponse({ data: { ok: true } });
  }
  /* ═══ فاز دو — بند ۳: ثبت‌نام / خروج / پیشرفت دوره در پیش‌نمایش ═══ */
  if (request.method === 'POST' && head === 'courses' && path.length === 3 && path[2] === 'enroll') {
    const courseId = Number(path[1]) || 0;
    if (!MOCK_COURSES.some((course) => course.id === courseId && course.published)) {
      return new Response(JSON.stringify({ error: 'دوره یافت نشد یا منتشر نشده است.' }), { status: 404, headers: { 'content-type': 'application/json' } });
    }
    if (!mockEnrollments.has(courseId)) {
      mockEnrollmentSeq += 1;
      mockEnrollments.set(courseId, { ticks: new Set(), enrolled_at: new Date().toISOString() });
    }
    return jsonResponse({ data: { enrollment: mockEnrollmentView(courseId) } });
  }
  if (request.method === 'DELETE' && head === 'courses' && path.length === 3 && path[2] === 'enroll') {
    mockEnrollments.delete(Number(path[1]) || 0);
    return jsonResponse({ data: { ok: true } });
  }
  if (request.method === 'PUT' && head === 'courses' && path.length === 4 && path[2] === 'enrollments' && path[3] === 'progress') {
    const courseId = Number(path[1]) || 0;
    const enrollment = mockEnrollments.get(courseId);
    if (!enrollment) return new Response(JSON.stringify({ error: 'شما در این دوره ثبت‌نام نکرده‌اید.' }), { status: 404, headers: { 'content-type': 'application/json' } });
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    const lessonId = Number(body.lesson_id) || 0;
    if (body.done === true) enrollment.ticks.add(lessonId);
    else enrollment.ticks.delete(lessonId);
    return jsonResponse({ data: { enrollment: mockEnrollmentView(courseId) } });
  }
  /* ═══ فاز دو — بند ۳: CRUD دورهٔ استاد در پیش‌نمایش ═══ */
  if (request.method === 'POST' && head === 't' && path[1] === 'courses' && path.length === 2) {
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    const courseId = 900 + MOCK_COURSES.length + 1;
    const rawLessons = Array.isArray(body.lessons) ? (body.lessons as Array<Record<string, unknown>>) : [];
    const course: MockCourse = {
      id: courseId,
      teacher_id: 7,
      title: String(body.title ?? 'دورهٔ تازه'),
      description: String(body.description ?? ''),
      category: String(body.category ?? 'قرآن‌آموزی پایه'),
      level: (['beginner', 'intermediate', 'advanced'].includes(String(body.level)) ? String(body.level) : 'beginner') as MockCourse['level'],
      published: body.published === true,
      price: 0,
      lessons: rawLessons.map((lesson, index) => ({
        id: courseId * 100 + index + 1,
        title: String(lesson.title ?? `درس ${index + 1}`),
        description: String(lesson.description ?? ''),
        duration_minutes: Number(lesson.duration_minutes) || 45,
        sort_order: index + 1,
      })),
      created_at: new Date().toISOString(),
    };
    MOCK_COURSES.push(course);
    return jsonResponse({ data: { course: { ...mockCourseSummary(course, 0), lessons: course.lessons } } });
  }
  if (request.method === 'PUT' && head === 't' && path[1] === 'courses' && path.length === 3) {
    const course = MOCK_COURSES.find((row) => row.id === Number(path[2]));
    if (!course) return new Response(JSON.stringify({ error: 'دوره یافت نشد.' }), { status: 404, headers: { 'content-type': 'application/json' } });
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(await request.text()) as Record<string, unknown>;
    } catch { /* بدون بدنه هم مجاز */ }
    if (typeof body.title === 'string' && body.title) course.title = body.title;
    if (typeof body.description === 'string') course.description = body.description;
    if (typeof body.category === 'string' && body.category) course.category = body.category;
    if (['beginner', 'intermediate', 'advanced'].includes(String(body.level))) course.level = String(body.level) as MockCourse['level'];
    if (typeof body.published === 'boolean') course.published = body.published;
    if (Array.isArray(body.lessons)) {
      const rawLessons = body.lessons as Array<Record<string, unknown>>;
      course.lessons = rawLessons.map((lesson, index) => ({
        id: course.id * 100 + index + 1,
        title: String(lesson.title ?? `درس ${index + 1}`),
        description: String(lesson.description ?? ''),
        duration_minutes: Number(lesson.duration_minutes) || 45,
        sort_order: index + 1,
      }));
    }
    return jsonResponse({ data: { course: { ...mockCourseSummary(course, mockEnrollments.get(course.id)?.ticks.size ?? 0), lessons: course.lessons } } });
  }
  if (request.method === 'DELETE' && head === 't' && path[1] === 'courses' && path.length === 3) {
    const index = MOCK_COURSES.findIndex((row) => row.id === Number(path[2]));
    if (index >= 0) MOCK_COURSES.splice(index, 1);
    mockEnrollments.delete(Number(path[2]) || 0);
    return jsonResponse({ data: { ok: true } });
  }
  /* ═══ چالش‌های قرآنی — عملیات‌ها (پوشش کامل چالش در پیش‌نمایش) ═══ */

  /* POST /challenges/:id/join — ثبت‌نام؛ تکمیل ظرفیت چالش را خودکار آغاز می‌کند */
  if (request.method === 'POST' && head === 'challenges' && path.length === 3 && path[2] === 'join') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[1]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'registration') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    if (mockChallengeParticipantsOf(challenge.id).some((row) => row.user_id === MOCK_CHALLENGE_USER_ID)) {
      return mockChallengeError('شما قبلاً در این چالش ثبت‌نام کرده‌اید', 409);
    }
    const count = mockChallengeParticipantsOf(challenge.id).length;
    if (count >= challenge.capacity) return mockChallengeError('ظرفیت این چالش تکمیل شده است', 409);
    const body = await mockChallengeBody(request);
    const visibility: MockParticipant['visibility'] = body.visibility === 'judges_only' ? 'judges_only' : 'public';
    mockParticipantSeq += 1;
    const participant: MockParticipant = {
      id: mockParticipantSeq,
      challenge_id: challenge.id,
      user_id: MOCK_CHALLENGE_USER_ID,
      status: 'joined',
      visibility,
      submission_text: '',
      submission_audio_url: '',
      submitted_at: null,
      admin_score: 0,
      audience_votes: 0,
      judge_votes: 0,
      audience_score: 0,
      judge_score: 0,
      final_score: 0,
      rank: 0,
      points_join: 10,
      points_bonus: 0,
      created_at: mockNowIso(),
      updated_at: mockNowIso(),
    };
    mockChallengeParticipants.push(participant);
    mockGrantPoints(MOCK_CHALLENGE_USER_ID, 10, 'challenge_join', challenge.id);
    let started = false;
    if (count + 1 >= challenge.capacity) {
      /* تکمیل ظرفیت → آغاز خودکار با مهلت ارسال اثر */
      challenge.status = 'active';
      challenge.started_at = mockNowIso();
      challenge.submission_deadline = mockHoursFromNow(challenge.duration_hours);
      challenge.updated_at = mockNowIso();
      started = true;
    }
    return jsonResponse({ data: { participant, started } });
  }

  /* POST /challenges/:id/submission — multipart: فایل صوتی «file» و/یا متن «text».
   * باینری ذخیره نمی‌شود؛ هر اثر صوتی به نمونهٔ عمومی اشاره می‌کند. */
  if (request.method === 'POST' && head === 'challenges' && path.length === 3 && path[2] === 'submission') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[1]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'active') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    if (challenge.submission_deadline && new Date(challenge.submission_deadline).getTime() < Date.now()) {
      return mockChallengeError('مهلت این مرحله به پایان رسیده است', 409);
    }
    const participant = mockChallengeParticipantsOf(challenge.id).find((row) => row.user_id === MOCK_CHALLENGE_USER_ID);
    if (!participant) return mockChallengeError('ابتدا باید در این چالش ثبت‌نام کنید', 403);
    const form = await request.formData().catch(() => null);
    if (!form) return mockChallengeError('اطلاعات نامعتبر است', 400);
    const rawText = form.get('text');
    const text = (typeof rawText === 'string' ? rawText : '').trim().slice(0, 2000);
    const audio = form.get('file');
    const hasAudio = audio instanceof File && audio.size > 0;
    if (!text && !hasAudio) return mockChallengeError('برای ارسال اثر، متن یا فایل صوتی لازم است', 400);
    if (form.get('visibility') === 'judges_only') participant.visibility = 'judges_only';
    participant.submission_text = text;
    participant.submission_audio_url = hasAudio ? '/videos/mock-intro.mp4' : '';
    participant.submitted_at = mockNowIso();
    participant.status = 'submitted';
    participant.updated_at = mockNowIso();
    challenge.updated_at = mockNowIso();
    return jsonResponse({ data: participant });
  }

  /* PUT /challenges/:id/submission/visibility — تغییر سطح نمایش تا پایان مهلت ارسال */
  if (request.method === 'PUT' && head === 'challenges' && path.length === 4 && path[2] === 'submission' && path[3] === 'visibility') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[1]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'registration' && challenge.status !== 'active') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    const participant = mockChallengeParticipantsOf(challenge.id).find((row) => row.user_id === MOCK_CHALLENGE_USER_ID);
    if (!participant) return mockChallengeError('ابتدا باید در این چالش ثبت‌نام کنید', 403);
    const body = await mockChallengeBody(request);
    const visibility = body.visibility === 'judges_only' ? 'judges_only' : body.visibility === 'public' ? 'public' : null;
    if (!visibility) {
      return mockChallengeError('سطح نمایش اثر نامعتبر است؛ فقط public یا judges_only پذیرفته می‌شود', 400);
    }
    participant.visibility = visibility;
    participant.updated_at = mockNowIso();
    return jsonResponse({ data: participant });
  }

  /* POST /challenges/:id/vote — رأی مخاطب در مرحلهٔ رأی‌گیری؛ رأی تکراری تعارض است */
  if (request.method === 'POST' && head === 'challenges' && path.length === 3 && path[2] === 'vote') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[1]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'judging') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    if (challenge.voting_deadline && new Date(challenge.voting_deadline).getTime() < Date.now()) {
      return mockChallengeError('مهلت این مرحله به پایان رسیده است', 409);
    }
    const body = await mockChallengeBody(request);
    const target = mockChallengeParticipantsOf(challenge.id).find((row) => row.id === Number(body.participant_id));
    if (!target) return mockChallengeError('موردی یافت نشد', 404);
    if (target.user_id === MOCK_CHALLENGE_USER_ID) {
      return mockChallengeError('نمی‌توانید به اثر خودتان رأی بدهید', 400);
    }
    if (mockChallengeVotes.some((row) => row.challenge_id === challenge.id && row.participant_id === target.id && row.voter_id === MOCK_CHALLENGE_USER_ID)) {
      return mockChallengeError('شما قبلاً به این اثر رأی داده‌اید', 409);
    }
    mockVoteSeq += 1;
    mockChallengeVotes.push({
      id: mockVoteSeq,
      challenge_id: challenge.id,
      participant_id: target.id,
      voter_id: MOCK_CHALLENGE_USER_ID,
      is_judge: false,
      created_at: mockNowIso(),
    });
    target.audience_votes += 1;
    target.updated_at = mockNowIso();
    return jsonResponse({ data: { voted: true } });
  }

  /* POST /challenges/:id/submissions/:pid/report — گزارش تخلف اثر دیگران */
  if (request.method === 'POST' && head === 'challenges' && path.length === 5 && path[2] === 'submissions' && path[4] === 'report') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[1]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    const target = mockChallengeParticipantsOf(challenge.id).find((row) => row.id === Number(path[3]));
    if (!target) return mockChallengeError('موردی یافت نشد', 404);
    if (target.user_id === MOCK_CHALLENGE_USER_ID) {
      return mockChallengeError('نمی‌توانید اثر خودتان را گزارش دهید', 400);
    }
    const body = await mockChallengeBody(request);
    const validReasons = ['unrelated', 'offensive', 'copyright', 'privacy', 'other'];
    if (!validReasons.includes(String(body.reason))) {
      return mockChallengeError('دلیل گزارش تخلف نامعتبر است', 400);
    }
    if (mockChallengeReports.some((row) => row.reporter_id === MOCK_CHALLENGE_USER_ID && row.participant_id === target.id && row.status === 'pending')) {
      return mockChallengeError('شما قبلاً این اثر را گزارش کرده‌اید و گزارش شما در انتظار بررسی است', 409);
    }
    mockReportSeq += 1;
    const report: MockContentReport = {
      id: mockReportSeq,
      challenge_id: challenge.id,
      participant_id: target.id,
      reporter_id: MOCK_CHALLENGE_USER_ID,
      reason: String(body.reason),
      note: String(body.note ?? '').slice(0, 300),
      status: 'pending',
      created_at: mockNowIso(),
    };
    mockChallengeReports.push(report);
    return new Response(JSON.stringify({ data: report }), { status: 201, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }

  /* ═══ چالش‌ها — عملیات‌های ادمین در پیش‌نمایش ═══ */

  /* POST /admin/challenge-upload — بارگذاری مقطع صوتی نمونه (باینری ذخیره نمی‌شود) */
  if (request.method === 'POST' && head === 'admin' && path[1] === 'challenge-upload' && path.length === 2) {
    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File) || file.size <= 0) return mockChallengeError('اطلاعات نامعتبر است', 400);
    return jsonResponse({ data: { url: '/videos/mock-intro.mp4' } });
  }

  /* POST /admin/challenges — ساخت چالش در وضعیت ثبت‌نام (بنر خانه پیش‌فرض روشن) */
  if (request.method === 'POST' && head === 'admin' && path[1] === 'challenges' && path.length === 2) {
    const body = await mockChallengeBody(request);
    const input = mockChallengeInput(body);
    if ('error' in input) return input.error;
    mockChallengeSeq += 1;
    const challenge: MockChallenge = {
      ...input.challenge,
      id: mockChallengeSeq,
      banner_visible: input.bannerVisible,
      status: 'registration',
      started_at: null,
      submission_deadline: null,
      voting_deadline: null,
      published_at: null,
      created_by: 1,
      created_at: mockNowIso(),
      updated_at: mockNowIso(),
    };
    mockChallenges.unshift(challenge);
    return new Response(JSON.stringify({ data: challenge }), { status: 201, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }

  /* PUT /admin/challenges/:id — ویرایش کامل؛ فقط در مرحلهٔ ثبت‌نام */
  if (request.method === 'PUT' && head === 'admin' && path[1] === 'challenges' && path.length === 3) {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'registration') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    const body = await mockChallengeBody(request);
    const input = mockChallengeInput(body);
    if ('error' in input) return input.error;
    Object.assign(challenge, input.challenge, { banner_visible: input.bannerVisible, updated_at: mockNowIso() });
    return jsonResponse({ data: challenge });
  }

  /* PUT /admin/challenges/:id/banner — پنهان‌سازی/فعال‌سازی بنر خانه؛ بدون محدودیت فاز */
  if (request.method === 'PUT' && head === 'admin' && path[1] === 'challenges' && path.length === 4 && path[3] === 'banner') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    const body = await mockChallengeBody(request);
    challenge.banner_visible = body.banner_visible === true;
    challenge.updated_at = mockNowIso();
    return jsonResponse({ data: challenge });
  }

  /* DELETE /admin/challenges/:id — حذف کامل با بازگشت امتیاز ثبت‌نام اعضا */
  if (request.method === 'DELETE' && head === 'admin' && path[1] === 'challenges' && path.length === 3) {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    for (const participant of mockChallengeParticipantsOf(challenge.id)) {
      mockRefundJoinPoints(participant, challenge.id);
    }
    for (let index = mockChallengeParticipants.length - 1; index >= 0; index--) {
      if (mockChallengeParticipants[index].challenge_id === challenge.id) mockChallengeParticipants.splice(index, 1);
    }
    for (let index = mockChallengeVotes.length - 1; index >= 0; index--) {
      if (mockChallengeVotes[index].challenge_id === challenge.id) mockChallengeVotes.splice(index, 1);
    }
    mockChallenges.splice(mockChallenges.indexOf(challenge), 1);
    return jsonResponse({ data: { deleted: true } });
  }

  /* POST /admin/challenges/:id/cancel — لغو با بازگشت امتیاز ثبت‌نام */
  if (request.method === 'POST' && head === 'admin' && path[1] === 'challenges' && path.length === 4 && path[3] === 'cancel') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'registration' && challenge.status !== 'active' && challenge.status !== 'judging') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    for (const participant of mockChallengeParticipantsOf(challenge.id)) {
      mockRefundJoinPoints(participant, challenge.id);
    }
    challenge.status = 'canceled';
    challenge.submission_deadline = null;
    challenge.voting_deadline = null;
    challenge.updated_at = mockNowIso();
    return jsonResponse({ data: challenge });
  }

  /* POST /admin/challenges/:id/restore — بازگشایی چالش لغوشده به ثبت‌نام */
  if (request.method === 'POST' && head === 'admin' && path[1] === 'challenges' && path.length === 4 && path[3] === 'restore') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'canceled') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    challenge.status = 'registration';
    challenge.started_at = null;
    challenge.updated_at = mockNowIso();
    return jsonResponse({ data: challenge });
  }

  /* POST /admin/challenges/:id/start — آغاز دستوری با مهلت ارسال اثر */
  if (request.method === 'POST' && head === 'admin' && path[1] === 'challenges' && path.length === 4 && path[3] === 'start') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'registration') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    challenge.status = 'active';
    challenge.started_at = mockNowIso();
    challenge.submission_deadline = mockHoursFromNow(challenge.duration_hours);
    challenge.updated_at = mockNowIso();
    return jsonResponse({ data: challenge });
  }

  /* POST /admin/challenges/:id/judging — ورود به مرحلهٔ رأی‌گیری */
  if (request.method === 'POST' && head === 'admin' && path[1] === 'challenges' && path.length === 4 && path[3] === 'judging') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'active') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    challenge.status = 'judging';
    challenge.voting_deadline = mockHoursFromNow(challenge.voting_hours);
    challenge.updated_at = mockNowIso();
    return jsonResponse({ data: challenge });
  }

  /* POST /admin/challenges/:id/publish — اعلان نتایج؛ رتبه‌بندی و پاداش امتیاز mock */
  if (request.method === 'POST' && head === 'admin' && path[1] === 'challenges' && path.length === 4 && path[3] === 'publish') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'judging') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    const ranked = mockChallengeParticipantsOf(challenge.id).filter((row) => row.status === 'submitted');
    for (const row of ranked) {
      row.audience_score = row.audience_votes * 10;
      row.judge_score = row.judge_votes * 10;
      row.final_score = Math.round(
        (row.audience_score * challenge.weight_audience + row.judge_score * challenge.weight_judges + row.admin_score * challenge.weight_admin) / 100,
      );
    }
    ranked.sort((left, right) => right.final_score - left.final_score || left.id - right.id);
    const rankBonus = [100, 70, 50, 30, 20];
    ranked.forEach((row, index) => {
      row.rank = index + 1;
      row.points_bonus = index < rankBonus.length ? rankBonus[index] : 0;
      if (row.points_bonus > 0) mockGrantPoints(row.user_id, row.points_bonus, 'challenge_rank', challenge.id);
      row.updated_at = mockNowIso();
    });
    challenge.status = 'finished';
    challenge.published_at = mockNowIso();
    challenge.updated_at = mockNowIso();
    return jsonResponse({ data: challenge });
  }

  /* PUT /admin/challenges/:id/participants/:pid/score — امتیاز مستقیم مدیریت (۰ تا ۱۰۰) */
  if (request.method === 'PUT' && head === 'admin' && path[1] === 'challenges' && path.length === 6 && path[3] === 'participants' && path[5] === 'score') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    const participant = mockChallengeParticipantsOf(challenge.id).find((row) => row.id === Number(path[4]));
    if (!participant) return mockChallengeError('موردی یافت نشد', 404);
    const body = await mockChallengeBody(request);
    const score = Math.trunc(Number(body.score));
    if (!Number.isFinite(score) || score < 0 || score > 100) return mockChallengeError('اطلاعات نامعتبر است', 400);
    participant.admin_score = score;
    participant.updated_at = mockNowIso();
    return jsonResponse({ data: participant });
  }
  if (request.method !== 'GET') return null;

  /* ═══ چالش‌های قرآنی — خواندن‌های پیش‌نمایش ═══ */

  /* GET /challenges?banner_visible=true — فهرست عمومی با وضعیت عضویت کاربر mock */
  if (head === 'challenges' && path.length === 1) {
    const bannerParam = request.nextUrl.searchParams.get('banner_visible') ?? '';
    const bannerVisibleOnly = bannerParam === 'true' || bannerParam === '1';
    const rows = mockChallenges
      .filter((row) => row.status !== 'canceled')
      .filter((row) => (bannerVisibleOnly ? row.banner_visible : true))
      .map((row) => ({
        ...mockChallengeRow(row),
        joined: mockChallengeParticipantsOf(row.id).some((participant) => participant.user_id === MOCK_CHALLENGE_USER_ID),
      }));
    return jsonResponse({ data: rows });
  }

  /* GET /challenges/:id — جزئیات چالش؛ از مرحلهٔ رأی‌گیری فهرست آثار می‌آید */
  if (head === 'challenges' && path.length === 2) {
    const challenge = mockChallenges.find((row) => row.id === Number(path[1]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    const participants = mockChallengeParticipantsOf(challenge.id);
    const mine = participants.find((row) => row.user_id === MOCK_CHALLENGE_USER_ID) ?? null;
    const myVotes = new Set(
      mockChallengeVotes.filter((row) => row.challenge_id === challenge.id && row.voter_id === MOCK_CHALLENGE_USER_ID).map((row) => row.participant_id),
    );
    return jsonResponse({
      data: {
        challenge,
        participants_count: participants.length,
        joined: mine !== null,
        my_participant: mine,
        ...(challenge.status === 'judging' || challenge.status === 'finished'
          ? { submissions: participants.map((row) => mockSubmissionView(row, myVotes)) }
          : {}),
      },
    });
  }

  /* GET /challenges/:id/results — کارنامهٔ اعلام‌شده؛ فقط در مرحلهٔ پایان */
  if (head === 'challenges' && path.length === 3 && path[2] === 'results') {
    const challenge = mockChallenges.find((row) => row.id === Number(path[1]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    if (challenge.status !== 'finished') {
      return mockChallengeError('چالش در مرحله‌ای است که این عملیات را نمی‌پذیرد', 409);
    }
    const rankRow = (row: MockParticipant) => ({
      rank: row.rank,
      participant_id: row.id,
      user_id: row.user_id,
      name: mockChallengeUserName(row.user_id),
      avatar_url: '',
      audience_votes: row.audience_votes,
      judge_votes: row.judge_votes,
      admin_score: row.admin_score,
      audience_score: row.audience_score,
      judge_score: row.judge_score,
      final_score: row.final_score,
      points_bonus: row.points_bonus,
      is_me: row.user_id === MOCK_CHALLENGE_USER_ID,
    });
    const ranked = mockChallengeParticipantsOf(challenge.id)
      .filter((row) => row.rank > 0)
      .sort((left, right) => left.rank - right.rank || left.id - right.id);
    const mine = ranked.find((row) => row.user_id === MOCK_CHALLENGE_USER_ID);
    return jsonResponse({
      data: {
        challenge,
        ranking: ranked.map(rankRow),
        ...(mine ? { me: rankRow(mine) } : {}),
        points: { balance: mockChallengeBalance, ledger: mockChallengeLedger.slice(0, 20) },
      },
    });
  }

  /* GET /me/points — موجودی و دفتر امتیاز اینستاقرآن کاربر پیش‌نمایش */
  if (head === 'me' && path[1] === 'points' && path.length === 2) {
    return jsonResponse({ data: { balance: mockChallengeBalance, ledger: mockChallengeLedger.slice(0, 20) } });
  }

  /* GET /admin/challenges — فهرست مدیریت (همهٔ وضعیت‌ها حتی لغوشده) */
  if (head === 'admin' && path[1] === 'challenges' && path.length === 2) {
    return jsonResponse({ data: mockChallenges.map((row) => mockChallengeRow(row)) });
  }

  /* GET /admin/challenges/:id — چالش + همهٔ شرکت‌کنندگان با نام و موبایل */
  if (head === 'admin' && path[1] === 'challenges' && path.length === 3) {
    const challenge = mockChallenges.find((row) => row.id === Number(path[2]));
    if (!challenge) return mockChallengeError('موردی یافت نشد', 404);
    const participants = mockChallengeParticipantsOf(challenge.id).map((row) => ({
      ...row,
      name: mockChallengeUserName(row.user_id),
      mobile: MOCK_LEARNER.mobile,
      avatar_url: '',
    }));
    return jsonResponse({ data: { ...mockChallengeRow(challenge), participants } });
  }

  /* GET وضعیت فعلی فراخوان — صفحهٔ انتظار با polling هر ۲.۵ ثانیه این را می‌خواند */
  if (head === 'dispatch' && path[1] === 'calls' && path[2] === 'current' && path.length === 3) {
    return jsonResponse(mockDispatchView());
  }

  /* بند ۷ — پارامترهای عمومی مدل اقتصادی — صفحهٔ شفافیت بدون ورود هم می‌خواند */
  if (head === 'platform' && path[1] === 'economics' && path.length === 2) {
    return jsonResponse({ data: MOCK_ECONOMICS });
  }
  /* بند ۷ — گزارش تسویهٔ استاد در پیش‌نمایش — ماه جاری، کل دوره و وضعیت برداشت‌ها */
  if (head === 'teacher' && path[1] === 'settlement' && path.length === 2) {
    return jsonResponse({
      data: {
        commission_percent: MOCK_ECONOMICS.commission_percent,
        this_month: { gross: 9_200_000, commission: -1_380_000, net: 7_820_000, adjust: 0 },
        all_time: { gross: 64_400_000, commission: -9_660_000, net: 54_740_000, adjust: 150_000 },
        withdrawals: { pending_amount: 3_000_000, pending_count: 1, paid_last_30_days: 8_000_000, paid_count_30_days: 2 },
        withdrawal_review_hours: MOCK_ECONOMICS.withdrawal_review_hours,
        settlement_max_days: MOCK_ECONOMICS.settlement_max_days,
        wallet_balance: 2_400_000,
        generated_at: new Date().toISOString(),
      },
    });
  }
  /* بند ۷ — پیش‌نمایش بازگشت وجه جلسه — طبق پله‌های سیاست لغو (دو حالت ساده) */
  if (head === 'sessions' && path.length === 3 && path[2] === 'refund-preview') {
    const session = mockSession(Number(path[1]) || 9001, request);
    const price = Number(session.price) || 0;
    const hoursLeft = (new Date(String(session.scheduled_at)).getTime() - Date.now()) / 3_600_000;
    if (hoursLeft >= MOCK_ECONOMICS.refund_full_hours) {
      return jsonResponse({ data: { percent: 100, refund_amount: price, teacher_share: 0, commission: 0, tier: 'full', title: 'بازگشت کامل وجه' } });
    }
    const commission = Math.round((price * MOCK_ECONOMICS.commission_percent) / 100);
    const refundAmount = Math.round(price / 2);
    return jsonResponse({
      data: {
        percent: 50,
        refund_amount: refundAmount,
        teacher_share: price - refundAmount - commission,
        commission,
        tier: 'half',
        title: 'بازگشت ۵۰٪ + سهم رزرو وقت استاد',
      },
    });
  }
  /* بند ۷ — اختلاف‌های ثبت‌شدهٔ یک جلسه */
  if (head === 'sessions' && path.length === 3 && path[2] === 'disputes') {
    const sessionId = Number(path[1]) || 9001;
    return jsonResponse({ data: mockDisputes.filter((row) => row.session_id === sessionId) });
  }
  /* بند ۷ — سبد اختلاف‌های کاربر جاری */
  if (head === 'disputes' && path.length === 1) {
    const limit = Math.min(100, Math.max(1, Number(request.nextUrl.searchParams.get('limit') ?? '30')));
    return jsonResponse({ data: mockDisputes.slice(0, limit) });
  }
  /* ═══ فاز دو — بند ۴: وضعیت و سؤال‌های آزمون تعیین سطح در پیش‌نمایش ═══ */
  if (head === 'me' && path[1] === 'placement' && path.length === 2) {
    const latest = mockPlacementAttempts[0] ?? null;
    let eligible = true;
    let nextAllowedAt: string | null = null;
    if (latest) {
      const elapsed = Date.now() - new Date(latest.created_at).getTime();
      if (elapsed < 7 * 86_400_000) {
        eligible = false;
        nextAllowedAt = new Date(new Date(latest.created_at).getTime() + 7 * 86_400_000).toISOString();
      }
    }
    return jsonResponse({
      data: {
        eligible,
        next_allowed_at: nextAllowedAt,
        questions: eligible
          ? MOCK_PLACEMENT_QUESTIONS.map(({ id, skill, difficulty, prompt, options }) => ({ id, skill, difficulty, prompt, options }))
          : null,
        last_attempt: latest
          ? { level: latest.level, score: latest.score, total: latest.total, percent: latest.percent, skill_scores: latest.skill_scores, created_at: latest.created_at }
          : null,
      },
    });
  }
  /* ═══ فاز دو — بند ۴: کارنامهٔ پروفایل یادگیری در پیش‌نمایش ═══ */
  if (head === 'me' && path[1] === 'learning-profile' && path.length === 2) {
    const latest = mockPlacementAttempts[0] ?? null;
    const attemptView = latest
      ? { level: latest.level, score: latest.score, total: latest.total, percent: latest.percent, skill_scores: latest.skill_scores, created_at: latest.created_at }
      : null;
    return jsonResponse({
      data: {
        profile: {
          level: latest?.level ?? '',
          level_source: mockPlacementAttempts.length ? 'placement' : '',
          goals: mockLearningPrefs.goals,
          interests: mockLearningPrefs.interests,
          weekly_target_minutes: mockLearningPrefs.weekly_target_minutes,
        },
        latest_attempt: attemptView,
        history: mockPlacementAttempts.slice(0, 10).map((attempt) => ({ level: attempt.level, percent: attempt.percent, created_at: attempt.created_at })),
        stats: { sessions_done: 6, total_minutes: 270 },
      },
    });
  }
  /* ═══ فاز دو — بند ۳: فهرست عمومی دوره‌ها با فیلترها ═══ */
  if (head === 'courses' && path.length === 1) {
    const category = request.nextUrl.searchParams.get('category') ?? '';
    const level = request.nextUrl.searchParams.get('level') ?? '';
    const teacherId = Number(request.nextUrl.searchParams.get('teacher_id') ?? '') || 0;
    const rows = MOCK_COURSES
      .filter((course) => course.published)
      .filter((course) => (category ? course.category === category : true))
      .filter((course) => (level ? course.level === level : true))
      .filter((course) => (teacherId ? course.teacher_id === teacherId : true))
      .map((course) => mockCourseSummary(course, 18 + course.id * 7));
    return jsonResponse({ data: { courses: rows } });
  }
  /* ═══ بند ۹ — فهرست عمومی کتابخانهٔ منابع با فیلترها ═══
   * همان قرارداد بک‌اند: فقط منتشرشده‌ها، سطح «all» یعنی بدون فیلتر،
   * جست‌وجوی متنی روی عنوان/توضیح و ترتیب منتخب→ترتیب دستی→شناسه. */
  if (head === 'resources' && path.length === 1) {
    const params = request.nextUrl.searchParams;
    const category = params.get('category') ?? '';
    const kind = params.get('kind') ?? '';
    const level = params.get('level') ?? '';
    const query = (params.get('q') ?? '').trim().toLowerCase();
    const limit = Math.min(100, Math.max(1, Number(params.get('limit') ?? '60') || 60));
    const rows = MOCK_RESOURCES
      .filter((row) => row.published)
      .filter((row) => (category ? row.category === category : true))
      .filter((row) => (kind ? row.kind === kind : true))
      .filter((row) => (level && level !== 'all' ? row.level === level : true))
      .filter((row) =>
        query
          ? row.title.toLowerCase().includes(query) || row.description.toLowerCase().includes(query)
          : true)
      .sort((left, right) =>
        left.featured !== right.featured
          ? left.featured ? -1 : 1
          : left.sort_order !== right.sort_order
            ? left.sort_order - right.sort_order
            : left.id - right.id)
      .slice(0, limit);
    return jsonResponse({ data: { resources: rows } });
  }
  /* ═══ فاز دو — بند ۳: جزئیات دوره + وضعیت ثبت‌نام بیننده ═══ */
  if (head === 'courses' && path.length === 2) {
    const course = MOCK_COURSES.find((row) => row.id === Number(path[1]));
    if (!course) return new Response(JSON.stringify({ error: 'دوره یافت نشد.' }), { status: 404, headers: { 'content-type': 'application/json' } });
    return jsonResponse({
      data: {
        course: { ...mockCourseSummary(course, 18 + course.id * 7), lessons: course.lessons },
        enrollment: mockEnrollmentView(course.id),
      },
    });
  }
  /* ═══ فاز دو — بند ۳: دوره‌های ثبت‌نام‌شدهٔ قرآن‌آموز ═══ */
  if (head === 'me' && path[1] === 'enrollments' && path.length === 2) {
    const rows = [...mockEnrollments.entries()].flatMap(([courseId]) => {
      const course = MOCK_COURSES.find((row) => row.id === courseId);
      if (!course) return [];
      const view = mockEnrollmentView(courseId);
      const teacher = mockCourseTeacher(course);
      return [{
        course: {
          id: course.id,
          title: course.title,
          category: course.category,
          level: course.level,
          lessons_count: course.lessons.length,
          teacher_name: teacher.name,
          teacher_avatar_url: teacher.avatar_url,
        },
        completed_lessons: view?.completed_lessons ?? 0,
        lessons_count: course.lessons.length,
        percent: view?.percent ?? 0,
        completed_at: null,
      }];
    });
    return jsonResponse({ data: { enrollments: rows } });
  }
  /* ═══ فاز دو — بند ۳: دوره‌های استاد در پیش‌نمایش (شامل پیش‌نویس‌ها) ═══ */
  if (head === 't' && path[1] === 'courses' && path.length === 2) {
    const rows = MOCK_COURSES.map((course) => ({
      ...mockCourseSummary(course, mockEnrollments.get(course.id)?.ticks.size ?? 0),
      lessons: course.lessons,
    }));
    return jsonResponse({ data: { courses: rows } });
  }
  /* ═══ فاز دو — بند ۳: یادگیرندگان دوره از نگاه استاد ═══ */
  if (head === 't' && path[1] === 'courses' && path.length === 4 && path[3] === 'enrollments') {
    const courseId = Number(path[2]) || 0;
    const course = MOCK_COURSES.find((row) => row.id === courseId);
    const lessonsCount = course?.lessons.length ?? 0;
    const enrolled = mockEnrollments.get(courseId);
    const ticked = enrolled ? [...enrolled.ticks] : [1, 2, 3];
    const percentOf = (ids: number[]) => (lessonsCount ? Math.round((ids.length / lessonsCount) * 100) : 0);
    return jsonResponse({
      data: {
        enrollments: [
          { id: mockEnrollmentSeq, learner: { id: 1, name: 'عارف رضائی', avatar_url: '' }, completed_lesson_ids: ticked, percent: percentOf(ticked), enrolled_at: enrolled?.enrolled_at ?? '2026-11-20T10:00:00Z' },
          { id: mockEnrollmentSeq - 1, learner: { id: 2, name: 'سارا محمدی', avatar_url: '' }, completed_lesson_ids: [], percent: 0, enrolled_at: '2026-11-22T16:40:00Z' },
        ],
      },
    });
  }
  /* بند ۷ — دفتر تراکنش‌ها در پیش‌نمایش — نقش‌آگاه (استاد: درآمد/کارمزد/برداشت، قرآن‌آموز: شارژ/پرداخت/بازگشت) */
  if (head === 'wallet' && path[1] === 'transactions' && path.length === 2) {
    const role = mockTokenRole(request);
    const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString();
    const rows = role === 'teacher'
      ? [
          { id: 641, type: 'earning', title: 'درآمد ناخالص جلسه — روخوانی قرآن کریم', amount: 320_000, created_at: day(2) },
          { id: 640, type: 'commission', title: 'کارمزد پلتفرم', amount: -48_000, created_at: day(2) },
          { id: 633, type: 'earning', title: 'درآمد ناخالص جلسه — حفظ جزء سی قرآن', amount: 340_000, created_at: day(5) },
          { id: 632, type: 'commission', title: 'کارمزد پلتفرم', amount: -51_000, created_at: day(5) },
          { id: 625, type: 'adjust', title: 'تعدیل تسویهٔ ماه گذشته', amount: 150_000, created_at: day(9) },
          { id: 618, type: 'withdrawal', title: 'برداشت به حساب بانکی', amount: -2_400_000, created_at: day(12) },
        ]
      : [
          { id: 552, type: 'charge', title: 'شارژ کیف پول از درگاه', amount: 3_000_000, created_at: day(3) },
          { id: 551, type: 'session', title: 'پرداخت جلسهٔ روخوانی قرآن کریم', amount: -320_000, created_at: day(2) },
          { id: 547, type: 'refund', title: 'بازگشت وجه جلسهٔ لغوشده', amount: 180_000, created_at: day(6) },
          { id: 541, type: 'session', title: 'پرداخت جلسهٔ حفظ جزء سی قرآن', amount: -340_000, created_at: day(8) },
        ];
    return jsonResponse({ data: rows });
  }

  if (head === 'me' && path.length === 1) {
    /* E1 — نقش جلسهٔ پیش‌نمایش از payload توکن خوانده می‌شود تا UI ادمین/کاربر
     * عادی دقیقاً مثل تولید رفتار کند. با VODDA_PREVIEW_ADMIN=1 همیشه ادمین.
     * هرگز در تولید ست نمی‌شود. */
    let role = '';
    try {
      /* نقش از کوکی یا هدر Authorization خوانده می‌شود — هدر برای فراخوانی
       * سمت‌سرورِ middleware پنل در پیش‌نمایش لازم است. */
      const token = request.cookies.get('vodda_token')?.value
        ?? request.headers.get('authorization')?.replace(/^Bearer /i, '')
        ?? '';
      const payload = token
        ? (JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) as { role?: unknown })
        : {};
      role = typeof payload.role === 'string' ? payload.role : '';
    } catch {
      role = '';
    }
    if (process.env.VODDA_PREVIEW_ADMIN === '1') role = 'admin';
    if (role === 'admin') {
      return jsonResponse({ data: { ...MOCK_LEARNER, role: 'admin', name: 'مدیر سامانه وُدّا' } });
    }
    if (role === 'teacher') {
      /* E2 — استاد پیش‌نمایش: شکل /me با آبجکت teacher تا داشبورد و پنل استوری کامل کار کند */
      return jsonResponse({
        data: {
          ...MOCK_LEARNER,
          id: 7,
          role: 'teacher',
          name: 'استاد نمونه وُدّا',
          teacher: { id: 7, rating: 4.8, reviews: 96, sessions: 140 },
        },
      });
    }
    return jsonResponse({ data: { ...MOCK_LEARNER, role: 'learner' } });
  }
  if (head === 'catalog' && path[1] === 'services' && path.length === 2) {
    return jsonResponse({ data: { categories: MOCK_CATALOG_CATEGORIES } });
  }
  if (head === 'teachers' && path.length === 1) {
    return jsonResponse({ data: MOCK_TEACHERS, total: MOCK_TEACHERS.length });
  }
  if (head === 'teachers' && path[1] === 'recommended') {
    return jsonResponse({ data: MOCK_TEACHERS.slice(0, 7) });
  }
  /* ۰.۹.۲ — جزئیات استاد برای پیش‌نمایش صفحهٔ پروفایل (شامل آواتار نمونه) */
  if (head === 'teachers' && path.length === 2 && /^\d+$/.test(path[1] ?? '')) {
    const teacher = MOCK_TEACHERS.find((row) => row.id === Number(path[1]));
    return jsonResponse({ data: { teacher: teacher ?? null, reviews: [] } });
  }
  /* ۱.۷ — تقویم آزاد نمونه برای ویزارد رزرو */
  if (head === 'teachers' && path.length === 3 && path[2] === 'availability') {
    return jsonResponse({ data: mockAvailability() });
  }
  /* ۱.۷ — جزئیات جلسهٔ نمونهٔ پیش‌نمایش */
  if (head === 'sessions' && path.length === 2) {
    return jsonResponse({ data: mockSession(Number(path[1]) || 9001, request) });
  }
  /* ۱.۱۰ — فهرست جلسات نمونهٔ پیش‌نمایش — یک جلسهٔ حضوری تا چیپ «حضوری» و
   * نشانی محل برگزاری روی کارت جلسات دیده شود */
  if (head === 'sessions' && path.length === 1) {
    const detail = mockSession(9001, request);
    const inPerson = {
      ...detail,
      id: 9002,
      service: 'جلسهٔ حضوری',
      title: 'جلسهٔ حضوری',
      duration: 60,
      price: 300_000,
      status: 'pending',
      instant: false,
      mode: 'in_person',
      in_person_place: 'teacher',
      in_person_address: 'تهران، خیابان ولیعصر، کوچهٔ مهر، پلاک ۱۲، واحد ۳',
      note: 'روخوانی و تصحیح سورهٔ بقره',
    };
    return jsonResponse({ data: [detail, inPerson] });
  }
  /* ۱.۱۰ — خدمات جلسهٔ استاد در پیش‌نمایش (سه نوع آنلاین + حضوری با نشانی) */
  if (head === 'teacher' && path[1] === 'online-services') {
    return jsonResponse({
      data: {
        services: [
          { mode: 'voice', title: 'جلسهٔ تلفنی و صوتی', icon: 'phone', duration: 30, price: 150_000, active: true, service_id: 901 },
          { mode: 'text', title: 'جلسهٔ متنی (چت)', icon: 'message', duration: 60, price: 100_000, active: false, service_id: 902 },
          { mode: 'video', title: 'جلسهٔ تصویری', icon: 'video', duration: 45, price: 200_000, active: true, service_id: 903 },
          { mode: 'in_person', title: 'جلسهٔ حضوری', icon: 'pin', duration: 60, price: 300_000, active: true, service_id: 904, address: 'تهران، خیابان ولیعصر، کوچهٔ مهر، پلاک ۱۲، واحد ۳' },
        ],
      },
    });
  }
  /* ۱.۱۰ — شمار جلسات دیده‌نشدهٔ استاد در پیش‌نمایش */
  if (head === 'teacher' && path[1] === 'sessions' && path[2] === 'unseen-count') {
    return jsonResponse({ data: { count: 0 } });
  }
  /* ۱.۱۰ — فهرست جلسات استاد در پیش‌نمایش — شامل جلسهٔ حضوری با نشانی محل */
  if (head === 'teacher' && path[1] === 'sessions' && path.length === 2 && path[2] !== 'mark-seen') {
    const detail = mockSession(9001, request);
    const inPerson = {
      ...detail,
      id: 9002,
      learner: { id: 47, name: 'سارا محمدی', avatar_url: '' },
      service: 'جلسهٔ حضوری',
      title: 'جلسهٔ حضوری',
      duration: 60,
      price: 300_000,
      status: 'pending',
      instant: false,
      mode: 'in_person',
      in_person_place: 'learner',
      in_person_address: 'قم، خیابان انقلاب، کوچهٔ ۱۲، پلاک ۷، طبقهٔ دوم',
      note: 'روخوانی و تصحیح سورهٔ بقره',
    };
    return jsonResponse({ data: [detail, inPerson] });
  }
  /* ۱.۱۰ — پروفایل استاد در پیش‌نمایش — خدمات فعال نمونه */
  if (head === 'teacher' && path[1] === 'me' && path.length === 2 && request.method === 'GET') {
    return jsonResponse({
      data: {
        id: 1,
        user_id: 101,
        in_person_address: 'تهران، خیابان ولیعصر، کوچهٔ مهر، پلاک ۱۲، واحد ۳',
        services: [
          { id: 901, official_service_id: 1, title: 'روخوانی قرآن کریم', duration: 60, price: 320_000, icon: 'book', active: true, mode: '' },
          { id: 904, official_service_id: null, title: 'جلسهٔ حضوری', duration: 60, price: 300_000, icon: 'pin', active: true, mode: 'in_person' },
        ],
      },
    });
  }
  /* ۱.۱۰ — تحلیل‌های نمونه تا چیدمان پنل بدون درنگ ۳۰ ثانیه‌ای بار شود */
  if (head === 'me' && path[1] === 'analytics') {
    return jsonResponse({
      data: {
        days: 30,
        series: [],
        totals: {
          sessions_total: 0, pending: 0, confirmed: 0, done: 0,
          canceled: 0, rated: 0, minutes_learned: 0, teachers_count: 0, spent_total: 0,
        },
      },
    });
  }
  if (head === 'notifications') {
    return jsonResponse({ data: [] });
  }
  if (head === 'support' && path[1] === 'chat' && path[2] === 'unread') {
    return jsonResponse({ data: { unread: 0 } });
  }
  /* بند ۱۰ — صف اختلاف جلسات برای پیش‌نمایش پنل مدیریت */
  if (head === 'admin' && path[1] === 'disputes' && path.length === 2) {
    const statusFilter = new URL(request.url).searchParams.get('status') ?? '';
    const rows = mockDisputes.filter((d) => (statusFilter ? d.status === statusFilter : true));
    return jsonResponse({ data: rows, total: rows.length });
  }

  /* E3 — mock مدیریت درون‌اپی (فقط dev) — داشبورد، اساتید و کاربران */
  if (head === 'admin' && path[1] === 'dashboard' && path.length === 2) {
    return jsonResponse({
      data: {
        learners: 128,
        teachers: 34,
        pending_teachers: 3,
        sessions: 512,
        done_sessions: 447,
        charge_volume: 182_400_000,
        commission: 27_360_000,
      },
    });
  }
  if (head === 'admin' && path[1] === 'teachers' && path.length === 2) {
    const status = request.nextUrl.searchParams.get('status') ?? 'pending';
    const all = [
      {
        id: 21,
        user_id: 41,
        name: 'محدثه راوند',
        field: 'روخوانی و تجوید',
        city: 'تهران',
        status: 'pending',
        verified: false,
        tier: '',
        rating: 4.8,
        sessions: 12,
        created_at: '2026-11-01T10:00:00Z',
      },
      {
        id: 7,
        user_id: 11,
        name: 'سمیرا کاظمی',
        field: 'حفظ قرآن',
        city: 'اصفهان',
        status: 'approved',
        verified: true,
        tier: 'طلایی',
        rating: 4.9,
        sessions: 84,
        created_at: '2026-08-12T10:00:00Z',
      },
      {
        id: 9,
        user_id: 15,
        name: 'عبدالرحمن شریفی',
        field: 'تفسیر موضوعی',
        city: 'مشهد',
        status: 'rejected',
        verified: false,
        tier: '',
        rating: 0,
        sessions: 0,
        created_at: '2026-09-02T10:00:00Z',
      },
    ].filter((row) => row.status === status);
    return jsonResponse({ data: all, total: all.length });
  }
  if (head === 'admin' && path[1] === 'users' && path.length === 2) {
    const role = request.nextUrl.searchParams.get('role') ?? '';
    const q = (request.nextUrl.searchParams.get('q') ?? '').trim();
    const all = [
      { id: 95, name: 'عارف رضائی', mobile: '09121234567', role: 'learner', city: 'تهران', active: true, wallet: 2_500_000, created_at: '2025-01-01T00:00:00Z' },
      { id: 11, name: 'سمیرا کاظمی', mobile: '09121234568', role: 'teacher', city: 'اصفهان', active: true, wallet: 5_100_000, created_at: '2026-02-10T00:00:00Z' },
      { id: 41, name: 'محدثه راوند', mobile: '09121234569', role: 'teacher', city: 'تهران', active: false, wallet: 0, created_at: '2026-10-20T00:00:00Z' },
      { id: 1, name: 'مدیر سامانه', mobile: '09120000000', role: 'admin', city: 'قم', active: true, wallet: 0, created_at: '2024-05-01T00:00:00Z' },
    ].filter((row) => (role ? row.role === role : true)).filter((row) => (q ? row.name.includes(q) || row.mobile.includes(q) : true));
    return jsonResponse({ data: all, total: all.length });
  }
  /* E3+ — تحلیل غنی، جلسات، نظرات، خدمات، برداشت‌ها، بلاگ، عملیات و تنظیمات
   * + پشتیبانی ادمین — دادهٔ نمونهٔ پیش‌نمایش تا ۱۲ بخش مدیریت درون‌اپی زنده دیده شوند. */
  if (head === 'admin' && path[1] === 'analytics' && path.length === 2) {
    const days = Math.min(90, Math.max(1, Number(request.nextUrl.searchParams.get('days') ?? '30')));
    const now = Date.now();
    const series = Array.from({ length: days }, (_, index) => {
      const date = new Date(now - (days - 1 - index) * 86_400_000).toISOString().slice(5, 10);
      const wave = Math.sin(index / 3.2) * 0.4 + 1;
      return {
        date,
        new_users: Math.round(6 * wave + (index % 5)),
        new_teachers: Math.round(wave),
        sessions_created: Math.round(14 * wave + (index % 4)),
        sessions_done: Math.round(11 * wave + (index % 3)),
        charge: Math.round(2_400_000 * wave),
        commission: Math.round(360_000 * wave),
      };
    });
    return jsonResponse({
      data: {
        days,
        series,
        users: { total: 128, learners: 93, teachers: 34, admins: 1, active: 121, new_week: 18 },
        sessions: { total: 512, pending: 9, confirmed: 14, done: 447, canceled: 42, rated: 388, minutes: 17_880 },
        finance: { charge_volume: 182_400_000, commission: 27_360_000, earnings: 131_500_000, wallet_liability: 8_900_000, pending_withdrawals: 2, pending_withdrawal_amount: 1_650_000 },
        rating: { avg: 4.6, count: 388 },
        status_breakdown: [
          { status: 'done', count: 447 },
          { status: 'canceled', count: 42 },
          { status: 'confirmed', count: 14 },
          { status: 'pending', count: 9 },
        ],
        fields: [
          { name: 'روخوانی و تجوید', count: 14 },
          { name: 'حفظ قرآن', count: 9 },
          { name: 'تفسیر موضوعی', count: 7 },
          { name: 'قرائت و صوت', count: 4 },
        ],
        top_teachers: [
          { id: 7, name: 'سمیرا کاظمی', avatar_url: '', field: 'حفظ قرآن', city: 'اصفهان', tier: 'international', rating: 4.9, reviews: 132, done_sessions: 84, earned: 24_800_000 },
          { id: 41, name: 'محدثه راوند', avatar_url: '', field: 'روخوانی و تجوید', city: 'تهران', tier: 'grade2', rating: 4.8, reviews: 96, done_sessions: 61, earned: 18_200_000 },
        ],
        recent_users: [
          { id: 95, name: 'عارف رضائی', avatar_url: '', role: 'learner', created_at: '2026-11-20T09:00:00Z' },
          { id: 41, name: 'محدثه راوند', avatar_url: '', role: 'teacher', created_at: '2026-11-19T18:30:00Z' },
        ],
        recent_sessions: [
          { id: 9001, title: 'روخوانی و تجوید — جلسهٔ پنجم', status: 'done', price: 145_000, scheduled_at: '2026-11-20T17:00:00Z', learner_name: 'عارف رضائی', learner_avatar: '', teacher_name: 'محدثه راوند' },
          { id: 8990, title: 'حفظ سورهٔ یس', status: 'pending', price: 210_000, scheduled_at: '2026-11-21T10:00:00Z', learner_name: 'زهرا محمدی', learner_avatar: '', teacher_name: 'سمیرا کاظمی' },
        ],
      },
    });
  }
  if (head === 'admin' && path[1] === 'sessions' && path.length === 2) {
    const status = request.nextUrl.searchParams.get('status') ?? '';
    const all = [
      { id: 9001, service: 'روخوانی و تجوید — جلسهٔ پنجم', status: 'done', price: 145_000, duration: 60, scheduled_at: '2026-11-20T17:00:00Z', local_date: '۱۴۰۵/۰۹/۰۱', local_start: '۱۷:۰۰', local_end: '۱۸:۰۰', note: '', rated: true, learner: { id: 95, name: 'عارف رضائی', avatar_url: '' }, teacher: { user: { id: 41, name: 'محدثه راوند' } } },
      { id: 8990, service: 'حفظ سورهٔ یس', status: 'pending', price: 210_000, duration: 45, scheduled_at: '2026-11-21T10:00:00Z', local_date: '۱۴۰۵/۰۹/۰۲', local_start: '۱۰:۰۰', local_end: '۱۰:۴۵', note: 'اولین جلسه', rated: false, learner: { id: 88, name: 'زهرا محمدی', avatar_url: '' }, teacher: { user: { id: 11, name: 'سمیرا کاظمی' } } },
      { id: 8970, service: 'تفسیر موضوعی — آیهٔ نور', status: 'canceled', price: 180_000, duration: 60, scheduled_at: '2026-11-18T20:00:00Z', local_date: '۱۴۰۵/۰۸/۳۰', local_start: '۲۰:۰۰', local_end: '۲۱:۰۰', note: '', rated: false, learner: { id: 95, name: 'عارف رضائی', avatar_url: '' }, teacher: { user: { id: 15, name: 'عبدالرحمن شریفی' } } },
    ].filter((row) => (status ? row.status === status : true));
    return jsonResponse({ data: all, total: all.length });
  }
  if (head === 'admin' && path[1] === 'reviews' && path.length === 2) {
    return jsonResponse({
      data: [
        { id: 311, session_id: 9001, teacher_id: 41, rating: 5, text: 'کلاس بسیار روان و با محتوای عالی بود، تجویدم بهتر شد.', created_at: '2026-11-20T19:00:00Z', learner_id: 95, learner_name: 'عارف رضائی', learner_avatar: '', teacher_name: 'محدثه راوند', teacher_field: 'روخوانی و تجوید' },
        { id: 306, session_id: 8970, teacher_id: 15, rating: 2, text: 'زمان جلسه دو بار تغییر کرد و منتظر ماندم.', created_at: '2026-11-18T22:10:00Z', learner_id: 95, learner_name: 'عارف رضائی', learner_avatar: '', teacher_name: 'عبدالرحمن شریفی', teacher_field: 'تفسیر موضوعی' },
      ],
      total: 388,
    });
  }
  if (head === 'admin' && path[1] === 'services' && path.length === 2) {
    return jsonResponse({
      data: [
        { id: 401, title: 'روخوانی جزء ۳۰ با تصحیح', duration: 30, price: 120_000, teacher: { city: 'تهران', field: 'روخوانی', tag: 'تجوید', user: { name: 'محدثه راوند', avatar_url: '' } } },
        { id: 402, title: 'مشاورهٔ حفظ — برنامه‌ریزی حفظ کل قرآن', duration: 60, price: 260_000, teacher: { city: 'اصفهان', field: 'حفظ قرآن', tag: '', user: { name: 'سمیرا کاظمی', avatar_url: '' } } },
      ],
    });
  }
  if (head === 'admin' && path[1] === 'withdrawals' && path.length === 2) {
    const status = request.nextUrl.searchParams.get('status') ?? '';
    const all = [
      { id: 771, amount: 1_000_000, card: '6037-9975-****-1234', sheba: '', status: 'pending', created_at: '2026-11-19T14:00:00Z', user: { id: 11, name: 'سمیرا کاظمی', avatar_url: '' } },
      { id: 769, amount: 650_000, card: '', sheba: 'IR1205700281800****', status: 'pending', created_at: '2026-11-18T09:30:00Z', user: { id: 41, name: 'محدثه راوند', avatar_url: '' } },
      { id: 741, amount: 2_400_000, card: '', sheba: 'IR5205700281800****', status: 'paid', created_at: '2026-11-10T11:00:00Z', user: { id: 11, name: 'سمیرا کاظمی', avatar_url: '' } },
    ].filter((row) => (status ? row.status === status : true));
    return jsonResponse({ data: all, total: all.length });
  }
  if (head === 'admin' && path[1] === 'posts' && path.length === 2) {
    return jsonResponse({
      data: [
        { id: 31, slug: 'fazilat-tilavat', title: 'فضیلت تلاوت قرآن کریم', excerpt: 'چرا تلاوت روزانه پیوند انسان با کلام وحی است؛ نگاهی به آیات و روایات.', cover_url: '', category: 'معارف', status: 'published', read_minutes: 6, views: 1240, published_at: '2026-10-05T08:00:00Z', created_at: '2026-10-05T08:00:00Z', updated_at: '2026-10-05T08:00:00Z' },
        { id: 32, slug: 'ravesh-hafez', title: 'روش‌های عملی حفظ قرآن', excerpt: 'از تکرار هوشمند تا مرور پله‌ای — روشی آزموده برای حافظان.', cover_url: '', category: 'آموزش', status: 'draft', read_minutes: 9, views: 0, published_at: '', created_at: '2026-11-01T08:00:00Z', updated_at: '2026-11-01T08:00:00Z' },
      ],
      total: 2,
    });
  }
  if (head === 'admin' && path[1] === 'post-stats' && path.length === 2) {
    return jsonResponse({ data: { total: 2, published: 1, drafts: 1, views: 1240, categories: ['معارف', 'آموزش'] } });
  }
  if (head === 'admin' && path[1] === 'audit-logs' && path.length === 2) {
    return jsonResponse({
      data: [
        { id: 1204, actor_id: 1, action: 'POST:/api/v1/admin/teachers/:id/review', target_type: 'teacher', target_id: 21, request_id: 'req_a41f9', metadata: '', created_at: '2026-11-20T12:40:00Z' },
        { id: 1203, actor_id: 1, action: 'POST:/api/v1/admin/withdrawals/:id/process', target_type: 'withdrawal', target_id: 741, request_id: 'req_b8812', metadata: '', created_at: '2026-11-10T11:05:00Z' },
        { id: 1201, actor_id: 1, action: 'PATCH:/api/v1/admin/users/:id/active', target_type: 'user', target_id: 41, request_id: 'req_c19aa', metadata: '', created_at: '2026-11-08T16:20:00Z' },
      ],
      total: 3,
    });
  }
  if (head === 'admin' && path[1] === 'settings' && path.length === 2 && request.method === 'GET') {
    return jsonResponse({ data: { settings: { support_email: 'info@vodda.app', support_phone: '02191008080', instagram: '', telegram: 'https://t.me/vodda', whatsapp: '', announcement_on: 'false', announcement_text: '', announcement_link: '', about_short: 'وُدّا، پلتفرم آنلاین آموزش قرآن کریم — از یادگیری تا تدریس.', google_client_id: '', google_client_secret: '', google_redirect_uri: '' } } });
  }
  if (head === 'admin' && path[1] === 'users' && path.length === 3) {
    const detail = {
      user: { id: Number(path[2]) || 95, name: 'عارف رضائی', mobile: '09121234567', role: 'learner', city: 'تهران', bio: '', active: true, wallet: 2_500_000, created_at: '2025-01-01T00:00:00Z' },
      transactions: [
        { id: 551, type: 'charge', title: 'شارژ از درگاه سامان‌سپ', amount: 3_000_000, created_at: '2026-11-15T10:00:00Z' },
        { id: 540, type: 'session', title: 'پرداخت جلسهٔ روخوانی', amount: -145_000, created_at: '2026-11-20T16:55:00Z' },
      ],
      sessions: [
        { id: 9001, service: 'روخوانی و تجوید — جلسهٔ پنجم', scheduled_at: '2026-11-20T17:00:00Z', duration: 60, price: 145_000, status: 'done' },
      ],
    };
    return jsonResponse({ data: detail });
  }
  if (head === 'support-staff' && path[1] === 'tickets' && path.length === 2) {
    const status = request.nextUrl.searchParams.get('status') ?? '';
    const all = [
      { id: 51, subject: 'خطا در پرداخت جلسه', status: 'open', unread_staff: 1, assigned_to: null, last_message_at: '2026-11-20T18:12:00Z', created_at: '2026-11-20T18:00:00Z', user: { id: 95, name: 'عارف رضائی', mobile: '09121234567', role: 'learner' }, assignee: null },
      { id: 48, subject: 'تنظیم زمان‌های تدریس', status: 'answered', unread_staff: 0, assigned_to: 1, last_message_at: '2026-11-19T21:00:00Z', created_at: '2026-11-19T20:00:00Z', user: { id: 41, name: 'محدثه راوند', mobile: '09121234569', role: 'teacher' }, assignee: { id: 1, name: 'مدیر سامانه' } },
    ].filter((row) => (status ? row.status === status : true));
    return jsonResponse({ data: all, total: all.length });
  }
  if (head === 'support-staff' && path[1] === 'tickets' && path.length === 3) {
    const ticketId = Number(path[2]) || 51;
    const ticket = ticketId === 48
      ? { id: 48, subject: 'تنظیم زمان‌های تدریس', status: 'answered', unread_staff: 0, assigned_to: 1, last_message_at: '2026-11-19T21:00:00Z', created_at: '2026-11-19T20:00:00Z', user: { id: 41, name: 'محدثه راوند', mobile: '09121234569', role: 'teacher' }, assignee: { id: 1, name: 'مدیر سامانه' } }
      : { id: 51, subject: 'خطا در پرداخت جلسه', status: 'open', unread_staff: 1, assigned_to: null, last_message_at: '2026-11-20T18:12:00Z', created_at: '2026-11-20T18:00:00Z', user: { id: 95, name: 'عارف رضائی', mobile: '09121234567', role: 'learner' }, assignee: null };
    const messages = [
      { id: 901, sender_id: 95, sender_name: 'عارف رضائی', sender_side: 'user', kind: 'text', body: 'سلام، پرداخت جلسه انجام شد ولی جلسه تأیید نشد.', attachment_url: '', attachment_mime: '', duration_ms: 0, created_at: '2026-11-20T18:00:00Z' },
      { id: 902, sender_id: 95, sender_name: 'عارف رضائی', sender_side: 'user', kind: 'text', body: ' رسید پرداخت را دارم، بررسی می‌کنید؟', attachment_url: '', attachment_mime: '', duration_ms: 0, created_at: '2026-11-20T18:12:00Z' },
    ];
    return jsonResponse({ data: { ticket, messages } });
  }
  /* ارسال پیام کارشناس در پیش‌نمایش — mock آن پیش از گارد GET انجام می‌شود */
  if (head === 'admin' && path[1] === 'support' && path[2] === 'agents' && path.length === 3) {
    return jsonResponse({ data: [{ id: 5, user_id: 15, user: { id: 15, name: 'عبدالرحمن شریفی', mobile: '09121234570', role: 'teacher' } }] });
  }
  if (head === 'admin' && path[1] === 'support' && path[2] === 'messages' && path.length === 3) {
    return jsonResponse({
      data: [
        { id: 21, name: 'مریم حسینی', contact: 'maryam@example.com', message: 'برای دورهٔ حفظ سفارشی چطور ثبت‌نام کنم؟', status: 'new', created_at: '2026-11-17T10:00:00Z' },
        { id: 20, name: 'سعید کاظمی', contact: '0912xxxxxxx', message: 'امکان جلسهٔ حضوری هم دارید؟', status: 'resolved', created_at: '2026-11-12T10:00:00Z' },
      ],
    });
  }
  return null;
}
