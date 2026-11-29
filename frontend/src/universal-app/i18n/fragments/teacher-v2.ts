/**
 * فرگمنت ترجمهٔ فارسی→انگلیسی برای «فاز دو — بند ۵» پروفایل استاد نسخهٔ ۲:
 * بخش‌های عمومی پروفایل (معرفی ویدئویی، تحصیلات و مدارک، سابقهٔ تدریس، زبان‌ها،
 * سبک تدریس، آمار و اعتبار) و فیلدهای جدید ویرایشگر پروفایل استاد —
 * کلید = متن فارسیِ دقیقِ داخل کد.
 * توجه: «کیفیت آموزش»، «رعایت وقت»، «تعامل و برخورد»، «از ۵»،
 * «با ویرگول جدا کنید؛ حداکثر ۲۰ مورد» و «نرخ تکمیل جلسات» در فرگمنت‌های
 * session-lifecycle / teacher-panel / parity-a ترجمه شده‌اند و اینجا تکرار نمی‌شوند.
 */
const f: Record<string, string> = {};

/* ───────────  بخش‌های عمومی پروفایل استاد (LearnerTeacherProfileScreen)  ─────────── */
f["معرفی ویدئویی"] = "Video introduction";
f["ویدئوی معرفی استاد"] = "Teacher introduction video";
f["تحصیلات و مدارک"] = "Education & certificates";
f["سابقهٔ تدریس"] = "Teaching experience";
f["سال سابقهٔ تدریس"] = "years of teaching experience";
f["زبان‌ها"] = "Languages";
f["سبک تدریس"] = "Teaching style";
f["آمار و اعتبار"] = "Stats & credibility";
f["عضویت از"] = "Member since";

/* ───────────  زبان‌های تدریس (کد → برچسب چیپ)  ─────────── */
f["فارسی"] = "Persian";
f["عربی"] = "Arabic";
f["انگلیسی"] = "English";
f["اردو"] = "Urdu";

/* ───────────  فیلدهای جدید ویرایشگر پروفایل استاد (TeacherProfileScreen)  ─────────── */
f["تحصیلات"] = "Education";
f["مدارک و افتخارات"] = "Certificates & honors";
f["سابقهٔ تدریس (سال)"] = "Teaching experience (years)";
f["بین ۰ تا ۷۰"] = "Between 0 and 70";
f["زبان‌هایی که با آن‌ها تدریس می‌کنید"] = "Languages you teach in";
f["ویدئوی معرفی"] = "Introduction video";
f["لینک باید با https:// شروع شود."] = "The link must start with https://.";
f["{n}/۵۰۰"] = "{n}/500";

/* ───────────  اعتبارسنجی فیلدهای جدید  ─────────── */
f["تحصیلات حداکثر ۲۵۵ کاراکتر است."] = "Education is limited to 255 characters.";
f["حداکثر ۲۰ مدرک قابل ثبت است."] = "At most 20 certificates can be added.";
f["هر مدرک حداکثر ۵۰ کاراکتر است."] = "Each certificate is limited to 50 characters.";
f["سابقهٔ تدریس باید عددی بین ۰ تا ۷۰ باشد."] = "Teaching experience must be a number between 0 and 70.";
f["لینک ویدئوی معرفی باید با https:// شروع شود."] = "The introduction video link must start with https://.";
f["سبک تدریس حداکثر ۵۰۰ کاراکتر است."] = "Teaching style is limited to 500 characters.";

export default f;
