# پرامپت جامع بازنویسی اپ وُدّا — نسخهٔ صفر تا صد

> این سند، «دستورِ بازسازی کامل» پلتفرم وُدّا است. هر آنچه در نسخهٔ فعلی تولید (vodda.ir / app.vodda.ir / api.vodda.ir / monafeseh.ir) کار می‌کند — از مدل داده تا آخرین جزئیات UX و زیرساخت — اینجا ثبت شده تا بازنویسی هیچ بخشی را از قلم نیندازد.
> ترتیب بخش‌ها: محصول ← معماری ← داده ← قواعد ← API ← تجربهٔ نقش‌ها ← فراخوان و مراسم ← مالی ← چالش و یادگیری ← پشتیبانی ← اعلان ← ربات بله ← ادمین ← طراحی ← i18n ← موبایل ← زیرساخت ← تله‌ها ← ترتیب اجرا.

---

## بخش ۰ — نقش و مأموریت تو

تو یک تیم کامل مهندسی و محصول هستی (معمار بک‌اند، فرانت‌اند، طراح UI، متخصص زیرساخت). مأموریت: ساخت پلتفرم **وُدّا** — پلتفرم آموزش و خدمات آنلاین قرآن کریم — از صفر، با همان قابلیت‌ها و همان کیفیت جزئیاتی که این سند شرح می‌دهد. هیچ بخشی را «فروکاست» نکن؛ اگر جایی این سند سکوت کرده، رفتار منطقی و هم‌خانوادهٔ با اسناد مشابه را انتخاب و مستند کن.

قواعد همیشگی:
- رابط کاربری فارسی، RTL، اعداد فارسی، تاریخ جلالی؛ متن انگلیسی به‌عنوان زبان دوم اختیاری.
- هیچ دکمهٔ مرده‌ای نباید وجود داشته باشد؛ هر تعامل باید نتیجهٔ مشخص، حالت لودینگ، حالت خطا و حالت خالی داشته باشد.
- طراحی موبایل‌محور است؛ هدف لمسی حداقل ۴۴px؛ footer/nav پایین در موبایل چسبان (sticky) است.
- امنیت: هر mutation سمت سرور اعتبارسنجی می‌شود؛ کلاینت هرگز مرجع اعتبار نیست.

---

## بخش ۱ — نمای کلی محصول

### ۱.۱ هویت
- نام: **وُدّا (Vodda)** — «پلتفرم آموزش و خدمات آنلاین قرآن کریم».
- دامنه‌ها: `vodda.ir` (وب عمومی/لندینگ)، `app.vodda.ir` (اپ یونیورسال)، `api.vodda.ir` (بک‌اند)، `monafeseh.ir` (اپ همراه «منافسه»).
- ربات رسمی بله: `ble.ir/voddabot`.

### ۱.۲ سه نقش
- **قرآن‌آموز (learner)**: جستجو و رزرو استاد، فراخوان، کیف پول، دوره‌ها، چالش‌ها، پروفایل یادگیری، مراسم.
- **استاد (teacher)**: پنل مدیریت جلسات/خدمات/ساعات کاری/کیف پول/برداشت، صندوق فراخوان‌ها، مراسم (قاری حضوری)، دوره‌ساز، داوری چالش.
- **ادمین (admin)**: پنل مدیریت سه‌گانه (وب، درون‌اپ، درون‌ربات) با رسیدگی مالی، اختلاف، تأییدها، بلاگ، چالش، گزارش عملیات.

نقش در JWT است؛ کاربر می‌تواند هم‌زمان قرآن‌آموز و استاد باشد و با «تغییر حساب» (بات‌شیت) بین دو فضا سوئیچ کند — بدون حساب جدا.

### ۱.۳ خطوط اصلی کسب‌وکار
1. **رزرو جلسهٔ آنلاین** (صوتی/متنی/تصویری) و حضوری از پروفایل استاد.
2. **فراخوان اساتید (dispatch)** — کاربر موضوع و زمان می‌دهد؛ فراخوان به همهٔ اساتیدِ واجد شرایط broadcast می‌شود؛ اولین استادِ پاسخگو منتخب می‌شود.
3. **مراسم حضوری (ceremony)** — ثبت فراخوان مراسم (تلاوت مجلسی، ختم، اذان، تواشیح…)، قاریان قیمت می‌دهند، ودیعهٔ ۵۰٪ از درگاه، تسویه پس از برگزاری.
4. **چالش‌های قرآنی** با امتیاز «اینستاقرآن» و داوری سه‌منبعی.
5. **دوره‌های درس‌به‌درس** با چک‌لیست پیشرفت + **آزمون تعیین‌سطح** + **کتابخانهٔ منابع**.
6. **ربات بله** به‌عنوان لایهٔ گزارش و اکشن (OTP، یادآور، پذیرش/رد درخواست، امتیازدهی، پنل مدیریت).
7. **پشتیبانی چت تیکتی** با کارشناس انسانی + **دستیار هوشمند AI**.
8. **بلاگ** و صفحات قانونی/شفافیت.

---

## بخش ۲ — معماری و پشتهٔ فناوری

### ۲.۱ مونوریپو
```
backend/      Go 1.25 (Gin + GORM) — پورت 3420
frontend/     Next.js 15 App Router (وب + اپ یونیورسال + BFF) — پورت 3421
frontend/native/  پوستهٔ Capacitor اندروید/iOS
ops/bale-bot/ ربات بله — Node.js خالص بدون وابستگی خارجی
ops/          nginx، wsssh، eitaa-bot، poster-service، بکاپ mysql
monafaseh/    اپ همراه (Next.js + Prisma/SQLite) — پورت 3423
bashar/       اپ خبری همراه — پورت 3424
```

### ۲.۲ بک‌اند (Go)
- لایه‌ها: `cmd/server` ← `internal/{config, domain, repository, usecase, delivery/http, platform, seed}`.
- DB پیش‌فرض **MySQL 8** (DSN utf8mb4، parseTime، retry اتصال ۳۰×۲s، pool 25/10)؛ **SQLite بدون CGO** برای dev/CI با `DB_DRIVER=sqlite`.
- AutoMigrate همهٔ entityها در هر استارت + seedهای idempotent.
- HTTP server با timeoutها و graceful shutdown؛ **تیکر پس‌زمینهٔ هر ۱ دقیقه**: انقضای فراخوان، مراسم، awaiting_payment، یادآورهای ربات، digest و گزارش هفتگی.
- خطاهای دامنه به‌صورت sentinel با مپ فارسی در لایهٔ HTTP (مثل ErrConflict→409، ErrInsufficient→402، ErrOTPCooldown→429).

### ۲.۳ فرانت‌اند (Next.js)
- فقط `next/react/react-dom` به‌عنوان وابستگی runtime؛ همهٔ کامپوننت‌ها دست‌ساز؛ state با hooks بومی؛ انیمیشن با CSS keyframes. (شادcn/TanStack/Zustand/Framer در این پروژه استفاده نمی‌شود — بازنویسی هم همین‌طور بماند مگر تصمیم صریح.)
- دو «اپ» در یک مونوریپو:
  - **وب عمومی** روی `/` (لندینگ، کاتالوگ، پروفایل عمومی استاد، بلاگ، faq، صفحات قانونی).
  - **اپ یونیورسال** مونت در `/app/[[...path]]` و روی ساب‌دامین `app.vodda.ir` از ریشهٔ `/` — روتر SPA اختصاصی (`useSyncExternalStore` روی popstate).
- **BFF**: مسیر `api/backend/[...path]` همهٔ ترافیک را پروکسی می‌کند؛ JWT فقط در کوکی HttpOnly `vodda_token` (۳۰ روز)؛ هدر Authorization مرورگر عمداً نادیده گرفته می‌شود.
- `PlatformRuntime` abstraction: `web.ts` (کوکی/credentials) و `native.ts` (Bearer از SecureStorage) — همان UI دو runtime دارد.

### ۲.۴ ربات بله
- Node.js خالص، سه حلقهٔ هم‌زمان: getUpdates (long-polling 25s)، کشش صف بک‌اند هر ۱۰s، محتوای کانال هر ۶۰s.
- state.json با نوشتن اتمی؛ rate-limit ارسال ۱۵ پیام/دقیقه برای هر چت.

---

## بخش ۳ — مدل داده (کامل، فیلدبه‌فیلد)

### ۳.۱ حساب‌ها
- **User**: ID, Name(120), Mobile(15, unique), Role(learner|teacher|admin), City(80), AvatarURL, Bio(500), Active(bool), Wallet(int64 تومان), IsSupportAgent(bool), Email*, GoogleID*, AuthProvider, timestamps.
- **Teacher**: UserID(unique), Field(60), Tag(60), Level(30), City(80), Bio(1000), Education(255), Certificates(CSV), ExperienceYears, Languages(CSV), IntroVideoURL, TeachingStyle(500), Skills(CSV), Price30/Price60, Female, Verified, Available(default true), InstantEnabled, InPersonAddress, FreeEnabled, Tier(""|"international"|"grade2"|"grade3"), Status(pending|approved|rejected), DispatchSeenAt*(heartbeat فراخوان), Rating, Reviews, Sessions, Followers.
- **Service** (خدمت استاد): TeacherID, OfficialServiceID*(عنوان فقط از کاتالوگ رسمی), Title, Duration(10..240 دقیقه), Price, Icon, Active, Mode(voice|text|video|in_person).
- **OfficialService** (کاتالوگ رسمی، seed ۴۰ آنلاین + ۸+ حضوری): Category, Title, Description, Icon, SortOrder, Active, Mode("online"|"in_person"), RequiresAudio(bool — مراسم حضوری بدون نمونهٔ صوت ممنوع), GroupCapable(bool — قابل اجرای گروهی).
- **Sample** (نمونهٔ صوت استاد): Title, Length, URL.
- **WorkTime**: Weekday(شنبه=۰؛ تبدیل `(GoWeekday+1)%7`)، FromTime/ToTime "HH:MM"، Active.
- **OTPCode**: Mobile, Code(دایجست HMAC-SHA256 با کلید JWTSecret روی `mobile:code`), ExpiresAt(2m), Consumed, CooldownResend(2m).
- **Notification**: UserID, Title, Body, Type(string دستهٔ بخش‌محور: disputes/withdrawals/support/teachers/services/finance/users/sessions/challenges/blog…), Read, CreatedAt. تولید اعلان ادمین با پیشوند «مدیریت:».

### ۳.۲ جلسات
- **Session**: LearnerID, TeacherID, ServiceID, Title(از خدمت), ScheduledAt, Duration, Price, Status, Note, RejectNote, Instant(bool), ViaDispatch(bool — تأیید خودکار), Mode(voice|text|video|in_person|"")، InPersonPlace("teacher"|"learner"), InPersonAddress(snapshot), TeacherSeenAt*, Rated(bool)، فیلدهای جابجایی (RescheduleNewAt/ProposedAt/ProposedBy: learner|teacher)، فیلدهای تماس بله (BaleCallKind voice|video, BaleCallStatus pending|accepted|rejected|canceled, BaleCallProposedBy, زمان‌ها).
- **SessionStatus ماشین وضعیت**: `awaiting_payment → pending → confirmed → done`؛ `pending/confirmed → canceled`؛ awaiting منقضی(۴۵ دقیقه) → canceled توسط sweep؛ instant pending بی‌پاسخ → canceled+refund.
- **SessionMessage**: SessionID, SenderID, Body(1000), Kind(text|audio|image), MediaURL (زیر `/uploads/session-media/`), DurationMS(≤600000).

### ۳.۳ نقد و بررسی — Review
SessionID(unique), TeacherID, LearnerID, Rating(1..5) + سه فاکتور الزامی: QualityScore, PunctualityScore, InteractionScore؛ Text(1000). ثبت اتمیک (review + Rated + بازمحاسبهٔ aggregate) در یک تراکنش؛ فقط جلسهٔ done و !Rated.

### ۳.۴ مالی
- **TxType**: charge, session(پرداخت جلسه), earning, withdrawal, commission, adjust. **Transaction**: UserID, Type, Title, Amount(علامت‌دار), RefID, CreatedAt — «دفتر» و منبع یگانهٔ حقیقت مالی.
- **Withdrawal**: TeacherID, UserID, Amount, Card(16 رقم) XOR Sheba("IR"+26 رقم), Status(pending→paid|rejected؛ rejected=بازگشت پول+ردیف TxCharge).
- **PaymentOrder** (درگاه سامان‌سپ): Gateway("saman"), OrderType(topup|booking|ceremony), RefID, ResNum(unique, قالب `VODDA-<unixBase36>-<6char>`), Token(رشتهٔ بانکی، json:"-"), Amount(تومان؛ به بانک ریال×۱۰), Status(pending→paid|failed), RefNum, TraceNo, CardPan, FailReason, ReturnPath(فقط مسیر نسبی `/app...`). پنجرهٔ پرداخت رزرو: ۴۵ دقیقه.

### ۳.۵ فراخوان (dispatch)
- **DispatchCall**: LearnerID, OfficialServiceID, TopicTitle, TopicIcon, Note(300), Flexible(«در اسرع وقت»), ScheduledAt*, Status(searching→matched|canceled|expired)، TTL=۱۲ دقیقه, MatchedTeacherID*, SessionID*, OfferCount.
- **DispatchOffer**: unique(CallID, TeacherID), Status(waiting→chosen|released|declined), snapshot خدمت (ServiceID/ServiceDur/ServicePrice), RespondedAt.
- **DispatchIgnore**: PK ترکیبی — «رد» یعنی دیگر در صندوق این استاد نمی‌آید.
- سقف مخاطبان broadcast: ۲۰۰ استاد؛ Flexible → فقط InstantEnabled ها.

### ۳.۶ مراسم حضوری (ceremony)
- **CeremonyCall**: OrganizerID, OfficialServiceID, Title, Icon, Note, ScheduledAt, City, VenueHint(255), GuestsCount, RecitersNeeded(1..10، فقط GroupCapable), BudgetMin/Max, Audience(both|brothers|sisters), Status(searching→assigned|completed|canceled|expired), Deadline(=min(مناسبت-۶h، now+72h) با کف now+2h), DepositRate(۵۰٪), OfferCount. ردیف Organizer هرگز serialize نمی‌شود (حریم مالی/موبایل قاری).
- **CeremonyOffer**: unique(CallID, TeacherID), Status(waiting→chosen|released|declined), Price(قیمت خود قاری), Message(300).
- **CeremonyBooking**: CallID, OfferID, ProviderID/ProviderUserID, OrganizerID, ServiceTitle, ScheduledAt, City, Venue, GuestsCount, Audience, Price, CommissionRate, CommissionAmount, DepositRate/DepositAmount(escrow), Status(deposit_pending→deposit_paid→settled|cancelled). venue/شماره‌ها فقط پس از deposit_paid باز می‌شوند؛ نام برگزارکننده فقط نام کوچک.
- **PresenceService** (خدمت حضوری استاد): TeacherID, OfficialServiceID, BasePrice, Duration, Cities(CSV), Note, Active. سقف ۱۲ خدمت به‌ازای هر قاری.
- ثابت‌ها: MinLead=2h، CancelFreeHours=48h، CancelHalfHours=24h، PriceMin=10k، PriceMax=100M، سقف ۳ فراخوان searching موازی، broadcast سقف ۵۰۰.

### ۳.۷ چالش‌ها و امتیاز
- **Challenge**: Title, Description, Mode(audio|description), AudioURL(زیر /uploads/challenge/), AudioTeacherName, Capacity(2..500 — رسیدن به ظرفیت=آغاز خودکار), DurationHours(1..720، پیش‌فرض ۷۲), VotingHours(1..336، پیش‌فرض ۴۸), WeightAudience/WeightJudges/WeightAdmin(مجموع=۱۰۰؛ پیش‌فرض ۴۰/۴۰/۲۰), Status(registration→active→judging→finished ± canceled با restore), BannerVisible, زمان‌ها, CreatedBy.
- **ChallengeParticipant**: unique(ChallengeID,UserID), Status(joined→submitted), Visibility(public|judges_only — در judging نادیده), SubmissionText(2000) XOR SubmissionAudioURL, AdminScore(0..100), شمارنده و امتیازهای رأی, Rank, PointsJoin(10)/PointsBonus.
- **ChallengeVote**: unique(ParticipantID, VoterID), IsJudge(رأی اساتید داور جدا شمرده می‌شود).
- **ContentReport**: دلایل unrelated/offensive/copyright/privacy/other؛ وضعیت pending→resolved|dismissed؛ یک گزارش pending به‌ازای هر (reporter, participant)؛ گزارش اثر خودی ممنوع.
- **PointBalance/PointLedger**: Balance و دفتر با BalanceAfter، Reason(challenge_join|challenge_join_refund|challenge_rank|admin_grant)، پاداش رتبه: ۱=۱۰۰، ۲=۷۰، ۳=۵۰، ۴=۳۰، ۵=۲۰.
- فرمول نتیجه: نرمال‌سازی هر منبع رأی به ۱۰۰ نسبت به بیشترین رأی؛ FinalScore = ترکیب وزنی audience/judge/adminScore؛ رتبهٔ رقابتی (امتیاز برابر=رتبهٔ برابر).

### ۳.۸ یادگیری، دوره، منابع
- **PlacementQuestion**: Skill(recitation|tajweed|memorization|comprehension), Difficulty(1..3), Prompt, Options(CSV چهارگزینه‌ای), Correct(json:"-") — ایندکس پاسخ درست هرگز به کلاینت نمی‌رود؛ تصحیح سمت سرور؛ سؤال بی‌پاسخ=غلط.
- **PlacementAttempt**: Score/Total/Percent, Level, SkillScores(JSON), Answers(JSON خصوصی). **RetakeWindow=۷ روز.**
- **LearningLevel(percent)**: ≥85 expert، ≥70 advanced، ≥55 intermediate، ≥40 elementary، وگرنه beginner.
- **LearnerLearningProfile**: UserID(unique), Level, LevelSource(placement|manual), Goals/Interests(CSV), WeeklyTargetMinutes.
- **Course/ CourseLesson/ CourseEnrollment**: TeacherID, Title, Description, Category, Level(beginner|intermediate|advanced), Published(فقط استاد تأییدشده), Price(فاز ۲=رایگان). Lesson: Title, DurationMinutes, SortOrder. Enrollment: unique(Course,Learner), ProgressTicks(CSV), CompletedAt(۱۰۰٪).
- **Resource**: Title, Description(600), Category(دستهٔ رسمی), Kind(link|video|audio|pdf), Level(all|…), URL, Tags(CSV), Featured, SortOrder, Published. limit پیش‌فرض ۶۰ سقف ۱۰۰.

### ۳.۹ پشتیبانی و عملیات
- **SupportMessage** (فرم عمومی): Name, Contact, Message, Status(new|resolved).
- **SupportTicket**: UserID, Subject, Status(open⇄pending⇄answered→closed), AssignedTo*, LastMessageAt, UnreadUser, UnreadStaff.
- **SupportChatMessage**: TicketID, SenderID/SenderName/SenderSide(user|staff), Kind(text|audio|image), Body, AttachmentURL/Mime, DurationMS.
- **AdminAuditLog**: ActorID, Action, TargetType, TargetID, RequestID, Metadata — ردیف خودکار پس از هر mutation ادمین.
- **Setting**: PK=Key(60), Value(500).

### ۳.۱۰ اختلاف جلسه (SessionDispute)
- دلایل: teacher_absent, learner_absent, quality_issue, refund_request, other.
- وضعیت: open→in_review→resolved|rejected. هر جلسه حداکثر یک اختلاف فعال؛ روی awaiting_payment ممنوع.
- فیلدها: OpenedBy/OpenedByRole(learner|teacher), Reason, Description(5..1000), Resolution(3..1000), RefundAmount, Compensation(پاداش دلجویی), TeacherShare, HandledBy*.
- قاعدهٔ طلایی: **پول فقط از AdminAdjustWallet اتمیک با ردیف دفتر جابه‌جا می‌شود؛ هیچ انتقال ضمنی پول وجود ندارد.**

### ۳.۱۱ ربات
- **BotLink**: UserID, Provider("bale"), ChatID — unique(Provider,ChatID), Phone(json:"-"), Prefs(JSON map[دسته]bool: sessions/financial/dispatch/support/otp), Status(active⇄revoked), LinkedAt, RevokedAt. لینک مجدد → revoke قبلی (تاریخچهٔ auditable).
- **BotOutbox**: Provider, ChatID, Kind, Text, Data(JSON فشرده کارت), DedupKey*(unique — NULL=بدون idempotency), Status(pending→sent|failed).
- **Kinds**: otp, login_alert, session_reminder, notification, link_welcome, session_request, session_decided, session_done, payment, wallet, settlement, dispatch, ceremony, support, vc_fallback, daily_digest, weekly_report, bale_call, bale_call_contact, dispute, admin_notice.
- **قرارداد Data**: `{t:عنوان, i:ایموجی, r:[[برچسب,مقدار]…], f:فوتر, b:[{l,cb|u|s}], contact:{Name,Phone}}`؛ cb=کال‌بک (کلمپ ۶۴)، u=URL، s=پرش بخش (`ev:<base64url>`).

### ۳.۱۲ بلاگ
- **Post**: Slug(unique), Title, Excerpt, **Content متن ساده** (خط خالی=پاراگراف، `## `=تیتر، `- `=لیست), CoverURL, Category, Status(draft|published), AuthorID, ReadMinutes, Views, PublishedAt.

---

## بخش ۴ — پیکربندی و متغیرهای محیطی (بک‌اند)

| متغیر | پیش‌فرض | نکته |
|---|---|---|
| APP_ENV / APP_TIMEZONE | development / Asia/Tehran | prod: validate سخت‌گیرانه |
| SERVER_HOST/PORT | 0.0.0.0 / 3420 | |
| FRONTEND_BASE_URL | localhost:3421 | مبنای CORS/callback/redirect |
| CORS_ALLOWED_ORIGINS | — | prod الزامی؛ capacitor://localhost مجاز |
| DB_DRIVER | mysql | sqlite → فایل |
| DB_HOST/PORT/USER/PASSWORD/NAME | 127.0.0.1/3306/root/…/vodda | retry ۳۰×۲s |
| JWT_SECRET | — | prod ≥۳۲ کاراکتر؛ **کلید دایجست OTP هم هست** |
| TOKEN_EXPIRATION | 720h | |
| BOT_API_SECRET | خالی=سطح /bot کاملاً 503 | هدر X-Bot-Secret، مقایسهٔ ثابت‌زمانی |
| BOT_BALE_USERNAME | voddabot | deep link `ble.ir/<user>` |
| OTP_EXPIRATION / OTP_RESEND_COOLDOWN | 2m / 2m | |
| SMS_PROVIDER | sms.ir | faraz/ippanel هم؛ بدون credential→logStub؛ retry×۳ |
| OTP_TEST_BYPASS_ENABLED/CODE/MOBILE | false/33365/- | در prod باید false |
| AUTO_SEED / DEV_WALLET_CHARGE_ENABLED | false / false | prod ممنوع |
| SAMAN_TERMINAL_ID / SAMAN_BASE_URL | — / sep.shaparak.ir | مسیر فعال سامان؛ ZARINPAL فقط کانفیگ |
| GOOGLE_OAUTH_* | خالی=خاموش | redirect به api.vodda.ir/callback |
| BBB_API_URL / BBB_SHARED_SECRET | fallback کد | اولویت: پنل ادمین > env > fallback |
| PLATFORM_COMMISSION_PERCENT | 15 | |
| REFUND_FULL_HOURS / REFUND_HALF_HOURS | 12 / 4 | پله‌های لغو |
| NOSHOW_COMPENSATION_PERCENT | 10 | پاداش دلجویی غیبت استاد |
| WITHDRAWAL_REVIEW_HOURS / SETTLEMENT_MAX_DAYS | 48 / 7 | شفافیت تسویه |

دو ادمین الزامی با seed همیشه (idempotent): `09136336002`, `09105912852`.

---

## بخش ۵ — API کامل (پایه `/api/v1`)

پاکت استاندارد: `{"data":…}` یا `{"error":"پیام فارسی"}`؛ لیست‌ها با total.

### ۵.۱ عمومی (بدون auth، با rate limit)
- `GET /health` (`{status,service,db,redis:"not-configured",signaling,uptime}`)، `GET /live`، `GET /ready`، `StaticFS /uploads`.
- `POST /auth/request-otp` (5/10min/IP)، `POST /auth/verify-otp` (10/10min) → `{token,user,need_profile}` — ساخت خودکار learner؛ ارقام فارسی/+98 نرمال می‌شوند.
- `GET /auth/google/status`، `GET /auth/google?next=`، `GET /auth/google/callback` (کوکی‌های HttpOnly روی دامنهٔ والد).
- `GET /teachers` (q/field/city/female/official_service_id/pagination) — `GET /teachers/:id` (نظرات + rating_breakdown + stats) — `GET /teachers/:id/work-times` — `GET /teachers/:id/availability`.
- `GET /courses`، `GET /courses/:id`، `GET /resources`، `GET /blog/posts[/:slug]`، `POST /support/messages`، `GET /settings`، `GET /catalog/services`، `GET /catalog/free`، `GET /platform/economics` (اعداد شفافیت مالی عمومی)، `GET /presence/providers[/:id]`.
- `POST|GET /payments/saman/callback` (کانال بانک؛ بدون session).
- `GET /api/v1/live/ws?session=&ticket=&after=` (WebSocket کلاس زنده با تیکت).

### ۵.۲ احرازشده (JWT + بررسی زندهٔ DB؛ 240/min)
- پروفایل: `GET|PUT /me` (آواتار multipart 5MB با تشخیص تصویر خالی)، `GET /me/analytics?days=`، `POST /me/become-teacher`.
- یادگیری: `GET|POST /me/placement`، `GET|PUT /me/learning-profile`، `GET /me/points`.
- دوره‌ها: `GET /me/enrollments`، `POST|DELETE /courses/:id/enroll`، `PUT /courses/:id/enrollments/progress`.
- اعلان‌ها: `GET /notifications`، `POST /notifications/:id/read`.
- جلسات: `POST /sessions` (wallet|gateway|free)، `GET /sessions`، `POST /sessions/:id/pay|cancel|abandon`، `GET /sessions/:id`، `GET|POST /sessions/:id/messages` (JSON یا multipart)، `POST /sessions/:id/announce` (زنگ آماده‌باش)، `GET /sessions/:id/refund-preview`.
- جابجایی: `POST /sessions/:id/reschedule[/respond|/withdraw]`.
- تماس بله: `POST /sessions/:id/bale-call`، `…/answer`، `…/withdraw`، `GET /sessions/:id/bale-call`.
- اختلاف: `POST /sessions/:id/dispute`، `GET /sessions/:id/disputes`، `GET /disputes`.
- نقد: `POST /reviews {session_id, rating, quality/punctuality/interaction, text}`.
- کیف پول: `GET /wallet/transactions`، `POST /wallet/charge` (فقط dev)، `POST /wallet/topup`، `GET /wallet/topups`.
- کلاس زندهٔ داخلی: `POST /live/ticket`، `GET /live/events` (long-poll 18s)، `POST /live/signal`.
- BBB: `GET /bbb/sessions/:id/join` (teacher→MODERATOR، learner→VIEWER، record=false)، `…/status`، `POST …/end`.
- فراخوان: `POST /dispatch/calls`، `GET /dispatch/calls/current`، `POST /dispatch/calls/:id/choose {offer_id, payment_method, return_path}`، `…/decline`، `…/cancel`.
- مراسم: `POST /ceremony/calls`، `GET /ceremony/calls[/:id]`، `POST /ceremony/calls/:id/choose|cancel`، `POST /ceremony/bookings/direct`، `GET /ceremony/bookings[/:id]`، `POST /ceremony/bookings/:id/pay|confirm|cancel`.
- چالش‌ها: `GET /challenges[?banner]`، `GET /challenges/:id`، `POST /challenges/:id/join`، `POST /challenges/:id/submission` (صوت 5MB)، `PUT …/submission/visibility`، `POST …/submissions/:pid/report`، `POST /challenges/:id/vote`، `GET /challenges/:id/results`.
- پشتیبانی کاربر: `POST|GET /support/tickets`، `GET /support/tickets/:id`، `POST …/messages`، `POST …/close`، `GET /support/chat/unread`، `POST /support/chat/upload`.

### ۵.۳ کارشناس پشتیبانی (`/support-staff/*` — ادمین یا IsSupportAgent)
`GET /tickets[/:id]`، `POST /tickets/:id/messages|assign|status`، `GET /unread`، `POST /upload`.

### ۵.۴ ربات (`/bot/*` — هدر X-Bot-Secret؛ بدون secret همه 503؛ 600/min)
- `POST /bot/link|unlink`، `GET /bot/lookup/:chatID`، `GET /bot/events?cursor=&limit=`، `POST /bot/events/ack {ids,success}`، `POST /bot/session` (JWT ۹ دقیقه‌ای کاربر چت)، `GET /bot/digest/:chatID`، `POST /bot/link-token`، `GET|POST /bot/prefs`، `POST /bot/mini-session`، `POST /bot/vc-token`، `GET /bot/vc-context/:token`، `POST /bot/bale-call/propose|answer|withdraw`، `GET /bot/admin-summary/:chatID`.
- سمت اپ: `GET /bot/my-link`، `POST /bot/deep-link` (`ble.ir/voddabot?start=LNK-<token>`)، `POST /bot/vc-link` (VC-)، `POST /bot/mini-link`؛ عمومی: `POST /bot/mini-auth {token}→JWT`.
- توکن‌های scoped JWT: `LNK-` (scope botlink, TTL 15m)، `VC-` (scope botvc, ref "sessionID:userID", TTL 20m)، `botmini` (TTL 15m).

### ۵.۵ استاد (`RequireRole(teacher,admin)`)
- `GET|PUT /teacher/me`؛ خدمات: `POST /teacher/services`، `PUT|DELETE /teacher/services/:id`؛ `GET /teacher/online-services`، `PUT /teacher/online-services/:mode` (هر mode قیمت/مدت/active مستقل؛ in_person با نشانی).
- ساعات کاری: `PUT /teacher/work-times` (جایگزینی کامل + اعتبارسنجی تداخل).
- جلسات: `GET /teacher/sessions` (unseen tracking)، `GET /teacher/sessions/unseen-count`، `POST …/mark-seen`، `POST /teacher/sessions/:id/accept|reject|complete|cancel`.
- مالی: `GET /teacher/reviews`، `POST /teacher/withdrawals`، `GET /teacher/withdrawals`، `GET /teacher/settlement` (گزارش شفافیت: Gross/Commission/Net/Adjust + ثابت‌ها).
- فراخوان: `GET /teacher/dispatch/inbox` (poll=heartbeat حضور؛ DispatchSeenAt هر ≥۳۰s تازه می‌شود، freshness 2min)، `POST /teacher/dispatch/calls/:id/accept|reject`، `POST /teacher/dispatch/offers/:id/withdraw`.
- مراسم: `GET /teacher/ceremony/inbox`، `POST /teacher/ceremony/calls/:id/accept {price?,message}` (RequiresAudio بدون Sample → خطا)، `POST …/offers/:id/withdraw`؛ خدمات حضوری: `GET|POST /teacher/presence-services`، `PUT|DELETE …/:id` (سقف ۱۲).
- دوره‌ها: `GET|POST /t/courses`، `PUT|DELETE /t/courses/:id`، `GET /t/courses/:id/enrollments`.

### ۵.۶ ادمین (`RequireRole(admin)` + AuditAdminMutations + 180/min)
- `GET /admin/dashboard`، `GET /admin/analytics?days=` (سری‌های زمانی: new_users/new_teachers/sessions_created/done/charge/commission)، `GET /admin/summary` (PendingTeachers/PendingServices/PendingWithdrawals/OpenDisputes/OpenTickets/StaffUnread/NewSupport/Total — منبع یگانهٔ بج‌ها در اپ و ربات).
- کاربران: `GET /admin/users[/:id]`، `POST …/notify`، `PATCH …/active`، `PATCH …/role` (تغییر نقش خودش ممنوع)، `POST …/wallet-adjust {amount, reason}`.
- اساتید: `GET /admin/teachers`، `POST …/review {approve}`، `PATCH …/settings {verified?, tier?}`.
- جلسات/نظرات: `GET /admin/sessions?status=`، `GET /admin/reviews`، `DELETE /admin/reviews/:id` (بازگشایی جلسه برای نمرهٔ مجدد + ترمیم aggregate اتمیک).
- برداشت: `GET /admin/withdrawals`، `POST …/:id/process {paid}`.
- اختلاف: `GET /admin/disputes?status=` (شامل presets غیبت استاد)، `POST …/:id/resolve {resolution, refund_amount, compensation, teacher_share, reject}`.
- خدمات: `GET /admin/services`، `PUT …/:id/approve|reject`.
- بلاگ: CRUD کامل + `POST /admin/blog-upload` + `GET /admin/post-stats`.
- چالش‌ها: `GET|POST /admin/challenges`، `POST /admin/challenge-upload`، `GET|PUT|DELETE …/:id`، `PUT …/banner`، `POST …/cancel|restore|start|judging|publish`، `PUT …/participants/:pid/score|visibility`؛ `GET /admin/content-reports`، `POST …/:id/resolve`.
- پشتیبانی: `GET /admin/support/messages`، `PATCH …/:id/resolve`، `GET|POST /admin/support/agents`، `DELETE …/:id`.
- `GET /admin/audit-logs`؛ `GET|PUT /admin/settings` (whitelist؛ secrets با ماسک `••••••••`).

### ۵.۷ Middleware و rate limit ها
زنجیرهٔ global: RequestID → SecurityHeaders (CSP سخت‌گیرانه + HSTS) → AccessLogger JSON → Recovery → BodyLimit(6MB) → ValidateRouteID → CORS. Rate limit درون‌پروسه‌ای با هدرهای X-RateLimit: public 120/min، authed 240/min، admin 180/min، bot 600/min، financial 30/min، dispatch 90/min، support-form 5/h و… Audit خودکار همهٔ mutationهای /admin.

---

## بخش ۶ — قواعد تجاری حیاتی (machine-readable)

1. **رزرو جلسه**: استاد باید approved+verified+available؛ instant نیاز به InstantEnabled؛ self-booking ممنوع؛ خدمت active با مدت ۱۰..۲۴۰؛ قیمت صفر فقط با FreeEnabled؛ عادی: بازهٔ +5min تا +6ماه؛ instant: از -1min تا +15min؛ قالب هفتگی work-time (شنبه=۰، tz تهران) و عدم تداخل دوطرفه (pending/confirmed/awaitingPayment).
2. **سه مسیر پرداخت**: wallet (CreateFundedSession اتمیک) / gateway (awaiting_payment + توکن سامان؛ شکست→لغو رزرو) / رایگان (بدون پول). پنجرهٔ awaiting=۴۵ دقیقه.
3. **تأیید/رد استاد**: pending→confirmed؛ رد → بازگشت کامل اتمیک + اعلان. complete فقط پس از شروع؛ کارمزد ۱۵٪؛ earning+commission اتمیک؛ کارت «جلسه انجام شد» با دکمهٔ امتیاز `fb:<id>` به learner و کارت تسویه به استاد.
4. **لغو پله‌ای learner** (پیش‌نمایش از refund-preview): `free`/≥۱۲h → بازگشت ۱۰۰٪؛ ۴..۱۲h → ۵۰٪ به learner + سهم رزرو به استاد منهای کارمزد؛ <۴h → کل مبلغ منهای کارمزد به استاد؛ استاد همیشه بازگشت کامل.
5. **جابجایی دوطرفه**: حداکثر یک پیشنهاد فعال؛ زمان جدید ≥now+30min بدون تداخل؛ فقط طرف مقابل پاسخ می‌دهد؛ پیشنهاددهنده می‌تواند پس بگیرد؛ با لغو جلسه پیشنهادها پاک می‌شوند.
6. **فراخوان**: یک searching به‌ازای هر learner؛ TTL ۱۲ دقیقه؛ اولین accept برنده (unique index)؛ choose اتمیک (ClaimCallForMatch) — دو تپ/دو دستگاه ایمن؛ زمان instant = now+2min (لغزش به +6min اگر نزدیک)؛ Book با ViaDispatch=true و SkipWorkTimeCheck؛ شکست Book → unclaim؛ بقیهٔ waiting → released با اعلان.
7. **مراسم**: ودیعه ۵۰٪ escrow؛ confirm پس از زمان برگزاری → payout=Price−Commission؛ لغو قاری=بازگشت کامل ودیعه؛ لغو organizer: ≥۴۸h کامل، ۲۴..۴۸h نصف، <۲۴h صفر (سهم قاری).
8. **درگاه سامان**: توکن با POST به OnlinePG (هرگز در URL)؛ callback با token echo match + terminal/amount guard + replay idempotent + VerifyTransaction fail-closed (ResultCode 0/2)؛ تسویه‌های اتمیک؛ redirect همیشه به فرانت `?payment=success|failed|verify&ref=`.
9. **برداشت**: کارت ۱۶رقم XOR شبا؛ کسر اتمیک از کیف + ردیف دفتر؛ رد ادمین → بازگشت پول.
10. **OTP**: کد ۵رقمی، HMAC ذخیره، مصرف یک‌بارمصرف، silent success در cooldown، bypass فقط توسعه؛ SMS با retry×۳.
11. **weekday وُدّا: شنبه=۰**؛ اعداد فارسی (`toFaDigits`)، جداکنندهٔ هزارگان «٬»، تاریخ جلالی.

---

## بخش ۷ — تجربهٔ سه نقش (اپ یونیورسال)

### ۷.۱ پوسته
- قاب max-600px وسط با هالهٔ نئونی سبز؛ پس‌زمینهٔ radial زیتونی/شن؛ `100dvh` و safe-area-inset همه‌جا.
- **نوار ناوبری چسبان پایین** شیشه‌ای با بریدگی نیم‌دایره؛ تب فعال زیتونی + نقطهٔ طلایی درخشان زیر آیکون.
  - قرآن‌آموز (RTL): خانه، جستجو، **دکمهٔ مرکزی CTA فراخوان** (megaphone، دایرهٔ ۵۴px گرادیان hero/goldRich → `/call`)، جلسات، پروفایل.
  - استاد: خانه، درخواست‌ها، جلسات، کیف پول، پروفایل؛ **بج قرمز روی «جلسات»** = unseen count با polling ۱۵s.
- هدر صفحات غیرتبی: دکمهٔ بازگشت گرد + عنوان + زیرنویس. ToastHost جهانی؛ SupportChat شناور برای هر دو نقش؛ CallAlertBar.
- گارد مسیرها: teacherRoutes فقط teacher|admin؛ `defaultRouteForUser`: teacher→`/t`، بقیه→`/`؛ گارد needProfile → `/profile/edit`.

### ۷.۲ ورود و پروفایل
- **LaunchScreen** (لوگو + شعار) → restore نشست (با تأخیر ۴۵۰ms، تفکیک خطای restore از logout، گارد با history.replaceState).
- **LoginScreen**: موبایل `^09\d{9}$`؛ کد ۵رقمی با ۵ خانهٔ نمایشی و auto-focus؛ کول‌داون ۹۰ثانیه‌ای با شمارش mm:ss؛ «تغییر شماره»؛ خطا با آیکون shield؛ **ورود با گوگل** فقط وقتی feature flag روشن است؛ سوئیچ fa/en؛ نوار اعتماد سه‌ستونه.
- **ProfileCompletionScreen**: آواتار با progress واقعی XHR، نام (≥۲ حرف — تنها فیلد الزامی)، موبایل (chip «قابل تغییر نیست»)، شهر، درباره.
- **RoleModeSheet**: «تغییر حساب» — کارت «حساب قرآن‌آموز» و «حساب استاد» + لینک «مدیریت سامانه» برای ادمین.

### ۷.۳ خانهٔ قرآن‌آموز (ترتیب دقیق از بالا)
1. هدر: چیپ شهر (Picker با GPS + Haversine روی ۱۲ شهر آفلاین) + آواتار + «سلام · روز جلالی · {نام} جان» + زنگ اعلان‌ها.
2. بنر نئونی «یادگیری قرآن در سه گام» → `/start`.
3. ریل استوری‌ها (اگر فلگ روشن).
4. بنر نئونی چالش‌ها (فقط وقتی چالشِ بنردار فعال وجود دارد).
5. شبکهٔ شش‌گانهٔ دسته‌بندی.
6. کروسل «پیشنهاد وُدّا» (ادغام برترین+recommended بدون تکرار).
7. بنر تبلیغاتی منافسه → monafeseh.ir.
8. «خدمات پرکاربرد» (۸ کارت).
9. بنر اینستا قرآن.
10. کروسل «اساتید بانو» (خانم‌ها، پالت رز، اولویت درجه۱/هم‌شهری).
11. «خدمات رایگان» (کارت نمایشی بزرگ «هدیهٔ وُدّا»).
12. بنر ربات بله (پایان‌بخش).

### ۷.۴ مسیرهای اپ یونیورسال
- قرآن‌آموز: `/`(خانه), `/login`, `/search`, `/start`, `/category`, `/sessions`, `/wallet`, `/profile`, `/profile/edit`, `/dispatch`, `/free-services`, `/call`, `/ceremony/new`, `/ceremony/calls`, `/challenges`, `/placement`, `/learning`, `/courses`, `/resources`, `/presence`.
- استاد: `/t`, `/t/requests`, `/t/sessions`, `/t/services`, `/t/work-times`, `/t/wallet`, `/t/withdraw`, `/t/profile`, `/t/reviews`, `/t/dispatch`, `/t/ceremony`, `/t/presence`, `/t/courses`.
- ادمین: `/a`.
- داینامیک: `/teacher/:id`, `/book/:id`, `/service/:id`, `/session/:id`, `/ceremony/calls/:id`, `/ceremony/bookings/:id`, `/presence/:id`, `/challenge/:id`, `/course/:id`.

### ۷.۵ جستجو و کشف
- دو تب «اساتید/خدمات»؛ placeholder خدمت: «نام خدمت؛ مثلاً تجوید، حفظ، ختم قرآن…»؛ سوییچ «فقط خدمات رایگان»؛ فیلتر شهر/دسته؛ کش سمت کلاینت.
- **StartWizardScreen** سه‌گامی: هدف («یاد می‌خواهم قرآن» یا «می‌خواهم تدریس کنم») → دسته → موضوع → هدایت به خدمت یا ثبت‌نام استاد.
- کارت استاد دو variant: تیک تأیید، «🏆 درجهٔ ۱»، ردیف آمار «نظر/جلسه/دنبال‌کننده/سال سابقه»، بج‌های «پذیرای رزرو همین‌لحظه» و «خدمات رایگان»؛ مهر درجه: بین‌المللی تیک آبی `#1DA1F2`، کشوری سبز `#22C55E`، استانی قرمز `#EF4444`.
- پروفایل عمومی استاد: وضعیت آنلاین/آفلاین، «جلسهٔ فوری — همین حالا»، امتیاز چندعاملی، دنبال‌کردن، «دربارهٔ استاد»، معرفی ویدئویی، خدمات با «تومان/رایگان/حضوری».

### ۷.۶ رزرو مستقیم (`/book/:id`)
- Sheet ویزارد «مرحلهٔ n از m»: خدمت → نوع (فوری با «زمان آغاز دو دقیقهٔ بعد» / زمان‌دار) → روش برگزاری (هر روش قیمت/مدت مستقل: صوتی/متنی/تصویری) → تقویم اسلات‌های آزاد → خلاصه → دکمهٔ شرطی («ثبت درخواست جلسهٔ رایگان» / «پرداخت و ثبت رزرو» / «ارسال درخواست جلسهٔ فوری»).
- ویزارد حضوری: «در محل استاد/در محل شما» + نشانی دقیق → زمان → خلاصه → ثبت.
- خطاهای race با پیام دوست‌دوست‌دار («این زمان همین حالا رزرو شده است…»، «نمی‌توانید استاد خودتان را رزرو کنید…»).

### ۷.۷ جزئیات جلسه (`/session/:id`) — نقش‌آگاه
- بج وضعیت، «جلسهٔ فوری»، شمارش معکوس شروع («شروع کلاس تا n دقیقه دیگر»)، «شمارهٔ شما هرگز نمایش داده نمی‌شود»، مبلغ، شناسه.
- چت هماهنگی (متن/صوت/تصویر با progress)، «اعلام آماده‌باش» (زنگ تماس طرف مقابل)، پیشنهاد جابجایی (پیشنهاد/پس‌گرفتن/رد/تأیید)، **برگزاری در بله** (پیشنهاد صوتی/تصویری، polling وضعیت، دریافت کارت مخاطب به چت ربات با VC-)، کلاس BBB (joinUrl امضاشده؛ LiveRoom داخلی WebRTC پشت feature flag خاموش)، لغو پلکانی با پیش‌نمایش، اعتراض (dispute) با پنج دلیل.
- لیست جلسات: تب پیش‌رو/گذشته، StatusPill، بج طلایی «فوری»، «تکمیل پرداخت» برای awaiting، دیالوگ لغو، مودال امتیاز با **سه معیار ستاره‌ای الزامی**.

---

## بخش ۸ — فراخوان اساتید (قلب محصول)

### ۸.۱ ویزارد کاربر (سه گام با VerticalStepRail)
1. «موضوع» — کاتالوگ رسمی (کش ۵ دقیقه‌ای؛ خدمات حضوری حذف می‌شوند)؛ خطای «هنوز استادی این موضوع را تدریس نمی‌کند…».
2. «زمان» — «جلسهٔ فوری — همین حالا» با سوییچ flexible یا روز/ساعت با پیشوند «امروز/فردا»؛ اعتبارسنجی «حداقل ۱۵ دقیقه در آینده».
3. «ثبت» — نوت ۳۰۰ کاراکتری.

### ۸.۲ صفحهٔ انتظار (searching)
- کارت گرادیان deep با **پالس رادار**، شمارش معکوس مهلت (۱۲ دقیقه)، متن «درخواست شما بین همهٔ اساتید این موضوع پخش شد…».
- **کارت «تلاوت قرآن در انتظار پاسخ اساتید»**: پخش حلقه‌ای `/audio/quran-waiting.mp3`؛ انتخاب در `localStorage` کلید `vodda:dispatch-waiting:recite` (پیش‌فرض پخش)؛ تلاش autoplay با fallback به دکمهٔ «پخش تلاوت/قطع صدا»؛ ادامه پس از بازگشت از پس‌زمینه مگر کاربر قطع کرده؛ اکولایزر چهارنواره + هالهٔ درخشان + رعایت prefers-reduced-motion.
- بخش «استادهای آماده» با نشان «زنده» و فهرست زندهٔ نامزدها (پروفایل کامل: tier/rating/…)؛ بنر طلایی «همهٔ پاسخ‌های این فراخوان رایگان هستند…»؛ انتخاب روش پرداخت (سامان/کیف پول/رایگان)؛ «لغو فراخوان» + دیالوگ قوانین لغو.
- حالت matched: «جلسهٔ شما رزرو شد» + پیگیری در جلسات. حالت awaiting_payment: پنجرهٔ ۴۵ دقیقه با «پرداخت دوباره» و «صرف‌نظر».

### ۸.۳ سمت استاد
- «فراخوان‌های زنده / اولین استادی که بپذیرد، دیده می‌شود»؛ شمار «فراخوان باز»؛ «⏳ n پاسخ فعال دارید»؛ «🔔 فراخوان تازه رسید!»؛ کارت‌ها با «🤝 می‌پذیرم — اعلام آمادگی» و «رد» (→ ignore)؛ «انصراف از فراخوان»؛ پیام «🎉 کاربر شما را انتخاب کرد!».
- صندوق inbox با poll ۱۵s + refresh روی visibilitychange؛ همان UI با تب مراسم برای `/t/ceremony`.

---

## بخش ۹ — مراسم حضوری

- **هاب `/call`**: دو کارت ورودی — «فراخوان آنلاین» و «مراسم حضوری» با نشان‌های «پاسخ زنده» و «ودیعهٔ امن».
- **ثبت فراخوان مراسم**: موضوع (خدمات حضوری رسمی)، تاریخ/ساعت **جلالی**، تعداد مهمانان (+/−)، تعداد قاریان موردنیاز (فقط GroupCapable)، شهر/آدرس (GPS autofill)، audience (عمومی/برادران/خواهران)، بودجه.
- **صندوق قاری**: کارت با «مهمان/قاری»، «خدمات شما ✓»، «🤝 پذیرش این مراسم» با پیشنهاد قیمت (پیش‌فرض BasePrice) و پیام؛ RequiresAudio بدون نمونهٔ صوت → رد با راهنما.
- **قرارداد و ودیعه**: انتخاب قاری → booking با snapshot قیمت/کارمزد/ودیعه ۵۰٪ → پرداخت (کیف پول اتمیک یا درگاه) → `deposit_paid` → unlock venue/شماره‌ها → پس از برگزاری، organizer تأیید می‌کند → settled با payout به کیف قاری.
- **قاریان حضوری (کاتالوگ عمومی)**: فیلتر شهر/خدمت، «نمونهٔ صوتی»، «از {price}»، «{n} مراسم»، رزرو مستقیم بدون رقابت.

---

## بخش ۱۰ — کیف پول و پرداخت

- **کیف پول کاربر**: «شارژ کیف پول» با مبالغ پیش‌فرض + مبلغ دلخواه (۱۰k..۱۰۰M تومان) → «پرداخت با درگاه بانکی» با حالت «در حال انتقال به درگاه…»؛ تراکنش‌ها با کارت‌های نوع‌دار؛ **PaymentResultBanner** خواندن `?payment=&ref=` از URL بازگشت با «شمارهٔ پیگیری بانک».
- **کیف پول استاد**: «موجودی قابل برداشت»، «درآمد کل/تراکنش‌ها/کارمزد وُدّا ۱۵٪»، «گزارش تسویه و شفافیت»، «برداشت در انتظار (n)»، «بررسی درخواست برداشت تا ۴۸ ساعت؛ واریز تا ۷ روز کاری».
- **برداشت**: مبلغ + کارت یا شبا؛ «درخواست برداشت {n} تومان ثبت شد و تا تعیین وضعیت از موجودی رزرو می‌شود.»
- قرارداد لندینگ‌ها: `APP_LANDING_SESSIONS=/app/sessions`، `APP_LANDING_WALLET=/app/wallet`، `ceremonyBookingLanding(id)` — return_path فقط نسبی زیر `/app`.

---

## بخش ۱۱ — چالش‌های قرآنی و امتیاز اینستاقرآن

- لیست: وضعیت «مسابقهٔ فعال/آمادهٔ آغاز»، مهلت‌ها جلالی، «پاداش ثبت‌نام · ۱۰ امتیاز اینستاقرآن»، «ظرفیت: a از b»، «با تکمیل ظرفیت، چالش خودکار آغاز می‌شود»، «به رقابت بپیوندید».
- جزئیات: فازها (ثبت‌نام → ضبط/ارسال صوت یا متن → رأی مخاطبان → داوری استاد → نتایج)، سطح نمایش اثر «انتشار عمومی/فقط داوری»، رأی («{n} رأی»)، «گزارش تخلف» با پنج دلیل، «اثر خصوصی — فقط داوری».
- استاد = داور با رأی جداگانه (IsJudge)؛ امتیازدهی ادمین ۰..۱۰۰؛ فرمول ترکیبی با وزن‌های چالش؛ انتشار نتیجه → رتبهٔ رقابتی + پاداش امتیاز + اعلان به همهٔ شرکت‌کنندگان.
- پروفایل: «امتیاز اینستاقرآن شما» + دفتر تغییرات امتیاز.

---

## بخش ۱۲ — یادگیری، دوره، منابع

- **آزمون تعیین‌سطح**: «۱۲ پرسش چهارگزینه‌ای دربارهٔ روخوانی، تجوید، حفظ و مفاهیم — حدود ۳ دقیقه»؛ cooldown ۷ روز («آزمون بعدی از {date} باز می‌شود»)؛ کارنامهٔ مهارت‌به‌مهارت؛ «دقت کل: {n}٪».
- **پروفایل یادگیری**: سطح فعلی + نتایج آزمون + اهداف + علاقه‌مندی‌ها (افزودن/حذف).
- **دوره‌ها**: «دروس منظّم قرآنی با چک‌لیست پیشرفت — درس‌به‌درس جلو بروید»؛ تب «همه/دوره‌های من»؛ فیلتر دسته/سطح؛ ثبت‌نام/خروج؛ چک‌لیست با تیک؛ «پیشرفت شما»؛ تکمیل ۱۰۰٪.
- **دوره‌ساز استاد**: درس با انتقال بالا/پایین، حذف، مدت‌های پیش‌فرض ۳۰/۴۵/۶۰ + «مدت دلخواه»؛ sheet شرکت‌کنندگان با «پیشرفت هر یادگیرنده فقط‌خواندنی است»؛ انتشار gated به استاد تأییدشده.
- **کتابخانهٔ منابع**: «منابع معتبر برای هر گام مسیر قرآنی — از روخوانی تا تفسیر»؛ جستجو + فیلتر دسته/نوع/سطح؛ بج «پیشنهادی»؛ ۵ دستهٔ رسمی.

---

## بخش ۱۳ — پشتیبانی و دستیار هوشمند

- **SupportChat شناور**: بج ناخوانده؛ فهرست گفتگوها («گفتگو #{id} · تاریخ»)؛ گفتگوی جدید (موضوع+پیام)؛ **پیام صوتی با MediaRecorder** و پخش‌کنندهٔ ویس؛ ارسال تصویر؛ آپلود `/support/chat/upload`؛ بستن گفتگو؛ «پاسخ‌گویی لحظه‌ای توسط کارشناسان وُدّا».
- سمت کارشناس: صف تیکت‌ها، تخصیص، وضعیت‌های open/pending/answered/closed با auto-transition، شمارنده‌های دوطرفهٔ unread.
- **دستیار هوشمند وُدّا**: چت با endpoint AI (`/api/ai/chat` — rate-limit ۲۰/۱۰min، تزریق کاتالوگ خدمات + اساتید در پرامپت سیستم)؛ پیشنهادهای گفتگو؛ «در حال نوشتن پاسخ»؛ «شروع دوبارهٔ گفتگو».
- فرم تماس عمومی وب: Name/Contact/Message → اعلان ادمین.

---

## بخش ۱۴ — اعلان‌ها (درون‌اپ)

- **AppNotificationBanner**: بنر شناور بالا، polling هر ۲۰s، auto-dismiss پس از ۵s، long-press (۴۵۰ms) برای متن کامل، لمس → مسیر مرتبط با قاعدهٔ کلیدواژه‌ای («فراخوان»→dispatch، «جلسه/رزرو/کلاس»→sessions، «کیف پول/برداشت/شارژ»→wallet، «نظر/امتیاز»→reviews؛ نقش‌آگاه).
- **تشخیص اعلان ادمین**: فیلد type یا پیشوند «مدیریت:» → **کادر رنگی بخش‌محور** (disputes=rose، withdrawals/finance=gold، support=info، teachers/reviews=clay، services=green، users/blog=muted، sessions/challenges=olive) + نشان فارسی بخش («اختلاف جلسات/برداشت‌ها/…») + نقطهٔ قرمز ناخوانده + border-start قرمز برای ناخوانده.
- در NotificationsBell نقش‌های عادی، اعلان‌های ادمین با **کادر طلایی** متمایز می‌شوند؛ «علامت‌گذاری همه به‌عنوان خوانده‌شده»؛ بج زنگ با سقف «۹+».
- **CallAlertBar استاد**: polling ۱۵s + visibilitychange؛ **صدای زنگ `/sounds/vodda-summon-chime.wav` با unlock اولین لمس** (پخش بی‌صدا برای عبور از autoplay WebView)؛ پنجرهٔ تازگی: dispatch/instant/ready=۳۰min، session/ceremony=۶h، admin=۲۴h؛ dismissed در localStorage (سقف ۴۰)؛ برچسب‌ها: «درخواست جلسهٔ آنلاین»، «فراخوان مراسم»، «جلسهٔ فوری — همین حالا»، «اعلان زندهٔ پنل مدیریت»، «آمادهٔ جلسه — هم‌وقت منتظر است».

---

## بخش ۱۵ — ربات بله (کامل)

### ۱۵.۱ معماری
Node.js خالص در کانتینر مستقل `node:22-alpine` (خارج از compose)، `--network host`، TZ تهران. سه حلقه: updateLoop (getUpdates، timeout ۲۵s، در boot deleteWebhook)، eventsTick هر ۱۰s (کشش صف با cursor → ارسال → ack)، contentTick هر ۶۰s. state.json اتمی. rate-limit ۱۵msg/min per chat + گپ ۵۰ms؛ retry خودکار روی 429 با retry_after. CLI: `--check`، `--test-send`، `--dry-run`، `--once --slot`. هشدار ادمین با سقف نرخ. ماژول‌ها: bot/api/ui/router/flows/events/digest/calendar/content.

### ۱۵.۲ اتصال حساب (سه‌لایه)
1. از اپ: بنر → `POST /bot/deep-link` → `ble.ir/voddabot?start=LNK-<token>` → خوش‌آمد «اتصال انجام شد 🎉» + منوی نقش‌محور. لینک منقضی → کارت با سه گزینهٔ جایگزین.
2. تایپ شماره (pending با TTL ۱۰ دقیقه؛ نرمال‌سازی +98/0098/98/9… و ارقام فارسی).
3. اشتراک مخاطب (request_contact).
قطع: `/unlink` یا از تنظیمات.

### ۱۵.۳ کیبورد ریپلای نقش‌محور (برچسب دقیق)
- بدون اتصال: «📖 خدمات وُدّا | 🏠 خانه»، «🔗 اتصال حساب وُدّا | 🚀 مینی‌اپ وُدّا»، «🆘 پشتیبانی | ⚙️ تنظیمات»، «ℹ️ دربارهٔ وُدّا».
- هنرجو: «📅 جلسات من | 💳 کیف پول»، «🔔 اعلان‌ها | 📊 حساب من»، «🆘 پشتیبانی | ⚙️ تنظیمات»، «🚀 مینی‌اپ وُدّا | ℹ️ دربارهٔ وُدّا».
- استاد: «📥 درخواست‌های من | 👨‍🏫 جلسات استاد»، «💳 کیف پول | 🔔 اعلان‌ها»، ….
- ادمین: «🛡️ پنل مدیریت | 🔔 اعلان‌ها»، ….
دستورها: /start (با LNK-/VC-)، /menu /home، /me، /help، /about، /settings، /support، /unlink، /services، /sessions، /wallet، /teachers، /admin، /courses.

### ۱۵.۴ رفتار بخش‌ها
- **حساب من**: نام، نقش، موجودی، درخواست‌های بی‌پاسخ، اعلان‌های نخوانده، موردهای در انتظار ادمین با 🔴 شمارندهٔ هر بخش، جلسات پیش‌رو (۳ مورد جلالی)؛ دکمه‌های نقش‌محور.
- **خدمات**: زیرمنوی «اساتید (۸ برتر) / دوره‌ها / منابع / مراسم» با دکمه‌های url پروفایل اپ.
- **جلسات من**: ۵ مورد آینده؛ جزئیات با کد جلسه، راهنمای ورود («اتاق ۱۵ دقیقه قبل»)، دکمه‌های «🎥 برگزاری در بله (bcall:sel)» و «🎥 مشکل در برگزاری؟ (vcask)».
- **درخواست‌های من استاد**: pending ها با «✅ پذیرش #id / ❌ رد #id» (fallback خودکار note «رد شده از طریق ربات وُدّا»).
- **کیف پول**: موجودی + ۶ تراکنش با ایموجی نوع (🟢 واریز · 🔴 برداشت · 🔵 پرداخت · ↩️ بازگشت · 🤝 تسویه · 💸 تسویه با استاد · 🎓 پرداخت جلسه).
- **اعلان‌ها**: ۱۰ مورد با 🔸/🟠؛ جزئیات + ثبت خوانده‌شده.
- **تنظیمات**: پنج toggle دستهٔ گزارش (sessions/financial/dispatch/support/otp) ذخیره در prefs.
- **پشتیبانی**: تیکت دو‌مرحله‌ای + گفتگوی درون‌چت (۵ پیام آخر با تفکیک «پشتیبانی/شما»).
- **امتیازدهی `fb:<id>`**: فرم ستاره → `rate:<id>:<n>` → ثبت مستقیم در پروفایل استاد؛ خطای تکرار با کارت مهربان.
- **vcask**: کارت راهنمای سه‌مرحله‌ای + **کارت مخاطب واقعی طرف مقابل (sendContact)** برای تماس یک‌لمسی؛ خطا → کارت سه‌گزینه‌ای.
- **BaleCall دوطرفه**: bcall:sel/new/acc/rej/wd — حداکثر یک پیشنهاد فعال (409 با کارت خطای اختصاصی)؛ پذیرش → **sendContact به هر دو طرف**.

### ۱۵.۵ ماتریس رویداد → کارت (از بک‌اند)
OTP، هشدار ورود، یادآور ۲۴h/۱h (DedupKey؛ دکمهٔ vcask)، خلاصهٔ صبحگاهی ۰۸:۰۰ تهران («برنامهٔ امروز شما»)، گزارش هفتگی استاد یکشنبه ۰۹:۰۰ (جلسات/درآمد خالص/کیف پول)، رزرو درگاهی → کارت استاد با دکمه‌های accept/reject، پرداخت موفق → learner، جلسه انجام شد → learner با fb، تسویه → استاد، فراخوان/مراسم، تماس بله + contact، نتیجهٔ اختلاف (متن رأی + خطوط مالی + کد)، هر اعلان درون‌اپ (fanout decorator) و اعلان‌های ادمین → `admin_notice` با آیکون بخش و دکمهٔ «پنل مدیریت».
گیت prefs: otp/login_alert→otp؛ session_*→sessions؛ payment/wallet/settlement→financial؛ dispatch/ceremony→dispatch؛ support→support. bale_call/dispute/admin_notice بدون گیت.

### ۱۵.۶ پنل مدیریت درون‌ربات
شش بخش با 🔴/🟢: «⚖️ اختلاف جلسات»، «💸 برداشت‌ها»، «👨‍🏫 اساتید در انتظار»، «📖 خدمات در انتظار»، «🆘 تیکت‌های پشتیبانی»، «📮 پیام‌های تماس جدید» — هر بخش از APIهای ادمین (فقط نقش ادمین، fail-closed) با ۸ مورد، دکمه‌های «🔄 تازه‌سازی / 🛡 همهٔ بخش‌ها / 📱 بازکردن در اپ».

### ۱۵.۷ قرارداد طراحی پیام
کارت: خط اول «<آیکون> وُدّا | <عنوان>»؛ ردیف‌های «ایموجی+برچسب+مقدار»؛ **بدون خط جداکننده**؛ فوتر راهنما. کیبورد همیشه دودکمه‌ای (dedupe)؛ ردیف ناوبری پایانی [بازگشت به والد+منو] یا [منو+راهنما]. هیچ کال‌بکی بی‌پاسخ نمی‌ماند (ack فارسی کوتاه). اعداد فارسی، تاریخ شمسی، مبالغ با «٬».

### ۱۵.۸ محتوای کانال
دو اسلات ۰۹:۰۰ و ۲۱:۰۰ تهران: روز هفته (ایموجی اختصاصی)، تاریخ شمسی+قمری رسمی (تقویم مرکز تقویم دانشگاه تهران؛ قمری «تقریبی» خارج محدوده)، مناسبت (occasions.json — بانک رسمی ۳۸۹ روزه)، آیهٔ روز (۱۵ آیه بدون آیات سجده، چرخش روزانه)؛ جمعه‌ها پیام ویژهٔ شب جمعه.

---

## بخش ۱۶ — پنل ادمین (سه سطح، یک API)

### ۱۶.۱ درون‌اپ `/a` (اصلی)
- هاب: ۷ StatCard (قرآن‌آموزان، اساتید، در انتظار تأیید، جلسات، انجام‌شده، حجم شارژ، کمیسیون)؛ **نوار «نیاز به رسیدگی»**؛ **شبکهٔ ۱۴ بخش با بج قرمز عددی هر بخش** (polling ۴۵s از `/admin/summary`)؛ لمس بج → ورود به همان بخش.
- پیام‌های مدیریت: اعلان‌ها با کادر رنگی بخش‌محور (NOTIF_TONE) و نقطهٔ قرمز ناخوانده.
- بخش‌های ۱۴گانه: داشبورد تحلیلی (نمودارها، شکست وضعیت جلسات، برترین اساتید، خروجی CSV)، اساتید (بررسی/تأیید/رد، verified، tier)، کاربران (فعال/غیرفعال، نقش، تعدیل کیف پول با دلیل، اعلان دستی)، جلسات، نظرات (حذف با بازگشایی جلسه)، خدمات (صف تأیید)، چالش‌ها (چرخهٔ کامل + آپلود بنر/صوت + داوری)، برداشت‌ها (پرداخت/رد)، اختلاف جلسات (رسیدگی با سه مبلغ مستقل + الگوهای پیشنهادی مثل «الگوی غیبت استاد: بازگشت کامل + ۱۰٪ پاداش»)، پشتیبانی (تیکت‌ها + کارشناسان + گفت‌وگوی زنده)، گزارش مالی، بلاگ (CRUD + آپلود کاور)، گزارش عملیات (audit)، تنظیمات (استوری‌ها، اعلان، ورود گوگل، BBB با ماسک).
- **مهم — رسیدگی اختلاف باید متن نتیجه و مبالغ را در خود اپ نمایش دهد و کارت کامل به هر دو طرف (اپ + بله) برود، نه فقط «پیام رسیدگی شد».**

### ۱۶.۲ پنل وب (`/panel/admin`)
هم‌ارز کامل درون‌اپ برای دسکتاپ با سایدبار RTL: «نمای کلی / مدیریت / عملیات / سیستم»؛ نمودارهای سفارشی (Area/Bars/Donut/HBar)؛ همهٔ صفحات وابسته به همان APIها. مسیرهای قدیمی `/panel/*` به معادل‌های `/app/*` ریدایرکت ۳۰۲ می‌شوند.

### ۱۶.۳ اصل معماری
سه سطح (وب، درون‌اپ، ربات) **همیشه از یک منبع حقیقت** (`/admin/summary`) تغذیه می‌شوند؛ عدد بج هر سه سطح یکی است.

---

## بخش ۱۷ — سیستم طراحی

- **توکن‌های CSS Variable (`--v-*`)**: پالت زیتونی ۹۵۰→۵۰ (هویت اصلی)، sand کرمی (`#faf8f2`→…)، مرکب `#2a2820`، طلایی (`#bf9540`/`#8b681f`/`#e7d5a8`)، clay، danger/success/info با پس‌زمینهٔ ملایم، توکن‌های خوانایی `onOlive/onGold/goldInk`، توکن‌های نئون قاب (سبز نعنایی `rgba(58,167,109,*)`).
- **گرادیان‌ها**: hero (زیتونی ۱۴۵°)، deep، oliveCard، soft، gold، goldRich (CTA/تلاوت)، goldPanel/goldRow/cream، oliveBtn، cardSheen.
- Dark mode: صرفاً attribute `data-vodda-theme="dark"` روی `<html>`؛ همهٔ رنگ‌ها متغیر → تغییر تم بدون re-render. زمینهٔ ذغالی گرم، زیتونی روشن‌تر، طلایی روشن‌تر.
- **پریمیتوها**: Button (primary/secondary/ghost/danger/loading)، Input، Card، Avatar (ring/tier/online)، EmptyState/ErrorState/LoadingState، Dialog/Sheet (بات‌شیت پایین). الگوها: SectionHeader، IconBadge، StatusPill، MetricTile، WalletHero، ActionTile، HeroPanel، VerticalStepRail، MenuSelect، ToastHost.
- آیکون: ست خطی اختصاصی ۲۴×۲۴ (~۴۸ نام). تزئیات اسلامی (CornerOrnament/OrnamentDivider/StarOrnament) و تصویرسازی SVG تطبیقی تم.
- CSS اپ (globals.css ~۸.۵هزار خط): کلاس‌های `.vodda-*` — کارت‌ها، sheet شهر، رادار فراخوان، نقطه‌های live، اسکلتون، انیمیشن‌های wizFade/wizUp/radarSpin.
- پالت بله در بنرها: mint `#6BC1A6` → teal `#4A8A95` → purple `#362569` (deep `#2E125C`).

---

## بخش ۱۸ — فونت، i18n، RTL

- فونت‌ها: `IRANYekanXFaNum` (۵ وزن، رقوم‌فارسی) به‌عنوان فونت اصلی؛ Vazirmatn (وب/مینی‌اپ بله)؛ `VoddaDisplay-Gulzar` و `VoddaQuran-Amiri` برای نمایش قرآنی.
- `<html lang="fa" dir="rtl">` پیش‌فرض؛ اعداد فارسی همه‌جا (`localizedDigits/toFaDigits`)؛ تاریخ **جلالی** (`toJalali/formatJalaliDate/نام روز/امروز`)؛ ساعات تهران.
- دوزبانه: کلیدهای `vodda_theme`/`vodda_lang` در localStorage؛ bootstrap inline در layout پیش از paint (بدون FOUC)؛ `t(key)` با دیکشنری تخت + fragments به‌ازای هر فیچر؛ `L("متن فارسی")` ترجمهٔ داینامیک؛ `N(name)` آوانویسی نام‌ها در حالت انگلیسی (dir=ltr و system-ui).
- دسترس‌پذیری: skip-link («پرش به محتوای اصلی»)، aria-current/label، role="alert/status/radiogroup"، aria-pressed، تضاد متن روی سطوح سبز/طلایی تضمین‌شده.

---

## بخش ۱۹ — وب عمومی، PWA، موبایل

### ۱۹.۱ وب عمومی (`vodda.ir`)
مسیرها: `/` لندینگ (Nav/Hero/HowItWorks/WhyVodda/DownloadApp/Footer)؛ `/about` (اصول چهارگانه)؛ `/catalog`؛ `/categories/[slug]`؛ `/services/[serviceId]/teachers`؛ `/teachers/[id]` (SSR)؛ `/search`؛ `/free-services`؛ `/blog[/[slug]]`؛ `/faq`؛ `/contact`؛ `/privacy` `/terms` `/content-policy` `/transparency` (از `/platform/economics`). هدرهای امنیتی: X-Frame-Options DENY، CSP با `form-action 'self' https://sep.shaparak.ir`، Permissions-Policy `geolocation=(self)`، HSTS در prod.

### ۱۹.۲ PWA
manifest داینامیک بر اساس هاست (`start_url/scope` = `/` یا `/app`)، `display: standalone`، `dir: rtl`، `lang: fa`، `theme_color: #4c5a36`، آیکون‌های ۱۹۲/۵۱۲/maskable. گارد به‌روزرسانی: polling `build-version` هر ۶۰s → یک refresh با cooldown ۳ دقیقه (sessionStorage `vodda_build_reload_at`).

### ۱۹.۳ موبایل (Capacitor)
`frontend/native/` (Vite جدا) مونت همان UniversalApp با `createNativePlatformRuntime`؛ توکن در SecureStorage (`vodda.auth.token`)؛ `appId: ir.vodda.vodda`، `androidScheme: https` (برای getUserMedia)؛ اسکریپت‌های cap:sync/android/ios؛ release اندروید با GitHub Actions (tag `v*`، keystore از secrets، خروجی `Vodda-<version>-release.apk` در GitHub Release با راهنمای فارسی).

---

## بخش ۲۰ — زیرساخت و دیپلوی

### ۲۰.۱ compose تولید (۵ سرویس + شبکهٔ external)
- mysql:8.0 — فقط 127.0.0.1:3422؛ utf8mb4؛ healthcheck؛ volume `./data/mysql`.
- backend (vodda-backend:prod) — 127.0.0.1:3420؛ env کامل شامل JWT_SECRET، SMS، BOT_API_SECRET، سامان، BBB؛ volume `./data/uploads`؛ healthcheck `/ready`.
- frontend (vodda-frontend:prod, standalone) — 127.0.0.1:3421؛ `SERVER_API_URL=http://backend:3420/api/v1`؛ `UNIVERSAL_APP_ROOT_HOST=app.vodda.ir`.
- monafaseh — 127.0.0.1:3423؛ Prisma/SQLite با migrator یک‌بارمصرف؛ volumeهای نام‌دار `monafaseh_monafaseh-db/-uploads`.
- bashar — 127.0.0.1:3424؛ همان الگو.
- ربات بله خارج از compose (کانتینر مستقل در `/opt/vodda-bale-bot`).

### ۲۰.۲ nginx
- `vodda.ir` → frontend؛ `app.vodda.ir` → مچر استاتیک با **پسوندهای media کامل (m4a|mp3|mp4|ogg|wav|webm…)** (باگ تاریخی: بدون mp3/wav صداها لود نمی‌شدند) + rewrite بقیه به `/app/…`؛ `api.vodda.ir` → `/api/`, `/uploads/`, `/health`, `/live` و `/wsssh/` → پل تونل (8123)؛ default_server → 444؛ www→apex.
- منافسه و bashar بلاک‌های جدا (monafaseh.conf؛ bashar روی IP با مسیر APK).

### ۲۰.۳ دیپلوی
- **push به main → Deploy workflow**: تست سریع (go vet/test، lint+tsc) → ساخت deploy.json از secrets (`SSH_HOST/USER/PASSWORD`, `WSSSH_PATH`, `BALE_BOT_TOKEN`) → `deploy.sh prod --ref=<sha> --services=all|frontend|backend|bot --skip-tests`.
- **SSH-over-WebSocket (wsssh)** برای دور زدن مسدودی پورت ۲۲ ایران: پل پایتونی روی 127.0.0.1:8123 با مسیر توکن‌دار `/wsssh/<TOKEN>` از پشت nginx/CDN؛ کلاینت CI به‌صورت ProxyCommand.
- **server-build**: clone با filter=blob:none + checkout --force → همگام‌سازی compose از مخزن → تگ `rollback-last` از ایمیج فعلی → گارد دیسک → build روی خود سرور → `compose up --wait` → sync nginx (پچ idempotent مچر media) → health check با **auto-rollback** (۱۰ تلاش ناموفق → بازگشت به rollback-last؛ خروجی `DEPLOY_OK|ROLLED_BACK|DEPLOY_FAILED`).
- **مسیر bot**: sync ماژول‌ها به `/opt/vodda-bale-bot` (token/bot-secret/state دست نمی‌خورند) → `node --check` روی همهٔ ماژول‌ها پیش از restart → بازسازی کانتینر با حفظ env.
- CI جدا (`ci.yml`): backend با MySQL سرویس (gofmt/vet/test -race/build)، frontend (npm test/lint/build)، deployment (sh -n + compose config).

### ۲۰.۴ Secrets
CI: SSH_HOST/USER/PASSWORD، WSSSH_PATH، BALE_BOT_TOKEN، ANDROID_KEYSTORE_BASE64/PASSWORD/ALIAS/PASSWORD. سرور: `.env.production` (MYSQL، JWT، SMS، BOT_API_SECRET، SAMAN، BBB، MONAFASEH_*، BASHAR_*).

---

## بخش ۲۱ — تله‌های اجتناب‌ناپذیر (از باگ‌های واقعی گذشته)

1. **CSP باید `https://sep.shaparak.ir` در form-action داشته باشد** — وگرنه فرم توکن بانک مسدود می‌شود.
2. **Permissions-Policy `geolocation=(self)`** — وگرنه «استفاده از موقعیت من» همیشه شکست می‌خورد.
3. **مچر استاتیک nginx باید mp3/wav/m4a/mp4/ogg/webm را داشته باشد** — وگرنه فایل‌های صوتی پوستهٔ HTML برمی‌گردانند.
4. `return_to` پرداخت فقط مسیر نسبی زیر `/app` است؛ لندینگ‌ها همیشه مطلقِ مبدأ FRONTEND_BASE_URL.
5. توکن بانک فقط با POST به OnlinePG؛ هرگز در URL.
6. هدر Authorization مرورگر عمداً نادیده گرفته می‌شود — کلید JWT فقط در کوکی HttpOnly؛ mutationها با isSameOriginMutation محافظت می‌شوند.
7. key صدای زنگ: **unlock autoplay با پخش بی‌صدا در اولین لمس** (WebView اندروید).
8. Correct ایندکس PlacementQuestion هرگز serialize نمی‌شود (json:"-").
9. ردیف کامل Organizer مراسم هرگز serialize نمی‌شود (حریم مالی).
10. weekday وُدّا = شنبه ۰؛ همهٔ زمان‌ها tz تهران.
11. اگر BOT_API_SECRET خالی باشد، کل `/bot` باید 503 بدهد (نه باز).
12. VerifyTransaction درگاه fail-closed است؛ روی خطا receipt می‌ماند و status verify برای retry امن.
13. حذف نظر ادمین باید aggregate امتیاز استاد را اتمیک ترمیم کند و جلسه را برای نمرهٔ مجدد باز کند.
14. مینی‌اپ بله فایل HTML مستقل است (`/bale-mini/index.html`) با تبادل توکن `POST /bot/mini-auth`.

---

## بخش ۲۲ — ترتیب اجرای پیشنهادی بازنویسی (فازبندی)

1. **فاز ۱ — شاسی**: اسکلت مونوریپو، config، DB+migrate، auth OTP + JWT، User/Teacher، middlewareها، health. 
2. **فاز ۲ — کاتالوگ و کشف**: OfficialService، اساتید، جستجو، پروفایل عمومی، وب عمومی.
3. **فاز ۳ — مالی**: wallet، دفتر، سامان (token/callback/verify)، topup.
4. **فاز ۴ — جلسات**: رزرو سه‌مسیره، lifecycle کامل، چت، لغو پلکانی، جابجایی، review چندعاملی، BBB.
5. **فاز ۵ — فراخوان**: مدل‌ها، broadcast، inbox استاد، choose اتمیک، صفحهٔ انتظار با تلاوت.
6. **فاز ۶ — مراسم**: call/offer/booking، ودیعه escrow، presence providers.
7. **فاز ۷ — ربات بله**: outbox+fanout، سه حلقه، منوها، OTP، یادآور، digest، weekly، پنل مدیریت ربات، bale-call دوطرفه.
8. **فاز ۸ — چالش/یادگیری/دوره/منابع/استوری‌ها**.
9. **فاز ۹ — پشتیبانی چت + دستیار AI + اعلان‌ها و بج‌ها**.
10. **فاز ۱۰ — ادمین سه‌سطح + اختلاف + audit + settings**.
11. **فاز ۱۱ — موبایل، PWA، i18n کامل، دسترس‌پذیری**.
12. **فاز ۱۲ — زیرساخت: nginx، compose، deploy.sh، CI، wsssh، بکاپ**.

در هر فاز: تست‌های نقطه‌ای + بازبینی با بخش مرتبط این سند + اتصال ربات از فاز ۷ به بعد هم‌زمان با UI.

---

## پیوست — کلیدهای localStorage/sessionStorage

`vodda_theme`, `vodda_lang`, `vodda:dispatch-waiting:recite`, `vodda:call-alert:last-chime`, `vodda:call-alert:dismissed`, `vodda_build_reload_at`؛ native: `vodda.auth.token`.

## پیوست — دارایی‌های public

`vodda-logo.svg`, `banners/{bale-logo.png, monafeseh-logo.webp, insta-quran-logo.svg}`, `images/home/{neon-learn-steps.png, neon-challenge.png, free-banner.webp, cat-*.webp}`, `avatars/services/srv-*.png`, `avatars/teachers/t-01..12.png`, `audio/quran-waiting.mp3`, `sounds/vodda-summon-chime.wav`, `icons/*` (PWA), `bale-mini/index.html`, فونت‌های ۵ وزنی + قرآنی.

— پایان سند. این پرامپت را می‌توانید مستقیم به یک مدل/تیم توسعه بدهید؛ هر بخش مستقل قابل پیگیری است و ترتیب فازها (بخش ۲۲) نقطهٔ شروع اجراست.