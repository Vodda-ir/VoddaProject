<div dir="rtl">

# انتشار اپ اندروید وُدّا (APK)

خروجی اندروید اپ از wrapper Capacitor در `frontend/native/` ساخته می‌شود و به‌صورت خودکار در **GitHub Releases** منتشر می‌شود.

## ساختار بیلد

```text
frontend/src/universal-app/   ← سورس مشترک Universal App
frontend/native/              ← wrapper Capacitor (Vite → dist)
frontend/native/android/      ← پروژهٔ گریدل اندروید (Capacitor 8)
.github/workflows/android-release.yml  ← workflow بیلد و انتشار
```

زنجیرهٔ بیلد: `npm ci` → `vite build` (خواندن `.env.production` با `VITE_NATIVE_API_BASE_URL=https://api.vodda.ir/api/v1`) → `cap sync android` → `gradlew assembleRelease assembleDebug` → انتشار Release.

## اجرا

- دستی: تب **Actions → Android Release → Run workflow** (ورودی tag، پیش‌فرض `v1.0.0`)
- خودکار با تگ:

```bash
git tag v1.1.0 && git push origin v1.1.0
```

خروجی‌های هر Release:

| فایل | توضیح |
| --- | --- |
| `Vodda-<نسخه>-release.apk` | بیلد رسمی امضاشده با keystore پروداکشن — فایل پیشنهادی برای کاربران |
| `Vodda-<نسخه>-debug.apk` | فالبک تشخیصی با امضای debug؛ فقط وقتی release نصب نشد |

لینک دانلود عمومی: `https://github.com/Vodda-ir/VoddaProject/releases` و لینک مستقیم APK: `https://github.com/Vodda-ir/VoddaProject/releases/download/<tag>/Vodda-<نسخه>-release.apk`

## امضا (Signing)

امضای release در `frontend/native/android/app/build.gradle` فقط وقتی فعال می‌شود که متغیرهای محیطی keystore موجود باشند (در CI از secrets خوانده می‌شود):

- `ANDROID_KEYSTORE_BASE64` — محتوای base64 فایل keystore
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS` (`vodda`)
- `ANDROID_KEY_PASSWORD`

keystore در گیت کامیت **نمی‌شود**. بکاپ محلی keystore و رمز آن باید خارج از این ریپو نگه داشته شود؛ گم‌شدن keystore یعنی کاربران فعلی برای به‌روزرسانی باید یک‌بار اپ را حذف و دوباره نصب کنند.

## بالا بردن نسخه

پیش از هر انتشار، در `frontend/native/android/app/build.gradle`:

- `versionCode` باید دقیقاً یکی بیشتر از انتشار قبلی شود (عدد صحیح).
- `versionName` نسخهٔ نمایشی است و بهتر است با tag Release هم‌خوان باشد (مثل `1.1.0`).

## قابلیت‌های بومی

طبق `docs/native-capabilities.md`، مجوزهای `CAMERA` و `RECORD_AUDIO` در `AndroidManifest.xml` برای کلاس تصویری و پیام صوتی ضروری‌اند؛ حذف آن‌ها باعث رد بی‌صدای `getUserMedia` در WebView می‌شود. auth ناتیو با token امن و `Authorization: Bearer` روی API مستقیم است (تفاوت با auth وب HttpOnly/BFF — `docs/auth-web-native.md`).

</div>
