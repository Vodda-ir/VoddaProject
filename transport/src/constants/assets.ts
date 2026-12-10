// Base path support: وقتی اپ زیر یک مسیر (مثل /import روی app.vodda.ir) سرو می‌شود،
// Vite مقدار BASE_URL را «/import/» می‌دهد؛ روی دامنهٔ اختصاصی «/» است.
// مهم: مسیرهای assetها عمداً خام نگه داشته می‌شوند (مثل مسیرهایی که سرور در DB ذخیره می‌کند)
// تا مقایسه‌ها و ارسال به سرور canonical بماند؛ پیشوند فقط هنگام رندر با withBase اضافه می‌شود.
const RAW_BASE: string = import.meta.env.BASE_URL ?? '/';
export const APP_BASE = RAW_BASE === '/' ? '' : RAW_BASE.replace(/\/+$/, '');

// پیشوند مسیر برای URLهای رندرشده — idempotent:
// - URLهای خارجی (https://) و data: دست‌نخورده می‌مانند
// - URLهایی که همین حالا پیشوند دارند دوباره پیشوند نمی‌گیرند
export function withBase(url: string): string {
  if (!APP_BASE) return url;
  if (!url.startsWith('/')) return url;
  if (url === APP_BASE || url.startsWith(`${APP_BASE}/`)) return url;
  return `${APP_BASE}${url}`;
}

export const HERO_CAR_IMAGE = '/src/assets/images/hero_car_top_1796631116197.jpg';
export const LAND_CRUISER_IMAGE = '/src/assets/images/land_cruiser_studio_1796631116517.jpg';
export const LEXUS_LX600_IMAGE = '/src/assets/images/lexus_lx600_studio_1796631118054.jpg';
export const MERCEDES_GLE_IMAGE = '/src/assets/images/mercedes_gle_studio_1796637129555.jpg';
export const PORSCHE_CAYENNE_IMAGE = '/src/assets/images/porsche_cayenne_studio_1796637130625.jpg';

export const AVATAR_ALI = '/src/assets/images/avatar_ali_client_1796637130654.jpg';
export const AVATAR_SARA = '/src/assets/images/avatar_sara_client_1796637131375.jpg';
export const AVATAR_ADMIN = '/src/assets/images/avatar_admin_director_1796637131918.jpg';
export const AVATAR_DUBAI_AGENT = '/src/assets/images/avatar_dubai_agent_1796637131969.jpg';

export const LUXURY_CAR_PRESETS: { label: string; url: string }[] = [
  { label: 'تویوتا لندکروزر ۲۰۲۴', url: LAND_CRUISER_IMAGE },
  { label: 'لکسوس LX600', url: LEXUS_LX600_IMAGE },
  { label: 'مرسدس بنز GLE 53', url: MERCEDES_GLE_IMAGE },
  { label: 'پورشه کاین توربو GT', url: PORSCHE_CAYENNE_IMAGE },
  { label: 'رنج‌روور اتوبیوگرافی', url: HERO_CAR_IMAGE },
];

export const AVATAR_PRESETS: { label: string; url: string }[] = [
  { label: 'تصویر ۱', url: AVATAR_ALI },
  { label: 'تصویر ۲', url: AVATAR_SARA },
  { label: 'تصویر ۳', url: AVATAR_ADMIN },
  { label: 'تصویر ۴', url: AVATAR_DUBAI_AGENT },
];
