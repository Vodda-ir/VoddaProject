<div dir="rtl">

# ربات بلهٔ وُدّا

لایهٔ پیام‌رسان پلتفرم وُدّا در پیام‌رسان بله؛ سه وظیفه دارد:

- **اتصال حساب و سرویس‌دهی درون‌چت** — اتصال حساب وُدّا با شمارهٔ تماس، منوی اساتید و دوره‌ها و منابع، جلسه‌های هنرجو، درخواست‌های در انتظار پاسخ و کیف پول استاد
- **اطلاع‌رسانی (outbox)** — هر رویداد ثبت‌شده در بک‌اند (مثل اعلان جلسه یا پاسخ استاد) را از صف `/bot/events` برمی‌دارد و به کاربر می‌فرستد و ack می‌کند
- **محتوای روزانهٔ کانال** — پیام صبح ۰۹:۰۰ (تاریخ شمسی/قمری + مناسبت + آیهٔ روز) و پیام شب ۲۱:۰۰ (جمعه‌ها با متن ویژهٔ شب جمعه) به وقت تهران

Bale Bot API با تلگرام سازگار است: `POST https://tapi.bale.ai/bot<TOKEN>/<METHOD>` — بدون هیچ وابستگی خارجی؛ Node.js 20+ (ایمیج `node:22-alpine`).

## اجرا روی سرور

این سرویس روی سرور به‌صورت کانتینر داکری اجرا می‌شود.

- کد روی سرور: `/opt/vodda-bale-bot/` (`bot.mjs` به‌همراه `content.mjs`، `calendar.mjs`، `calendar.json`، `occasions.json`)
- توکن ربات بله: `/opt/vodda-bale-bot/token` (chmod 600 — هرگز کامیت نشود)
- رمز API ربات: `/opt/vodda-bale-bot/bot-secret` (chmod 600 — هرگز کامیت نشود؛ باید با `BOT_API_SECRET` بک‌اند یکی باشد)
- وضعیت (offset آپدیت‌ها، مکان‌نمای رویدادها، اسلات‌های ارسال‌شده): `/opt/vodda-bale-bot/state.json` (خودکار ساخته می‌شود)
- ایمیج: `node:22-alpine`

```bash
docker run -d --name vodda-bale-bot --restart unless-stopped --network host -v /opt/vodda-bale-bot:/app -w /app -e TZ=Asia/Tehran node:22-alpine node bot.mjs
```

اگر پیام روزانهٔ کانال می‌خواهید، شناسهٔ کانال و مدیر را هم به `-e` اضافه کنید:

```bash
-e CHANNEL_CHAT_ID=@your_channel -e ADMIN_CHAT_ID=123456
```

## متغیرهای محیطی

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `TOKEN_FILE` | `/app/token` | فایل توکن ربات بله (trim می‌شود) |
| `BOT_SECRET_FILE` | `/app/bot-secret` | فایل رمز API ربات بک‌اند (trim می‌شود) |
| `API_BASE` | `https://api.vodda.ir/api/v1` | نشانی بک‌اند |
| `SITE_URL` | `https://vodda.ir` | دکمهٔ «وب‌سایت وُدّا» |
| `APP_URL` | `https://app.vodda.ir` | دکمهٔ «ورود به اپ» و لینک‌های عمق اپ |
| `CHANNEL_CHAT_ID` | — | اختیاری؛ مقصد پیام‌های روزانه (کانال) |
| `ADMIN_CHAT_ID` | — | اختیاری؛ مقصد نسخهٔ مدیریت پیام‌های روزانه |
| `STATE_FILE` | `/app/state.json` | فایل وضعیت (نوشتن اتمی) |
| `EVENTS_POLL_SEC` | `10` | فاصلهٔ خواندن صف رویدادها |
| `CONTENT_POLL_SEC` | `60` | فاصلهٔ بررسی ساعت محتوا |
| `BALE_TIMEOUT_SEC` | `25` | مهلت long polling در `getUpdates` |

## طرف بک‌اند

تمام درخواست‌های `/bot/*` با هدر `X-Bot-Secret` به `API_BASE` می‌روند. مقدار فایل `bot-secret` باید دقیقاً با متغیر محیطی `BOT_API_SECRET` کانتینر بک‌اند یکی باشد:

1. به `.env.production` بک‌اند اضافه کنید: `BOT_API_SECRET=<همان مقدار فایل bot-secret>`
2. بک‌اند را ری‌استارت کنید.

نقشه‌های پایانی که ربات مصرف می‌کند: `POST /bot/link`، `POST /bot/unlink`، `GET /bot/lookup/<chat_id>`، `GET /bot/events`، `POST /bot/events/ack`، `POST /bot/session`، `GET /bot/digest/<chat_id>` — به‌همراه نقاط عمومی `/teachers`، `/courses`، `/resources` و نقاط احرازشدهٔ `/sessions`، `/teacher/sessions/*`، `/wallet/transactions`.

## جریان‌های درون‌چت

| دستور / دکمه | کارکرد |
|---|---|
| `/start` | خوش‌آمد + منوی اصلی (اگر حساب متصل نیست: ردیف «اتصال حساب وُدّا») |
| `/menu` | منوی اصلی؛ وقتی حساب متصل است ردیف «حساب من» اضافه می‌شود |
| `/help` | راهنمای قابلیت‌ها |
| `/unlink` | قطع اتصال حساب از این چت |
| اشتراک شمارهٔ تماس | `POST /bot/link`؛ اگر شماره در وُدّا نباشد، راهنمای ثبت‌نام در اپ می‌آید |
| اتصال حساب وُدّا | درخواست شمارهٔ تماس (reply keyboard با `request_contact`) |
| اساتید قرآن و مداحی | فهرست استادان از `/teachers` و پروفایل هر استاد |
| دوره‌های آموزشی | فهرست از `/courses?limit=8` و جزئیات هر دوره |
| منابع آموزشی | فهرست از `/resources` و صفحهٔ هر منبع |
| خدمات حضوری مراسم | کارت معرفی فراخوان مراسم + لینک هاب فراخوان |
| حساب من | خلاصهٔ حساب از `/bot/digest` |
| جلسه‌های من (هنرجو) | سه جلسهٔ پیش‌رو با تاریخ شمسی و وضعیت |
| درخواست‌های در انتظار پاسخ (استاد) | پذیرش/رد تا ۵ درخواست از `/teacher/sessions` |
| کیف پول (استاد) | پنج تراکنش آخر از `/wallet/transactions` |

وضعیت جلسه‌ها به فارسی ترجمه می‌شود: `pending` در انتظار تأیید استاد، `awaiting_payment` در انتظار پرداخت، `confirmed` تأییدشده، `done` انجام‌شده، `canceled` لغوشده.

## دستورهای کاربردی

```bash
docker logs vodda-bale-bot --tail 50 -f
docker restart vodda-bale-bot
docker exec vodda-bale-bot node bot.mjs --check
docker exec vodda-bale-bot node bot.mjs --test-send <chat_id> "متن آزمایشی"
docker exec vodda-bale-bot node bot.mjs --dry-run --once --slot 09:00
docker exec vodda-bale-bot node bot.mjs --dry-run --once --slot 21:00
```

- `--check` — اتصال به بله (`getMe`) و دسترس‌پذیری بک‌اند (`GET /resources`) را می‌سنجد و با کد خروج ۰/۱ تمام می‌شود.
- `--test-send` — یک پیام واقعی می‌فرستد و خارج می‌شود.
- `--dry-run` — هیچ ارسال شبکه‌ای به بله نمی‌رود؛ فقط متن‌ها در لاگ چاپ می‌شود (مناسب تست محتوا). در این حالت `getUpdates` اجرا نمی‌شود و `state.json` نوشته نمی‌شود.
- `--once --slot HH:MM` — ساخت و ارسال یک اسلات و خروج؛ همراه `--dry-run` فقط پیش‌نمایش است (بدون ذخیرهٔ وضعیت، تا ارسال واقعی بعداً از دست نرود).

## نکات امنیتی

- `token` و `bot-secret` هرگز کامیت نمی‌شوند و روی سرور با chmod 600 نگه داشته می‌شوند.
- اگر توکن لو رفت، از BotFather بله توکن را باطل و جایگزین کنید و فایل `token` را روی سرور به‌روز کنید.
- کاربر هر زمان می‌تواند با `/unlink` اتصال حسابش را از چت قطع کند؛ پس از آن هیچ اعلانی به این چت نمی‌رود.
- شمارهٔ تماس و محتوای پیام‌ها در لاگ نوشته نمی‌شوند؛ لاگ‌ها فقط شامل وضعیت ارسال و شناسهٔ چت‌اند.

## تک‌نمونه بودن (Single Poller)

در هر لحظه فقط **یک** نمونه از این ربات حق اجرای `getUpdates` را دارد. پیش از راه‌اندازی روی سرور، هر نمونهٔ آزمایشی (مثلاً در سندباکس) را متوقف کنید؛ اجرای هم‌زمان دو نمونه باعث تعارض و گم‌شدن آپدیت‌ها می‌شود.

</div>
