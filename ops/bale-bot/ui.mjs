// ============================================================
// ui.mjs — سیستم طراحی پیام ربات وُدّا
// ------------------------------------------------------------
// همهٔ متن‌ها و کیبوردها از اینجا ساخته می‌شوند تا ظاهر ربات
// کاملاً یکدست بماند:
//   • کارت استاندارد: هدر برند + جداکننده + ردیف‌های «ایموجی برچسب مقدار»
//   • اعداد فارسی، تاریخ شمسی، مبالغ با جداکنندهٔ هزارگان
//   • کیبوردها همیشه دودکمه‌ای (autoPair هیچ ردیف تک‌دکمه‌ای نمی‌گذارد)
// ============================================================

import {
  toJalaali,
  faDigits,
  JALALI_MONTHS,
} from "./calendar.mjs";

// ---------- جداکننده و برند ----------
export const SEP = "━━━━━━━━━━━━━━━━━━━━";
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

// ---------- سازندهٔ کارت ----------
// card("درخواست جلسهٔ جدید", [ ["👩‍🎓 هنرجو", "فاطمه"], ... ], "⏳ لطفاً پاسخ دهید.")
export function card(title, rows = [], footer = "", opts = {}) {
  const lines = [`${opts.icon || "🎯"} ${BRAND} | ${title}`, SEP];
  for (const r of rows) {
    if (typeof r === "string") lines.push(r);
    else if (Array.isArray(r)) {
      const [label, value] = r;
      const clean = String(label ?? "").replace(/\s+$/, "");
      lines.push(value === undefined || value === null || value === "" ? clean : `${clean} ${value}`);
    }
  }
  if (footer) {
    lines.push(SEP, footer);
  } else {
    lines.push(SEP);
  }
  return lines.join("\n");
}

// ---------- کیبوردها (همیشه دودکمه‌ای) ----------
// pair() آرایهٔ دکمه‌ها را دودوتاه می‌کند؛ ردیف آخر تک‌مانده با «منو» جفت می‌شود
export function pairButtons(items, { fillWithMenu = true } = {}) {
  const rows = [];
  for (let i = 0; i < items.length; i += 2) {
    if (items[i + 1]) rows.push([items[i], items[i + 1]]);
    else if (fillWithMenu) rows.push([items[i], { text: `${EMO.menu} منوی اصلی`, callback_data: "menu" }]);
    else rows.push([items[i]]);
  }
  return rows;
}

export const btnMenu = { text: `${EMO.menu} منوی اصلی`, callback_data: "menu" };
export const btnBack = (label, data) => ({ text: `${EMO.back} ${label}`, callback_data: data });
export const btnUrl = (label, url) => ({ text: label, url });
export const btnData = (label, data) => ({ text: label, callback_data: data });

// نقشهٔ «بازگشت به والد» — برچسب بخش → مسیر واقعی آن
const PARENT_ROUTES = {
  "اساتید": "teachers",
  "دوره‌ها": "courses",
  "منابع": "resources",
  "خدمات": "services",
  "جلسات": "sessions",
  "درخواست‌ها": "t_inbox",
  "اعلان‌ها": "notifs",
  "تنظیمات": "settings",
  "پشتیبانی": "support",
  "تیکت‌ها": "sup_list",
  "کیف پول": "wallet",
  "درباره": "about",
  "راهنما": "help",
  "منو": "menu",
};

// کیبورد زیرمنو: [بازگشت به والد، منو] + ردیف‌های محتوا
export function subKbd(items, parent = null, { after = [] } = {}) {
  const content = pairButtons(items);
  const tail = after.length ? pairButtons(after) : [];
  const navRow = parent
    ? [
        { text: `${EMO.back} بازگشت به ${parent}`, callback_data: PARENT_ROUTES[parent] || "menu" },
        btnMenu,
      ]
    : [btnMenu, { text: `${EMO.help} راهنما`, callback_data: "help" }];
  return { inline_keyboard: [...content, ...tail, navRow] };
}

// ---------- یادآور تعاملی ----------
export function typingHint() { /* بله از chat action پشتیبانی قطعی ندارد؛ صرفاً feedback سریع کال‌بک کافی است */ }

// ---------- متن‌های مشترک ----------
export const TXT = {
  retry: `${EMO.err} دریافت اطلاعات در این لحظه ممکن نشد.\n\n💡 چند لحظه بعد دوباره تلاش کنید؛ اگر ادامه داشت از ${EMO.support} پشتیبانی خبر بدهید.`,
  notFound: `${EMO.warn} این مورد در دسترس نیست یا حذف شده است.`,
  soon: `${EMO.time} این قابلیت در حال فعال‌سازی است و به‌زودی در دسترس قرار می‌گیرد.`,
  unknownCmd: `${EMO.warn} این دستور را نمی‌شناسم.\n\nاز دکمه‌های زیر استفاده کن تا سریع‌تر به هدفت برسی.`,
  notLinked: (name) =>
    card(
      "اتصال حساب لازم است",
      [
        [`${EMO.info} ${name ? `${name} عزیز، ` : ""}برای دیدن جلسات، کیف پول و گزارش‌های اختصاصی، حساب وُدّای خود را به این چت متصل کن.`],
        [`${EMO.link} اتصال فقط چند ثانیه طول می‌کشد.`],
      ],
      "👇 از دکمهٔ زیر شروع کن",
      { icon: EMO.link },
    ),
};
