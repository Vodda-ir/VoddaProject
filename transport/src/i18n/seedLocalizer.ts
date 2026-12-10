import { toEnglishDigits } from '../shared/persian';
import type { Language } from './translations';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function formatDigits(input: string | number, lang: Language): string {
  const english = toEnglishDigits(input);
  if (lang === 'en') return english;
  const table = lang === 'ar' ? ARABIC_DIGITS : PERSIAN_DIGITS;
  return english.replace(/\d/g, (d) => table[Number(d)] ?? d);
}

const EXACT_PHRASES: Record<string, { en: string; ar: string }> = {
  // Vehicle models
  'تویوتا لندکروزر ۲۰۲۴': { en: 'Toyota Land Cruiser 2024', ar: 'تويوتا لاندكروزر ٢٠٢٤' },
  'لکسوس LX600': { en: 'Lexus LX600', ar: 'لكزس LX600' },
  'بنز GLE 53 AMG': { en: 'Mercedes-Benz GLE 53 AMG', ar: 'مرسيدس بنز GLE 53 AMG' },
  'پورشه کاین توربو GT': { en: 'Porsche Cayenne Turbo GT', ar: 'بورشه كايين توربو GT' },
  'رنج‌روور اتوبیوگرافی ۲۰۲۴': { en: 'Range Rover Autobiography 2024', ar: 'رينج روفر أوتوبيوغرافي ٢٠٢٤' },

  // Colors
  'سفید': { en: 'White', ar: 'أبيض' },
  'مشکی': { en: 'Black', ar: 'أسود' },
  'مشکی متالیک': { en: 'Metallic Black', ar: 'أسود ميتاليك' },
  'نقره‌ای متالیک': { en: 'Metallic Silver', ar: 'فضي ميتاليك' },
  'خاکستری گرافیتی': { en: 'Graphite Grey', ar: 'رمادي جرافيتي' },

  // Locations & stage labels
  'دبی': { en: 'Dubai', ar: 'دبي' },
  'تهران': { en: 'Tehran', ar: 'طهران' },
  'ثبت سفارش': { en: 'Registered', ar: 'تسجيل الطلب' },
  'ارسال از دبی': { en: 'From Dubai', ar: 'شحن من دبي' },
  'حمل دریایی': { en: 'Sea Freight', ar: 'شحن بحري' },
  'در بندر': { en: 'At Port', ar: 'في الميناء' },
  'ترخیص گمرکی': { en: 'Customs Clearance', ar: 'التخليص الجمركي' },
  'حمل داخلی': { en: 'Domestic Transit', ar: 'النقل الداخلي' },
  'تحویل نهایی': { en: 'Final Delivery', ar: 'التسليم النهائي' },
  'تحویل شده': { en: 'Delivered', ar: 'تم التسليم' },

  // Seeded routes
  'مبدأ: دبی (جبل‌علی) ← مقصد: بندر شهید رجایی': {
    en: 'Origin: Dubai (Jebel Ali) → Destination: Shahid Rajaee Port',
    ar: 'المنشأ: دبي (جبل علي) ← الوجهة: ميناء الشهيد رجائي',
  },
  'مبدأ: بندرعباس ← مقصد: تهران': {
    en: 'Origin: Bandar Abbas → Destination: Tehran',
    ar: 'المنشأ: بندر عباس ← الوجهة: طهران',
  },

  // Seeded stage log actors
  'مریم کاظمی — کارشناس فروش': {
    en: 'Maryam Kazemi — Sales Specialist',
    ar: 'مريم كاظمي — أخصائية مبيعات',
  },
  'سهیل امینی — بندر جبل‌علی': {
    en: 'Soheil Amini — Jebel Ali Port',
    ar: 'سهيل أميني — ميناء جبل علي',
  },
  'سهیل امینی — دفتر دبی': {
    en: 'Soheil Amini — Dubai Office',
    ar: 'سهيل أميني — مكتب دبي',
  },
  'خط کشتیرانی جبل‌علی به بندرعباس': {
    en: 'Jebel Ali to Bandar Abbas Shipping Line',
    ar: 'خط الملاحة جبل علي إلى بندر عباس',
  },
  'اسکله شهید رجایی بندرعباس': {
    en: 'Shahid Rajaee Terminal, Bandar Abbas',
    ar: 'رصيف الشهيد رجائي، بندر عباس',
  },
  'گمرک شهید رجایی': {
    en: 'Shahid Rajaee Customs',
    ar: 'جمارك الشهيد رجائي',
  },
  'گمرک شهید رجایی — مسیر سبز': {
    en: 'Shahid Rajaee Customs — Green Lane',
    ar: 'جمارك الشهيد رجائي — المسار الأخضر',
  },
  'فرهاد رضایی — کریر اختصاصی': {
    en: 'Farhad Rezaei — Dedicated Car Carrier',
    ar: 'فرهاد رضائي — ناقل سيارات مخصص',
  },
  'فرهاد رضایی — اپراتور حمل': {
    en: 'Farhad Rezaei — Transport Operator',
    ar: 'فرهاد رضائي — مشغّل النقل',
  },
  'تایید تحویل مشتری در تهران': {
    en: 'Customer Delivery Confirmed in Tehran',
    ar: 'تأكيد تسليم العميل في طهران',
  },
  'تأییدشده در سامانه': {
    en: 'Verified in System',
    ar: 'معتمد في النظام',
  },
  'بازگشت مرحله به دستور مدیر ارشد': {
    en: 'Stage reverted by Senior Admin',
    ar: 'إعادة المرحلة بأمر المدير العام',
  },

  // Seeded stage log notes
  'وضعیت گمرکی: زرد — در حال ارزیابی و صدور ترخیصیه': {
    en: 'Customs Status: Yellow — Under assessment & release issuance',
    ar: 'الوضع الجمركي: أصفر — قيد التقييم وإصدار إذن الإفراج',
  },
  'خودرو از بندرعباس به سمت تهران بارگیری شد': {
    en: 'Vehicle loaded in Bandar Abbas en route to Tehran',
    ar: 'تم تحميل المركبة من بندر عباس باتجاه طهران',
  },
  'خودرو و مدارک کامل تحویل داده شد': {
    en: 'Vehicle and complete documents delivered to customer',
    ar: 'تم تسليم المركبة وكامل المستندات',
  },
  'کانتینر اختصاصی در اسکله شهید رجایی پهلو گرفت': {
    en: 'Dedicated container berthed at Shahid Rajaee Terminal',
    ar: 'رست الحاوية المخصصة في رصيف الشهيد رجائي',
  },
  'بازرسی فنی کامل شد و خودرو آماده بارگیری روی کشتی است': {
    en: 'Technical inspection completed; vehicle ready for vessel loading',
    ar: 'اكتمل الفحص الفني والمركبة جاهزة للتحميل على السفينة',
  },
  'دعوت‌نامه ردیابی برای مشتری ارسال شد': {
    en: 'Tracking invitation sent to customer',
    ar: 'تم إرسال دعوة التتبع للعميل',
  },

  // Seeded documents & payments
  'پیش‌فاکتور رسمی خرید دبی': { en: 'Official Dubai Proforma Invoice', ar: 'الفاتورة المبدئية الرسمية من دبي' },
  'بارنامه بین‌المللی و گمرک': { en: 'International Bill of Lading & Customs', ar: 'بوليصة الشحن الدولية والجمارك' },
  'پروانه و اظهارنامه گمرکی EPL': { en: 'EPL Customs Declaration & Permit', ar: 'التصريح والبيان الجمركي EPL' },
  'پیش‌فاکتور خرید لکسوس LX600': { en: 'Lexus LX600 Purchase Proforma Invoice', ar: 'فاتورة شراء لكزس LX600' },
  'برگ سبز گمرکی و ترخیصیه': { en: 'Customs Green Slip & Release Permit', ar: 'البطاقة الجمركية الخضراء وإذن الإفراج' },
  'پکیج کامل مدارک تحویل و سند': { en: 'Complete Delivery & Title Document Package', ar: 'حزمة مستندات التسليم والملكية الكاملة' },
  'پیش‌فاکتور رسمی پورشه کاین': { en: 'Official Porsche Cayenne Proforma Invoice', ar: 'الفاتورة المبدئية الرسمية لبورشه كايين' },
  'بارنامه دریایی جبل‌علی': { en: 'Jebel Ali Sea Bill of Lading', ar: 'بوليصة الشحن البحري جبل علي' },
  'سند مالکیت و گواهی مبدأ دبی': { en: 'Title Deed & Dubai Certificate of Origin', ar: 'سند الملكية وشهادة المنشأ من دبي' },
  'پیش‌فاکتور رسمی ثبت سفارش': { en: 'Official Order Proforma Invoice', ar: 'الفاتورة المبدئية الرسمية للطلب' },
  'پیش‌پرداخت خرید از دبی': { en: 'Dubai Purchase Advance Payment', ar: 'الدفعة المقدمة للشراء من دبي' },
  'تسویه حمل دریایی و بیمه': { en: 'Sea Freight & Insurance Settlement', ar: 'تسوية الشحن البحري والتأمين' },
  'عوارض گمرکی و ترخیصیه': { en: 'Customs Duties & Clearance Fee', ar: 'الرسوم الجمركية ورسوم الإفراج' },
  'تسویه کامل خودرو و حمل': { en: 'Full Vehicle & Freight Settlement', ar: 'التسوية الكاملة للمركبة والشحن' },
  'ترخیص گمرکی و حمل داخلی': { en: 'Customs Clearance & Domestic Transport', ar: 'التخليص الجمركي والنقل الداخلي' },
  'تسویه کامل قرارداد و گمرک': { en: 'Full Contract & Customs Settlement', ar: 'التسوية الكاملة للعقد والجمارك' },
  'پرداخت مرحله اول قرارداد': { en: 'Contract Phase 1 Payment', ar: 'دفعة المرحلة الأولى للعقد' },
  'باقی‌مانده خرید و کرایه حمل': { en: 'Remaining Purchase & Freight Balance', ar: 'رصيد الشراء وأجرة الشحن المتبقية' },
  'مبلغ پیش‌فاکتور اولیه': { en: 'Initial Proforma Invoice Amount', ar: 'مبلغ الفاتورة المبدئية الأولية' },
};

const SUBSTRING_REPLACEMENTS: Array<[string, { en: string; ar: string }]> = [
  ['بارنامه ', { en: 'B/L ', ar: 'بوليصة ' }],
  ['حمل داخلی ', { en: 'Domestic ', ar: 'نقل داخلي ' }],
  ['مگابایت', { en: 'MB', ar: 'ميجابايت' }],
  ['کیلوبایت', { en: 'KB', ar: 'كيلوبايت' }],
  ['درهم', { en: 'AED', ar: 'درهم' }],
  ['تومان', { en: 'Toman', ar: 'تومان' }],
  ['پاسخ کارشناس:', { en: 'Specialist Reply:', ar: 'رد المختص:' }],
  [' — مرحله جاری', { en: ' — Current Stage', ar: ' — المرحلة الحالية' }],
  [' (مرحله جاری)', { en: ' (Current Stage)', ar: ' (المرحلة الحالية)' }],
  ['سفارش ', { en: 'Order ', ar: 'الطلب ' }],
];

export function localizeSeedText(text: string | undefined | null, lang: Language): string {
  if (!text) return '';
  if (lang === 'fa') return text;

  const exact = EXACT_PHRASES[text];
  if (exact) {
    return formatDigits(exact[lang], lang);
  }

  let output = text;
  for (const [src, targets] of SUBSTRING_REPLACEMENTS) {
    if (output.includes(src)) {
      output = output.split(src).join(targets[lang]);
    }
  }
  for (const [src, targets] of Object.entries(EXACT_PHRASES)) {
    if (output.includes(src)) {
      output = output.split(src).join(targets[lang]);
    }
  }

  return formatDigits(output, lang);
}
