/**
 * phrases.ts — نقشهٔ ترجمهٔ رشته‌به‌رشته (فارسی → انگلیسی).
 *
 * هر صفحه/حوزه یک فرگمنت دارد (i18n/fragments/<area>.ts) که Record<string,string>
 * برمی‌گرداند: کلید = متن فارسیِ دقیقِ داخل کد، مقدار = معادل انگلیسی.
 * L() در ui/appearance.tsx از این نقشه استفاده می‌کند؛ کلیدِ غایب به خودِ
 * متن فارسی برمی‌گردد تا هیچ‌وقت متن خالی دیده نشود.
 */
import areaAuthProfile from "./fragments/auth-profile";
import areaCeremony from "./fragments/ceremony";
import areaChallenge from "./fragments/challenge";
import areaCourses from "./fragments/courses";
import areaDispatchV2 from "./fragments/dispatch-v2";
import areaHomeSessions from "./fragments/home-sessions";
import areaHomeNeon from "./fragments/home-neon";
import areaLearning from "./fragments/learning";
import areaParityA from "./fragments/parity-a";
import areaParityB from "./fragments/parity-b";
import areaParityC from "./fragments/parity-c";
import areaParityD from "./fragments/parity-d";
import areaResources from "./fragments/resources";
import areaSearchTeachers from "./fragments/search-teachers";
import areaSessionsBooking from "./fragments/sessions-booking";
import areaSessionLifecycle from "./fragments/session-lifecycle";
import areaStart from "./fragments/start";
import areaTeacherPanel from "./fragments/teacher-panel";
import areaTeacherV2 from "./fragments/teacher-v2";
import areaWalletMisc from "./fragments/wallet-misc";
import { hasPersianScript, localizeCityName, transliterateFa } from "./transliterate";

const fragments: Array<Record<string, string>> = [
  areaAuthProfile,
  areaCeremony,
  areaHomeSessions,
  // کارت‌های نئونی خانه (بازطراحی بنر سه‌گام و چالش)
  areaHomeNeon,
  areaParityA,
  areaParityB,
  areaParityC,
  areaParityD,
  areaSearchTeachers,
  areaSessionsBooking,
  areaStart,
  areaTeacherPanel,
  areaWalletMisc,
  // بازطراحی فراخوان اساتید (نسخهٔ ۲) — مسیرهای لغو، قوانین لغو و ریل عمودی ویزارد
  areaDispatchV2,
  // چالش‌های قرآنی — آخرین فرگمنت تا معادل‌های حوزهٔ چالش در تداخل‌ها اولویت دارند
  areaChallenge,
  // چرخهٔ کامل جلسه (فاز ۱) — جابجایی، لغو پلکانی، اعتراض‌ها، نظرسنجی چندعاملی و تسویه
  areaSessionLifecycle,
  // فاز دو — بند ۴ آزمون تعیین سطح و پروفایل یادگیری
  areaLearning,
  // فاز دو — بند ۳ ساختار دوره‌ها
  areaCourses,
  // بند ۹ — کتابخانهٔ منابع آموزشی
  areaResources,
  // فاز دو — بند ۵ پروفایل استاد نسخهٔ ۲
  areaTeacherV2,
];

export const phraseMap: Map<string, string> = new Map(
  fragments.flatMap((fragment) => Object.entries(fragment)),
);

/**
 * translateLoose — ترجمهٔ متن‌های پویای سمت بک‌اند که پیشوند ثابت و پسوند
 * متغیر دارند (مثل «درآمد ناخالص جلسه: تلاوت و روخوانی»). اول تطابق کامل،
 * بعد بلندترین کلیدِ پیشوندیِ «…: » و در انتها بازگشت به متن اصلی.
 */
function translateSegment(text: string): string {
  return phraseMap.get(text) ?? (hasPersianScript(text) ? localizeCityName(text, "en") : text);
}

/**
 * گذر «...» — متن‌هایی که عنوان خدمت/فراخوان در گیومه داخلشان است (اعلان‌ها):
 * هر قطعه جداگانه مپ می‌شود و عنوان داخل گیومه هم از phraseMap می‌گیرد.
 */
function translateQuoted(text: string): string | null {
  if (!text.includes("«")) return null;
  const parts = text.split(/(«[^»]*»)/);
  if (parts.length < 2) return null;
  return parts
    .map((part) => {
      if (part.startsWith("«") && part.endsWith("»")) {
        const inner = part.slice(1, -1);
        return "“" + (phraseMap.get(inner) ?? (hasPersianScript(inner) ? transliterateFa(inner) : inner)) + "”";
      }
      return part ? translateSegment(part) : "";
    })
    .join("");
}

export function translateLoose(text: string, lang: "fa" | "en"): string {
  if (lang !== "en" || !text) return text;
  const exact = phraseMap.get(text);
  if (exact) return exact;
  let best: string | null = null;
  for (const key of phraseMap.keys()) {
    if (key.endsWith(": ") && text.startsWith(key) && (best === null || key.length > best.length)) {
      best = key;
    }
  }
  if (best !== null) {
    const rest = text.slice(best.length);
    return (
      (phraseMap.get(best) ?? best) +
      (phraseMap.get(rest) ?? (hasPersianScript(rest) ? localizeCityName(rest, "en") : rest))
    );
  }
  const quoted = translateQuoted(text);
  if (quoted !== null) return quoted;
  // بدون کلید — بازنویسی لاتین تا هیچ نویسهٔ فارسی دیده نشود
  return hasPersianScript(text) ? localizeCityName(text, "en") : text;
}
