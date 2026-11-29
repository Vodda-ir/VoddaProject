/**
 * فرگمنت ترجمهٔ فارسی→انگلیسی برای چرخهٔ کامل جلسه (فاز ۱):
 * جابجایی جلسه، لغو پلکانی و بازگشت وجه، لغو استاد، اعتراض و رسیدگی،
 * نظرسنجی چندعاملی، گزارش تسویه استاد و امتیاز چندعاملی پروفایل —
 * کلید = متن فارسیِ دقیقِ داخل کد.
 */
const f: Record<string, string> = {};

/* ───────────  پیشنهاد جابجایی جلسه (SessionDetailScreen)  ─────────── */
f["پیشنهاد جابجایی جلسه"] = "Reschedule proposal";
f["پیشنهاد از سوی قرآن‌آموز"] = "Proposed by the learner";
f["پیشنهاد از سوی استاد"] = "Proposed by the teacher";
f["پس گرفتن پیشنهاد"] = "Withdraw proposal";
f["تأیید زمان جدید"] = "Accept the new time";
f["رد پیشنهاد"] = "Reject proposal";
f["شما این پیشنهاد را ثبت کرده‌اید؛ تا پاسخ طرف مقابل می‌توانید آن را پس بگیرید."] =
  "You sent this proposal; you can withdraw it until the other side responds.";
f["زمان جدید به‌محض تأیید قطعی می‌شود."] = "The new time becomes final once confirmed.";
f["جابجایی جلسه"] = "Reschedule session";
f["تاریخ جدید"] = "New date";
f["ساعت جدید"] = "New time";
f["طرف مقابل باید زمان جدید را تأیید کند؛ تا پیش از تأیید، جلسه سر وقت قبلی می‌ماند."] =
  "The other side must confirm the new time; until then the session keeps its original schedule.";
f["ارسال پیشنهاد"] = "Send proposal";
f["تاریخ و ساعت جدید را کامل انتخاب کنید."] = "Pick both a new date and time.";
f["پیش از شروع جلسه می‌توانید زمان را با قرآن‌آموز جابجا کنید یا جلسه را لغو کنید؛ در لغو، وجه به‌طور کامل بازمی‌گردد."] =
  "Before the session starts you can reschedule with the learner or cancel it; on cancel the amount is fully refunded.";

/* ───────────  لغو پلکانی و بازگشت وجه  ─────────── */
f["در حال محاسبهٔ بازگشت وجه…"] = "Calculating the refund…";
f["پیش‌نمایش بازگشت وجه"] = "Refund preview";
f["بازگشت وجه"] = "Refund";
f["بازگشت {n} درصدی"] = "{n}% refund";
f["مبلغ بازگشتی: {n} تومان"] = "Refund amount: {n} Toman";
f["در کمتر از ۴ ساعت پیش از شروع، کل مبلغ به استاد تعلق می‌گیرد"] =
  "With less than 4 hours before the start, the full amount goes to the teacher";
f["قرآن‌آموز به‌طور کامل بازگشت وجه می‌گیرد."] = "The learner receives a full refund.";

/* ───────────  اعتراض و رسیدگی (disputes)  ─────────── */
f["اعتراض و رسیدگی"] = "Disputes & resolution";
f["مشکل‌های گزارش‌شدهٔ این جلسه و پاسخ رسیدگی آن‌ها."] =
  "Reported problems for this session and how they were resolved.";
f["در حال دریافت اعتراض‌ها…"] = "Loading disputes…";
f["اگر در این جلسه به مشکلی خوردید، گزارش کنید تا بررسی شود."] =
  "If something went wrong in this session, report it so it gets reviewed.";
f["گزارش مشکل این جلسه"] = "Report a problem with this session";
f["نوع مشکل"] = "Problem type";
f["نوع مشکل را انتخاب کنید."] = "Pick the problem type.";
f["غیبت استاد"] = "Teacher no-show";
f["غیبت من"] = "I was absent";
f["کیفیت جلسه"] = "Session quality";
f["درخواست بازگشت وجه"] = "Refund request";
f["موضوع دیگر"] = "Other topic";
f["شرح مشکل"] = "Describe the problem";
f["چه اتفاقی افتاد؟ شرح کوتاهی بنویسید…"] = "What happened? Write a short description…";
f["حداقل ۵ نویسه لازم است؛ حداکثر ۱۰۰۰ نویسه."] = "At least 5 characters, at most 1000.";
f["شرح مشکل باید حداقل ۵ نویسه باشد."] = "The description must be at least 5 characters.";
f["شرح مشکل حداکثر ۱۰۰۰ نویسه است."] = "The description is limited to 1000 characters.";
f["ثبت اعتراض"] = "Submit dispute";
f["در انتظار بررسی"] = "Awaiting review";
f["در حال بررسی"] = "Under review";
f["حل شد"] = "Resolved";
f["رد شد"] = "Rejected";
f["پاسخ رسیدگی: {n}"] = "Resolution: {n}";
f["گزارش از سوی {n}"] = "Reported by {n}";
f["مبلغ بازگشتی"] = "Refunded amount";
f["کمک هزینه"] = "Compensation";
f["سهم استاد"] = "Teacher share";

/* ───────────  نظرسنجی چندعاملی (POST /reviews)  ─────────── */
f["امتیاز معیارهای جلسه"] = "Session factor ratings";
f["کیفیت آموزش"] = "Teaching quality";
f["رعایت وقت"] = "Punctuality";
f["تعامل و برخورد"] = "Interaction & manner";
f["معیارها: ۵ عالی · ۴ خوب · ۳ متوسط · ۲ ضعیف · ۱ ناکافی — امتیازها فقط از جلسات واقعی ثبت‌شده پذیرفته می‌شود"] =
  "Scale: 5 excellent · 4 good · 3 fair · 2 poor · 1 inadequate — ratings are only accepted from real held sessions";
f["برای ثبت امتیاز، هر سه معیار را انتخاب کنید."] = "Select all three factors to submit.";

/* ───────────  گزارش تسویه و شفافیت استاد (GET /teacher/settlement)  ─────────── */
f["گزارش تسویه و شفافیت"] = "Settlement & transparency report";
f["کارمزد وُدّا {n}٪"] = "Vodda commission {n}%";
f["این ماه"] = "This month";
f["درآمد ناخالص"] = "Gross income";
f["کارمزد"] = "Commission";
f["درآمد خالص"] = "Net income";
f["برداشت در انتظار"] = "Pending withdrawal";
f["({n} مورد)"] = "({n} items)";
f["بررسی درخواست برداشت تا {n} ساعت؛ واریز تا {m} روز کاری"] =
  "Withdrawal requests are reviewed within {n} hours; payouts arrive within {m} business days";

/* ───────────  امتیاز چندعاملی پروفایل استاد (rating_breakdown)  ─────────── */
f["امتیاز چندعاملی"] = "Multi-factor rating";
f["از ۵"] = "out of 5";
f["میانگین از {n} جلسهٔ امتیازدهی‌شده"] = "Average across {n} rated sessions";

/* ───────────  صف اختلاف جلسات ادمین (AdminDisputesSection)  ─────────── */
f["اختلاف جلسات"] = "Session disputes";
f["صف اعتراض‌های جلسات، رسیدگی و اعمال مالی"] = "Session dispute queue, review and money application";
f["اعتراض‌های این نما"] = "Disputes in this view";
f["در انتظار رسیدگی"] = "Awaiting resolution";
f["در انتظار رسیدگی (صفحه)"] = "Awaiting resolution (page)";
f["رسیدگی ← اعمال"] = "Review → apply";
f["اعتراضی در این وضعیت وجود ندارد"] = "No disputes in this status";
f["وقتی قرآن‌آموز یا استاد برای جلسه‌ای اعتراض ثبت کند، اینجا نمایش داده می‌شود."] =
  "When a learner or teacher files a dispute for a session, it appears here.";
f["اعتراض‌ها دریافت نشدند."] = "Failed to load disputes.";
f["غیبت قرآن‌آموز"] = "Learner no-show";
f["جزئیات اعتراض"] = "Dispute details";
f["شناسه اعتراض"] = "Dispute ID";
f["گزارش‌دهنده"] = "Reporter";
f["تاریخ گزارش"] = "Reported at";
f["قیمت جلسه"] = "Session price";
f["شرح اعتراض"] = "Dispute description";
f["پاسخ رسیدگی"] = "Resolution";
f["پاسخ نهایی رسیدگی را برای طرفین بنویسید…"] = "Write the final resolution for both sides…";
f["پاسخ رسیدگی را کامل بنویسید (حداقل ۳ نویسه)."] = "Write the resolution (at least 3 characters).";
f["تاریخ رسیدگی"] = "Resolved at";
f["بازگشت وجه به قرآن‌آموز (تومان)"] = "Refund to learner (Toman)";
f["پاداش دلجویی پلتفرم (تومان)"] = "Platform sympathy bonus (Toman)";
f["سهم استاد (تومان)"] = "Teacher share (Toman)";
f["الگوی غیبت استاد: بازگشت کامل + ۱۰٪ پاداش"] = "Teacher no-show preset: full refund + 10% bonus";
f["ثبت تأیید و اعمال"] = "Approve and apply";
f["رد ادعا"] = "Reject claim";
f["مبالغ دقیقاً همان چیزی هستند که به کیف پول‌ها اعمال می‌شود و در دفتر تراکنش ثبت می‌گردد."] =
  "The amounts are applied to the wallets exactly as entered and recorded in the transaction ledger.";
f["رسیدگی اعتراض ثبت نشد."] = "Failed to record the resolution.";
f["با تأیید، مبالغ واردشده دقیقاً به کیف پول‌ها اعمال می‌شود. ادامه می‌دهید؟"] =
  "On approval the entered amounts are applied to the wallets exactly as entered. Continue?";
f["با رد ادعا، هیچ مبلغی جابجا نمی‌شود. ادامه می‌دهید؟"] = "Rejecting the claim moves no money. Continue?";

export default f;
