import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { UniversalAppHost } from "./app/[[...path]]/universal-app-host";
import { Nav, Hero, HowItWorks, WhyVodda, DownloadApp, Footer } from "@/components/web/sections";

/**
 * ریشهٔ وب دو چهره دارد — «landing-focus-v1» (لندینگ متمرکز و معرفی‌محور):
 *
 * ۱) ساب‌دامین اپ (UNIVERSAL_APP_ROOT_HOST = app.vodda.ir): اپ یونیورسال در
 *    «/» رندر می‌شود (nginx معمولاً پیش از Next، «/» را به «/app» بازنویسی
 *    می‌کند؛ این شاخه فقط پوشش دفاعی است).
 *
 * ۲) دامنهٔ اصلی (vodda.ir): لندینگ معرفیِ اپ — «نه» کپی اپ. بر پایهٔ بازخورد
 *    کاربر، فهرست‌های کشف (اساتید برتر، بانو، رایگان، پیشنهادی، خدمات، دسته‌ها،
 *    بنرهای تبلیغاتی و آیهٔ روز) از لندینگ حذف شدند تا صفحه سبک و روایت‌محور بماند؛
 *    لندینگ فقط سه کار می‌کند: معرفیِ اپ، نمایش فرآیند کار و یادگیری، و هدایت
 *    کاربر با دکمهٔ «ورود به اپ» به تجربهٔ کامل. پنج بلوک روایت:
 *    Nav ← Hero (معرفی + نمونهٔ رابط اپ) ← HowItWorks (فرآیند یادگیری) ←
 *    WhyVodda (اعتماد) ← DownloadApp (فراخوان نهایی ورود) ← Footer.
 *    کشف و رزرو، تماماً داخل اپ انجام می‌شود (/app یا app.vodda.ir).
 *
 * پیش‌نمایش محلی (VODDA_PREVIEW_MOCK=1): ریشه به اپ می‌رود تا پنل پیش‌نمایش
 * اپ را ببیند.
 */

function hostnameFromHeader(value: string | null): string {
  const hostname = value?.split(",")[0].trim().replace(/:\d+$/, "").toLowerCase();
  return hostname ?? "";
}

export default async function Home() {
  /* پیش‌نمایش محلی (فقط dev، با VODDA_PREVIEW_MOCK=1) — ریشه مستقیم به اپ می‌رود */
  if (process.env.VODDA_PREVIEW_MOCK === '1') redirect('/app');

  const requestHeaders = await headers();
  const requestHost = hostnameFromHeader(
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"),
  );
  const appRootHost = process.env.UNIVERSAL_APP_ROOT_HOST?.trim().toLowerCase();

  /* پوشش دفاعی میزبان اپ — اگر nginx ریشه را بازنویسی نکرده باشد، اپ در «/» رندر شود */
  if (appRootHost && requestHost === appRootHost) {
    return <UniversalAppHost basePath="" />;
  }

  return (
    <div style={{ background: 'var(--sand-50)' }}>
      <Nav />
      <Hero />
      <HowItWorks />
      <WhyVodda />
      <DownloadApp />
      <Footer />
    </div>
  );
}
