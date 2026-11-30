/**
 * فرگمنت ترجمهٔ فارسی→انگلیسی حوزهٔ «کتابخانهٔ منابع» (بند ۹):
 * مرور منابع، فیلترهای دسته/نوع/سطح، کارت منبع و وضعیت‌های خالی/خطا —
 * کلید = متن فارسیِ دقیقِ داخل کد.
 */
const f: Record<string, string> = {};

/* ───────────  سربرگ و جست‌وجو  ─────────── */
f["کتابخانهٔ منابع"] = "Resource library";
f["منابع معتبر برای هر گام مسیر قرآنی — از روخوانی تا تفسیر"] =
  "Trusted resources for every step of the Quran path — from recitation to tafsir";
f["جست‌وجو در منابع…"] = "Search resources…";
f["جست‌وجوی منابع"] = "Search resources";

/* ───────────  ردیف‌های چیپ فیلتر  ─────────── */
f["دسته‌بندی"] = "Category";
f["نوع"] = "Type";
f["سطح"] = "Level";
f["همهٔ دسته‌ها"] = "All categories";
f["همه"] = "All";
f["همهٔ سطوح"] = "All levels";
f["لینک"] = "Link";
f["ویدئو"] = "Video";
f["صوت"] = "Audio";
f["مبتدی"] = "Beginner";
f["متوسط"] = "Intermediate";
f["پیشرفته"] = "Advanced";

/* دسته‌های رسمی کتابخانه — همان مقادیر بک‌اند */
f["پایه و روخوانی"] = "Foundations & recitation";
f["صوت و لحن"] = "Recitation & melody";
f["حفظ و مرور"] = "Memorization & review";
f["ترجمه و تفسیر"] = "Translation & tafsir";
f["ابزارهای وُدّا"] = "Vodda tools";

/* ───────────  کارت منبع  ─────────── */
f["پیشنهادی"] = "Featured";
f["گشودن منبع {title}"] = "Open resource {title}";
f["منبع بدون عنوان"] = "Untitled resource";

/* ───────────  وضعیت‌های بارگذاری/خالی/خطا  ─────────── */
f["در حال دریافت منابع…"] = "Loading resources…";
f["دریافت منابع ناموفق بود"] = "Failed to load resources";
f["منابعی با این فیلترها پیدا نشد"] = "No resources matched these filters";
f["فیلترها را پاک کنید یا عبارت دیگری بیازمایید؛ منابع تازه به‌مرور اضافه می‌شوند."] =
  "Try clearing the filters or searching something else; new resources are added over time.";
f["پاک‌کردن فیلترها"] = "Clear filters";
f["تلاش دوباره"] = "Try again";

/* پیام‌های خطای لایهٔ API */
f["دریافت منابع ناموفق بود؛ اتصال را بررسی کنید و دوباره تلاش کنید."] =
  "Failed to load resources; check your connection and try again.";
f["پاسخ کتابخانهٔ منابع کامل نبود؛ دوباره تلاش کنید."] =
  "The resources response was incomplete; please try again.";

/* ───────────  کارت ورودی پروفایل  ─────────── */
f["منابع معتبر برای هر گام مسیر قرآنی"] = "Trusted resources for every step of the Quran path";

export default f;
