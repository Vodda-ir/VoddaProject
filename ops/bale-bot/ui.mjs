// ============================================================
// ui.mjs — سیستم طراحی پیام ربات وُدّا
// ------------------------------------------------------------
// همهٔ متن‌ها و کیبوردها از اینجا ساخته می‌شوند تا ظاهر ربات
// کاملاً یکدست بماند:
//   • کارت استاندارد: هدر برند + ردیف‌های «ایموجی برچسب مقدار» (بدون خط جداکننده)
//   • اعداد فارسی، تاریخ شمسی، مبالغ با جداکنندهٔ هزارگان
//   • کیبوردها: اولویت دودکمه‌ای؛ هیچ دکمهٔ تکراری؛ ردیف تک‌دکمه‌ای
//     فقط وقتی که جفت‌سازی به تکرار می‌انجامد
// ============================================================

import {
  toJalaali,
  faDigits,
  JALALI_MONTHS,
} from "./calendar.mjs";

// ---------- برند ----------
export const BRAND = "وُدّا";
export const BOT_USER = "voddabot";

// ---------- نقشهٔ ایموجی (زبان بصری ثابت ربات) ----------
export const EMO = {
  // بخش‌ها
  home: "🏠", menu: "🏠", services: "📖", sessions: "📅", wallet: "💳",
  account: "📊", notif: "🔔", support: "🆘", settings: "⚙️", about: "ℹ️",
  teachers: "👨‍🏫", courses: "🎓", resources: "📚", ceremonies: "🕌",
  mini: "🚀", help: "💡", link: "🔗", star: "⭐", security: "🔐",
  money: "💰", receipt: "🧾", time: "🕐", date: "📅", city: "📍",
  learner: "👩‍🎓", teacher: "👨‍🏫", admin: "🛡️", service: "📖",
  note: "📝", phone: "📱", web: "🌐", app: "📱", inbox: "📥",
  chat: "💬", vc: "🎥", back: "↩️", ok: "✅", warn: "⚠️", err: "❌",
  pending: "🟡", done: "✅", cancel: "🚫", refresh: "🔄", gift: "🎁",
  stats: "📈", rate: "⭐", id: "🆔", today: "📌", week: "🗓️",
  // بخش‌های پنل مدیریت — کادرهای متمایز اعلان‌های ادمین
  disputes: "⚖️", withdrawals: "💸", finance: "💰", users: "👤", blog: "📰", contact: "📮",
  // وضعیت‌ها
  status: {
    pending: "🟡 در انتظار تأیید استاد",
    awaiting_payment: "🟡 در انتظار پرداخت",
    confirmed: "🟢 تأییدشده",
    done: "✅ انجام‌شده",
    canceled: "🚫 لغوشده",
    rescheduled: "🔄 جابجاشده",
  },
  tx: {
    deposit: "🟢 واریز",
    withdrawal: "🔴 برداشت",
    payment: "🔵 پرداخت",
    refund: "↩️ بازگشت وجه",
    payout: "💸 تسویه با استاد",
    session_payment: "🎓 پرداخت جلسه",
    charge: "💳 شارژ کیف پول",
    settlement: "🤝 تسویه حساب",
  },
};

export const ROLE_LABELS = { learner: "هنرجو", teacher: "استاد", admin: "مدیر" };
export const roleLabel = (r) => ROLE_LABELS[r] || String(r || "کاربر");

export const sessionStatus = (s) => EMO.status[s] || String(s || "");
export const txType = (t) => EMO.tx[t] || String(t || "");

// ---------- اعداد و مبالغ ----------
export { faDigits };

export function faThousands(n) {
  return faDigits(String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, "٬"));
}
export const faToman = (n) => `${faThousands(n)} تومان`;

// ---------- زمان (تهران) ----------
const TEHRAN_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Tehran",
  hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit",
});

export function tehranParts(ts = Date.now()) {
  const parts = TEHRAN_FMT.formatToParts(new Date(ts));
  const get = (t) => parts.find((x) => x.type === t)?.value ?? "0";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
  };
}

const pad2 = (n) => String(n).padStart(2, "0");

export function faClock(ts) {
  const p = tehranParts(ts);
  return faDigits(`${pad2(p.hour)}:${pad2(p.minute)}`);
}

// «سه‌شنبه ۲۸ مرداد — ساعت ۱۶:۳۰»
const WEEKDAYS_SHORT = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
export function faDateTime(value) {
  if (!value) return "زمان نامشخص";
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return String(value);
  const p = tehranParts(ts);
  const j = toJalaali(p.year, p.month, p.day);
  const wd = WEEKDAYS_SHORT[new Date(ts + 3.5 * 3600 * 1000).getUTCDay()];
  return `${wd} ${faDigits(j.jd)} ${JALALI_MONTHS[j.jm - 1]} — ساعت ${faDigits(`${pad2(p.hour)}:${pad2(p.minute)}`)}`;
}

export function faDate(value) {
  if (!value) return "";
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return String(value);
  const p = tehranParts(ts);
  const j = toJalaali(p.year, p.month, p.day);
  return faDigits(`${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`);
}

// ---------- سازندهٔ کارت (بدون خط جداکننده) ----------
// card("درخواست جلسهٔ جدید", [ ["👩‍🎓 هنرجو", "فاطمه"], "", ["📝 یادداشت", "…"] ], "⏳ لطفاً پاسخ دهید.")
// رشتهٔ "" = سطر خالی برای تنفس بین بخش‌های گزارش
export function card(title, rows = [], footer = "", opts = {}) {
  const lines = [`${opts.icon || "🎯"} ${BRAND} | ${title}`, ""];
  for (const r of rows) {
    if (typeof r === "string") lines.push(r);
    else if (Array.isArray(r)) {
      const [label, value] = r;
      const clean = String(label ?? "").replace(/\s+$/, "");
      lines.push(value === undefined || value === null || value === "" ? clean : `${clean} ${value}`);
    }
  }
  if (footer) lines.push("", footer);
  return lines.join("\n");
}

// ---------- کیبوردها (دودکمه‌ای بدون تکرار) ----------
const btnKey = (b) => `${b?.text ?? ""}|${b?.callback_data || b?.url || ""}`;

// حذف دکمه‌های تکراری (اولین نگهدارنده می‌ماند)
export function dedupeButtons(items) {
  const seen = new Set();
  const out = [];
  for (const b of items || []) {
    if (!b?.text) continue;
    const k = btnKey(b);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(b);
  }
  return out;
}

// pair(): اولویت با دو دکمه در هر ردیف؛ دکمهٔ تکراری ساخته نمی‌شود؛
// اگر آیتم آخر تک‌بماند، ردیف تک‌دکمه‌ای می‌پذیریم (نه تکرار «منو»)
export function pairButtons(items) {
  const rows = [];
  for (const b of dedupeButtons(items)) {
    const last = rows[rows.length - 1];
    if (last && last.length === 1) last.push(b);
    else rows.push([b]);
  }
  return rows;
}

export const btnMenu = { text: `${EMO.menu} منوی اصلی`, callback_data: "menu" };
export const btnHelp = { text: `${EMO.help} راهنما`, callback_data: "help" };
export const btnBack = (label, data) => ({ text: `${EMO.back} ${label}`, callback_data: data });
export const btnUrl = (label, url) => ({ text: label, url });
export const btnData = (label, data) => ({ text: label, callback_data: data });

// نقشهٔ «بازگشت واقعی به والد» — فقط برای زیربخش‌های واقعی
// (برچسب → مسیر فهرست والد)؛ بقیهٔ بخش‌ها سطح‌اول‌اند و فقط منو می‌گیرند
const PARENT_ROUTES = {
  "اساتید": "teachers",
  "دوره‌ها": "courses",
  "منابع": "resources",
  "خدمات": "services",
};

// کیبورد زیرمنو: ردیف‌های محتوا (دودکمه‌ای) + ردیف ناوبری پایانی
// ردیف ناوبری: [بازگشت به والد، منو] یا برای بخش‌های سطح‌اول [منو، راهنما]
// هر دو دکمهٔ تکراری با محتوا یا درون ناوبری حذف می‌شوند
export function subKbd(items, parent = null, { after = [] } = {}) {
  const rows = pairButtons([...(items || []), ...(after || [])]);
  const parentData = parent ? PARENT_ROUTES[parent] : null;
  const nav = dedupeButtons(
    parentData
      ? [btnBack(parent, parentData), btnMenu]
      : [btnMenu, btnHelp],
  );
  const seen = new Set(rows.flat().map(btnKey));
  const navClean = nav.filter((b) => !seen.has(btnKey(b)));
  if (navClean.length === 1) rows.push(navClean);
  else if (navClean.length >= 2) rows.push([navClean[0], navClean[1]]);
  return { inline_keyboard: rows.filter((r) => r.length) };
}

// ---------- یادآور تعاملی ----------
export function typingHint() { /* بله از chat action پشتیبانی قطعی ندارد؛ صرفاً feedback سریع کال‌بک کافی است */ }

// ---------- متن‌های مشترک ----------
export const TXT = {
  retry: `${EMO.err} دریافت اطلاعات در این لحظه ممکن نشد.\n\n${EMO.note} چند لحظه بعد دوباره تلاش کنید؛ اگر ادامه داشت، از ${EMO.support} پشتیبانی خبر بدهید تا فوری پیگیری کنیم.`,
  notFound: `${EMO.warn} این مورد در دسترس نیست یا حذف شده است.\n\n${EMO.note} از دکمه‌های زیر بخش موردنظر را دوباره باز کنید.`,
  soon: `${EMO.time} این قابلیت در حال فعال‌سازی است و به‌زودی در دسترس قرار می‌گیرد.\n\n${EMO.note} خبرش را از همین چت به شما اطلاع می‌دهیم.`,
  unknownCmd: `${EMO.warn} این دستور را نمی‌شناسم.\n\n${EMO.help} دستورهای فعال: /start · /menu · /me · /help · /about · /settings · /support\n${EMO.menu} از دکمه‌های زیر استفاده کن تا سریع‌تر به هدفت برسی.`,
  notLinked: (name) =>
    card(
      "اتصال حساب لازم است",
      [
        [`${EMO.info} ${name ? `${name} عزیز، ` : ""}برای استفاده از امکانات شخصی وُدّا، حساب خود را به این چت متصل کنید.`],
        "",
        [`${EMO.stats} با اتصال حساب چه چیزهایی فعال می‌شود:`],
        [`${EMO.sessions} جلسات — فهرست، جزئیات، یادآور و ورود به کلاس`],
        [`${EMO.wallet} کیف پول — موجودی، تراکنش‌ها و تسویه‌ها`],
        [`${EMO.inbox} درخواست‌ها — پذیرش و رد با یک لمس (استاد)`],
        [`${EMO.notif} اعلان‌ها — همهٔ رویدادهای حساب به‌صورت کارت`],
        [`${EMO.security} کد ورود (OTP) — بدون نیاز به پیامک`],
        "",
        [`${EMO.link} اتصال چند ثانیه بیشتر طول نمی‌کشد.`],
      ],
      "👇 از دکمهٔ زیر شروع کن",
      { icon: EMO.link },
    ),
};
