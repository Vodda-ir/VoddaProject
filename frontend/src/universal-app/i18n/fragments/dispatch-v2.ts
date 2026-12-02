/**
 * فرگمنت ترجمهٔ فارسی→انگلیسی برای بازطراحی فراخوان اساتید (نسخهٔ ۲):
 * مسیرهای لغو روی کارت‌های matched (صرف‌نظر از رزرو در انتظار پرداخت، لغو رزرو جلسه)،
 * پنجرهٔ «قوانین لغو فراخوان و رزرو» (پله‌های بازگشت وجه به سبک بازار italki/Verbling)
 * و برچسب‌های ریل عمودی ویزارد — کلید = متن فارسیِ دقیقِ داخل کد.
 * توجه: «ادامه»، «بازگشت»، «ویرایش»، «بستن» و «مرحلهٔ {n} از {m}» در فرگمنت‌های
 * start / learning / courses / challenge / parity-c ترجمه شده‌اند و اینجا تکرار نمی‌شوند.
 */
const f: Record<string, string> = {};

/* ───────────  کارت «پرداخت رزرو ناتمام ماند» — صرف‌نظر از رزرو awaiting  ─────────── */
f["صرف‌نظر از این رزرو"] = "Abandon this reservation";
f["رزرو لغو شد؛ اکنون می‌توانید فراخوان جدید ثبت کنید"] = "Reservation canceled; you can now create a new call";
f["صرف‌نظر از رزرو انجام نشد."] = "Abandoning the reservation failed.";

/* ───────────  کارت موفقیت — مسیر لغو رزرو از جزئیات جلسه  ─────────── */
f["لغو رزرو جلسه"] = "Cancel the booked session";

/* ───────────  پنجرهٔ قوانین لغو  ─────────── */
f["قوانین لغو"] = "Cancellation rules";
f["قوانین لغو فراخوان و رزرو"] = "Dispatch & booking cancellation rules";
f["فراخوان در حال جست‌وجو: لغو در هر لحظه رایگان است؛ اساتیدِ آماده‌شده مطلع می‌شوند."] = "While the call is still searching: canceling is free at any moment; prepared teachers are notified.";
f["رزرو توافق‌شده — لغو توسط کاربر:"] = "Agreed booking — canceled by the learner:";
f["تا ۱۲ ساعت پیش از شروع جلسه: بازگشت کامل وجه"] = "Up to 12 hours before the session starts: full refund";
f["بین ۴ تا ۱۲ ساعت: بازگشت ۵۰٪ — بخشِ زمانِ رزروشده به استاد تعلق می‌گیرد"] = "Between 4 and 12 hours: 50% refund — the reserved time slot compensates the teacher";
f["کمتر از ۴ ساعت پیش از شروع: بدون بازگشت (جریمهٔ کامل — جبران رزرو وقت استاد؛ الگوی بازار italki/Verbling)"] = "Less than 4 hours before the start: no refund (full penalty — compensation for the teacher's reserved time; the italki/Verbling market pattern)";
f["لغو توسط استاد: در هر لحظه بازگشت کامل وجه به کاربر + اعلان."] = "Teacher cancellation: full refund to the learner at any moment + notification.";
f["رزرو در انتظار پرداخت: تا ۴۵ دقیقه فرصت پرداخت؛ صرف‌نظر = لغو فوری بدون هرگونه مبلغ."] = "Awaiting-payment booking: 45 minutes to complete payment; abandoning = instant cancellation with no charge at all.";
f["اختلاف و غیبت: از طریق رسیدگی ادمین و پاداش غیبت."] = "Disputes and no-shows: handled through admin review and absence compensation.";

/* ───────────  تلاوت انتظار فراخوان — صدای انتظار با قطعِ اختیاری  ─────────── */
f["تلاوت قرآن در انتظار پاسخ اساتید"] = "Quran recitation while awaiting teachers";
f["تا اعلام آمادگی نخستین استاد، آیه‌هایی از قرآن کریم پخش می‌شود"] = "Verses of the Holy Quran play until the first teacher accepts";
f["صدا قطع است؛ هر وقت بخواهید تلاوت را دوباره پخش کنید"] = "Sound is off; play the recitation again whenever you like";
f["قطع صدا"] = "Mute";
f["پخش تلاوت"] = "Play recitation";
f["قطع صدای تلاوت"] = "Stop the recitation";
f["پخش تلاوت قرآن"] = "Play the Quran recitation";

/* ───────────  ریل عمودی ویزارد  ─────────── */
f["مراحل ثبت فراخوان"] = "Dispatch call steps";

export default f;
