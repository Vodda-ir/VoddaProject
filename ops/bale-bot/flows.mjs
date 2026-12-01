// ============================================================
// flows.mjs — همهٔ جریان‌های کاربر ربات وُدّا
// ------------------------------------------------------------
// هر جریان: کارت استاندارد + کیبورد دودکمه‌ای + پاسخ زندهٔ کال‌بک
// اتصال حساب سه‌لایه: ۱) deep link از اپ  ۲) تایپ شماره  ۳) مخاطب
// ============================================================

import {
  api,
  itemsOf,
  sendMessage,
  sendContact,
  logErr,
} from "./api.mjs";
import {
  EMO, BRAND, card, pairButtons, btnMenu, btnUrl, btnData, btnHelp,
  subKbd, faToman, faDigits, faDateTime, faDate, faClock,
  sessionStatus, txType, roleLabel, TXT, BOT_USER,
} from "./ui.mjs";

// ---------- پیکربندی تزریقی ----------
export const CTX = {
  cfg: {
    apiBase: "",
    siteUrl: "",
    appUrl: "",
    miniUrl: "",
    botUser: BOT_USER,
    channelChatId: "",
    adminChatId: "",
  },
  // ابزارهای عمومی که bot.mjs تزریق می‌کند
  alertAdmin: () => {}, // (title, detail) => Promise
};

// ---------- وضعیت ورودی‌های در انتظار ----------
const INPUT_TTL = 10 * 60 * 1000;
const pending = new Map(); // chatId -> {type, stage, data, since}

export function setPending(chatId, entry) {
  pending.set(String(chatId), { ...entry, since: Date.now() });
}
export function getPending(chatId) {
  const p = pending.get(String(chatId));
  if (!p) return null;
  if (Date.now() - p.since > INPUT_TTL) {
    pending.delete(String(chatId));
    return null;
  }
  return p;
}
export function clearPending(chatId) {
  pending.delete(String(chatId));
}
function prunePending() {
  const now = Date.now();
  for (const [k, v] of pending) if (now - v.since > INPUT_TTL) pending.delete(k);
}
setInterval(prunePending, 5 * 60 * 1000).unref?.();

// ---------- کش توکن نشست کاربر ----------
const sessionTokens = new Map(); // chatId -> {token, exp}
async function userToken(chatId) {
  const c = sessionTokens.get(String(chatId));
  if (c && c.exp > Date.now()) return c.token;
  const resp = await api("/bot/session", {
    method: "POST",
    body: { chat_id: chatId },
    secret: CTX.cfg.botSecret,
  });
  if (!resp?.token) throw new Error("session token missing");
  sessionTokens.set(String(chatId), { token: resp.token, exp: Date.now() + 9 * 60 * 1000 });
  return resp.token;
}
export function invalidateToken(chatId) {
  sessionTokens.delete(String(chatId));
}

// ---------- پ normalizاسیون شماره ----------
export function normalizePhone(raw) {
  let p = String(raw || "").replace(/[^\d+]/g, "");
  if (p.startsWith("+98")) p = `0${p.slice(3)}`;
  else if (p.startsWith("0098")) p = `0${p.slice(4)}`;
  else if (p.startsWith("98") && p.length === 12) p = `0${p.slice(2)}`;
  else if (p.startsWith("9") && p.length === 10) p = `0${p}`;
  return p;
}
export const validPhone = (p) => /^09\d{9}$/.test(p);

// ---------- lookup ----------
export async function lookup(chatId) {
  try {
    return await api(`/bot/lookup/${chatId}`, { secret: CTX.cfg.botSecret });
  } catch (e) {
    logErr(`[lookup] ${e.message}`);
    return null;
  }
}

// ---------- کیبورد منوی اصلی (reply) ----------
// همهٔ ردیف‌ها دودکمه‌ای و بدون هیچ دکمهٔ تکراری
export function mainReplyKeyboard(linked, role) {
  const rows = [];
  rows.push([{ text: "📖 خدمات وُدّا" }, { text: "🏠 خانه" }]);
  if (linked && role === "admin") {
    rows.push([{ text: "🛡️ پنل مدیریت" }, { text: "🔔 اعلان‌ها" }]);
    rows.push([{ text: "🆘 پشتیبانی" }, { text: "⚙️ تنظیمات" }]);
    rows.push([{ text: "🚀 مینی‌اپ وُدّا" }, { text: "ℹ️ دربارهٔ وُدّا" }]);
  } else if (linked && role === "teacher") {
    rows.push([{ text: "📥 درخواست‌های من" }, { text: "👨‍🏫 جلسات استاد" }]);
    rows.push([{ text: "💳 کیف پول" }, { text: "🔔 اعلان‌ها" }]);
    rows.push([{ text: "🆘 پشتیبانی" }, { text: "⚙️ تنظیمات" }]);
    rows.push([{ text: "🚀 مینی‌اپ وُدّا" }, { text: "ℹ️ دربارهٔ وُدّا" }]);
  } else if (linked) {
    rows.push([{ text: "📅 جلسات من" }, { text: "💳 کیف پول" }]);
    rows.push([{ text: "🔔 اعلان‌ها" }, { text: "📊 حساب من" }]);
    rows.push([{ text: "🆘 پشتیبانی" }, { text: "⚙️ تنظیمات" }]);
    rows.push([{ text: "🚀 مینی‌اپ وُدّا" }, { text: "ℹ️ دربارهٔ وُدّا" }]);
  } else {
    rows.push([{ text: "🔗 اتصال حساب وُدّا" }, { text: "🚀 مینی‌اپ وُدّا" }]);
    rows.push([{ text: "🆘 پشتیبانی" }, { text: "⚙️ تنظیمات" }]);
    rows.push([{ text: "ℹ️ دربارهٔ وُدّا" }]);
  }
  return { keyboard: rows, resize_keyboard: true };
}

// ---------- کارت منوی اصلی ----------
export function mainMenuText(linked, role, name) {
  if (!linked) {
    return card(
      "به وُدّا خوش آمدید 🌿",
      [
        [`${EMO.about} ${BRAND} پلتفرم آموزش قرآن و مداحی است؛ از یافتن استاد و دوره تا رزرو جلسه، فراخوان مراسم و کیف پول.`],
        "",
        [`${EMO.services} بخش‌های عمومی (بدون نیاز به اتصال):`],
        [`${EMO.teachers} اساتید — پروفایل و امتیاز برترین‌ها`],
        [`${EMO.courses} دوره‌ها — آموزش تخصصی قرآن و مداحی`],
        [`${EMO.resources} منابع — جزوات و محتوای رایگان`],
        [`${EMO.ceremonies} مراسم — فراخوان خدمات حضوری`],
        "",
        [`${EMO.link} با اتصال حساب، این امکانات هم فعال می‌شود:`],
        [`${EMO.sessions} جلسات و یادآورها · ${EMO.wallet} کیف پول · ${EMO.notif} اعلان‌ها · ${EMO.security} کد ورود`],
        "",
        [`${EMO.help} راهنمای کامل: /help`],
      ],
      "👇 برای شروع، حساب خود را متصل کنید",
      { icon: EMO.home },
    );
  }
  const r = roleLabel(role);
  return card(
    `سلام${name ? ` ${name}` : ""}! 🌿`,
    [
      [`${EMO.account} حساب شما متصل است — نقش: ${r}`],
      "",
      [`${EMO.menu} مسیرهای سریع از همین چت:`],
      [`${EMO.services} خدمات — اساتید، دوره‌ها، منابع و مراسم`],
      [`${EMO.sessions} جلسات من — فهرست، جزئیات و یادآورها`],
      [`${EMO.wallet} کیف پول — موجودی و آخرین تراکنش‌ها`],
      [`${EMO.notif} اعلان‌ها — همهٔ رویدادهای حساب`],
      [`${EMO.stats} حساب من — گزارش خلاصهٔ کامل`],
      [`${EMO.settings} تنظیمات — انتخاب گزارش‌های دلخواه`],
      [`${EMO.support} پشتیبانی — تیکت و گفتگوی مستقیم`],
      [`${EMO.mini} مینی‌اپ — وُدّای سبک در دل بله`],
      "",
      [`${EMO.stats} گزارش همهٔ رویدادها (ثبت، تأیید، پرداخت، تسویه و یادآور) به‌صورت کارت به همین چت ارسال می‌شود.`],
      [`${EMO.help} راهنما: /help · تنظیمات: /settings`],
    ],
    "👇 از کیبورد پایین چت یا دکمه‌های زیر استفاده کنید",
    { icon: EMO.home },
  );
}

export async function cbMenu(chatId) {
  const lk = await lookup(chatId);
  const text = mainMenuText(Boolean(lk?.linked), lk?.role, lk?.name);
  const kb = { reply_markup: mainReplyKeyboard(Boolean(lk?.linked), lk?.role) };
  return sendMessage(chatId, text, kb);
}

// ============================================================
// اتصال حساب
// ============================================================
export function linkMenuKbd() {
  return {
    inline_keyboard: pairButtons([
      btnData("📱 تایپ شمارهٔ تماس", "link_type"),
      btnData(`🔗 اتصال از اپ وُدّا`, "link_app"),
      btnData("📞 اشتراک مخاطب", "link_contact"),
      btnMenu,
    ]),
  };
}

export async function sendLinkMenu(chatId) {
  const text = card(
    "اتصال حساب وُدّا",
    [
      [`${EMO.link} با اتصال حساب، گزارش کامل حساب شما به همین چت می‌آید:`],
      "",
      [`${EMO.sessions} جلسات — ثبت، تأیید، یادآور ۲۴ و ۱ ساعت و ورود به کلاس`],
      [`${EMO.wallet} مالی — تراکنش‌ها، پرداخت‌ها و تسویه‌حساب‌ها`],
      [`${EMO.inbox} درخواست‌ها — فراخوان مراسم و درخواست جلسه با دکمهٔ پذیرش/رد`],
      [`${EMO.support} پشتیبانی — ثبت تیکت و پاسخ درون‌چت`],
      [`${EMO.security} امنیت — کد ورود (OTP) و هشدار ورود جدید`],
      "",
      [`${EMO.phone} سه راه اتصال دارید؛ نتیجهٔ هر سه یکسان است:`],
      [`${EMO.app} ۱) اتصال از اپ — یک لمس، بدون تایپ (پیشنهادی)`],
      [`${EMO.phone} ۲) تایپ شماره — شمارهٔ ثبت‌شدهٔ خود را بفرستید`],
      [`${EMO.phone} ۳) مخاطب — ارسال خودکار شماره از دکمهٔ پایین چت`],
      "",
      [`${EMO.note} شماره باید دقیقاً با شمارهٔ ثبت‌شده در وُدّا یکی باشد.`],
    ],
    "👇 یکی از راه‌های اتصال را انتخاب کنید",
    { icon: EMO.link },
  );
  return sendMessage(chatId, text, { reply_markup: linkMenuKbd() });
}

export async function cbLink(chatId) {
  const lk = await lookup(chatId);
  if (lk?.linked) return renderMe(chatId, lk);
  return sendLinkMenu(chatId);
}

export async function cbLinkType(chatId) {
  setPending(chatId, { type: "phone" });
  const text = card(
    "تایپ شمارهٔ تماس",
    [
      [`${EMO.phone} لطفاً شمارهٔ موبایل حساب وُدّای خود را بنویسید و ارسال کنید.`],
      "",
      [`${EMO.note} قالب درست: ۰۹۱۲۳۴۵۶۷۸۹`],
      [`${EMO.ok} هر دو قالب ۰۹… و +۹۸۹… پذیرفته می‌شود.`],
      [`${EMO.warn} اگر شماره در وُدّا ثبت‌نشده باشد، اتصال انجام نمی‌شود؛ اول در اپ ثبت‌نام کنید.`],
      "",
      [`${EMO.cancel} انصراف: دکمهٔ «🏠 منوی اصلی» پایین چت.`],
    ],
    "👇 شماره را بنویسید و ارسال کنید",
    { icon: EMO.phone },
  );
  return sendMessage(chatId, text);
}

export async function cbLinkContact(chatId) {
  const kb = {
    keyboard: [[{ text: "📞 اشتراک‌گذاری شمارهٔ تماس", request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
  const text = card(
    "اشتراک مخاطب",
    [
      [`${EMO.phone} ساده‌ترین راه بدون تایپ شماره:`],
      [`${EMO.ok} دکمهٔ «اشتراک‌گذاری شمارهٔ تماس» در پایین صفحه را بزنید تا شماره به‌صورت خودکار ارسال شود.`],
      "",
      [`${EMO.warn} اگر این دکمه در نسخهٔ بلهٔ شما ظاهر نشد یا کار نکرد:`],
      [`${EMO.phone} از «تایپ شماره» استفاده کنید؛ یا`],
      [`${EMO.app} از «اتصال از اپ وُدّا» با یک لمس وصل شوید.`],
    ],
    "👇 منتظر مخاطب شما هستیم",
    { icon: EMO.phone },
  );
  return sendMessage(chatId, text, { reply_markup: kb });
}

export async function cbLinkApp(chatId) {
  const text = card(
    "اتصال از اپ وُدّا",
    [
      [`${EMO.app} سریع‌ترین و مطمئن‌ترین راه اتصال، از داخل خودِ اپ است:`],
      "",
      [`${EMO.note} مسیر: اپ وُدّا → پروفایل / تنظیمات → «اتصال به بله»`],
      [`${EMO.ok} با یک لمس، لینک اختصاصی ساخته می‌شود و اتصال بدون تایپ هیچ شماره‌ای انجام می‌شود.`],
      [`${EMO.security} لینک یک‌بارمصرف است و پس از استفاده منقضی می‌شود.`],
      "",
      [`${EMO.link} لینک مستقیم ربات برای اشتراک‌گذاری با دوستان:`],
      [`ble.ir/${CTX.cfg.botUser}`],
    ],
    "👇 اپ را باز کنید یا از دکمهٔ زیر وارد شوید",
    { icon: EMO.app },
  );
  return sendMessage(chatId, text, {
    reply_markup: {
      inline_keyboard: pairButtons([
        btnUrl(`${EMO.app} بازکردن اپ وُدّا`, CTX.cfg.appUrl),
        btnMenu,
      ]),
    },
  });
}

// پردازش شمارهٔ تایپ‌شده یا مخاطب اشتراکی
export async function handlePhone(chatId, phoneRaw) {
  const phone = normalizePhone(phoneRaw);
  if (!validPhone(phone)) {
    return sendMessage(
      chatId,
      card(
        "شماره نامعتبر",
        [
          [`${EMO.warn} قالب شمارهٔ ارسالی درست نیست.`],
          [`${EMO.note} قالب درست: ۰۹۱۲۳۴۵۶۷۸۹ — فقط عدد و بدون فاصله.`],
          "",
          [`${EMO.phone} دوباره شماره را بنویسید و ارسال کنید؛ یا از دکمهٔ «اشتراک مخاطب» یا «اتصال از اپ» استفاده کنید.`],
        ],
        "👇 منتظر شمارهٔ درست هستیم",
        { icon: EMO.phone },
      ),
    );
  }
  let resp;
  try {
    resp = await api("/bot/link", {
      method: "POST",
      body: { chat_id: chatId, phone },
      secret: CTX.cfg.botSecret,
    });
  } catch (e) {
    logErr(`[link] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  clearPending(chatId);
  invalidateToken(chatId);
  if (resp?.status === "linked") return sendLinkedWelcome(chatId, resp);
  if (resp?.status === "user_not_found") {
    return sendMessage(
      chatId,
      card(
        "حسابی با این شماره پیدا نشد",
        [
          [`${EMO.warn} با شمارهٔ ${faDigits(phone)} حساب فعالی در وُدّا ثبت نشده است.`],
          "",
          [`${EMO.note} دو حالت ممکن است:`],
          [`${EMO.app} هنوز در اپ وُدّا ثبت‌نام نکرده‌اید — ابتدا ثبت‌نام کنید.`],
          [`${EMO.phone} با شمارهٔ دیگری ثبت‌نام کرده‌اید — همان شماره را بفرستید.`],
          "",
          [`${EMO.link} بعد از ثبت‌نام، اتصال را همین‌جا تکرار کنید.`],
        ],
        "👇 ثبت‌نام از اپ",
        { icon: EMO.link },
      ),
      { reply_markup: { inline_keyboard: pairButtons([btnUrl(`${EMO.app} ثبت‌نام در اپ وُدّا`, CTX.cfg.appUrl), btnMenu]) } },
    );
  }
  return sendMessage(chatId, TXT.retry);
}

export async function sendLinkedWelcome(chatId, linkResp = {}) {
  const name = linkResp.name || "";
  const role = linkResp.role || "learner";
  const r = roleLabel(role);
  const text = card(
    "اتصال انجام شد 🎉",
    [
      [`${EMO.ok} ${name ? `${name} عزیز، ` : ""}حساب وُدّای شما با موفقیت به این چت متصل شد.`],
      [`${EMO.account} نقش شما: ${r}`],
      "",
      [`${EMO.stats} از این لحظه این گزارش‌ها به‌صورت کارت به همین چت می‌آید:`],
      [`${EMO.sessions} جلسات — ثبت، تأیید، یادآور ۲۴ و ۱ ساعت پیش از شروع`],
      [`${EMO.wallet} مالی — پرداخت‌های موفق و تسویه‌حساب‌ها`],
      [`${EMO.inbox} درخواست‌ها — با دکمه‌های پذیرش/رد مستقیم روی کارت`],
      [`${EMO.security} امنیت — کد ورود (OTP) و هشدار ورود جدید`],
      "",
      [`${EMO.settings} کدام گزارش‌ها بیاید؟ از بخش «⚙️ تنظیمات» انتخاب کنید.`],
      [`${EMO.mini} مینی‌اپ وُدّا هم اکنون برای شما فعال است.`],
    ],
    "👇 منوی اصلی باز شد؛ از کیبورد پایین چت استفاده کنید",
    { icon: EMO.link },
  );
  await sendMessage(chatId, text);
  return cbMenu(chatId);
}

export async function handleDeepLinkToken(chatId, token) {
  // LNK-<token> از اپ وُدّا
  let resp;
  try {
    resp = await api("/bot/link-token", {
      method: "POST",
      body: { token, chat_id: chatId },
      secret: CTX.cfg.botSecret,
    });
  } catch (e) {
    logErr(`[link-token] ${e.message}`);
    if (e.status === 400 || e.status === 404) {
      const text = card(
        "لینک اتصال منقضی شد",
        [
          [`${EMO.warn} این لینک یک‌بارمصرف اعتبار خود را از دست داده است (منقضی یا قبلاً استفاده‌شده).`],
          "",
          [`${EMO.note} دو راه دارید:`],
          [`${EMO.app} از اپ وُدّا یک لینک تازه بگیرید (پروفایل → اتصال به بله).`],
          [`${EMO.phone} همین‌جا با «تایپ شماره» یا «مخاطب» وصل شوید.`],
        ],
        "👇 ادامه از دکمه‌های زیر",
        { icon: EMO.link },
      );
      return sendMessage(chatId, text, { reply_markup: linkMenuKbd() });
    }
    return sendMessage(chatId, TXT.retry);
  }
  invalidateToken(chatId);
  if (resp?.status === "linked") return sendLinkedWelcome(chatId, resp);
  return sendLinkMenu(chatId);
}

export async function cbUnlink(chatId) {
  let ok = true;
  try {
    await api("/bot/unlink", { method: "POST", body: { chat_id: chatId }, secret: CTX.cfg.botSecret });
  } catch (e) {
    ok = false;
    logErr(`[unlink] ${e.message}`);
  }
  if (!ok) return sendMessage(chatId, TXT.retry);
  invalidateToken(chatId);
  const text = card(
    "اتصال قطع شد",
    [
      [`${EMO.cancel} اطلاع‌رسانی وُدّا برای این چت متوقف شد.`],
      [`${EMO.warn} از این لحظه یادآور جلسات، کد ورود و گزارش‌های مالی به این چت نمی‌آید.`],
      "",
      [`${EMO.security} توصیه می‌شود برای پیگیری حساب، دوباره متصل شوید.`],
      [`${EMO.link} هر وقت خواستید: منوی اصلی → «🔗 اتصال حساب وُدّا»`],
    ],
    "👇 با کیبورد پایین چت ادامه دهید",
    { icon: EMO.settings },
  );
  return sendMessage(chatId, text, { reply_markup: mainReplyKeyboard(false) });
}

// ============================================================
// حساب من
// ============================================================
export async function renderMe(chatId, lookupResp = null) {
  let d;
  try {
    d = await api(`/bot/digest/${chatId}`, { secret: CTX.cfg.botSecret });
  } catch (e) {
    logErr(`[digest] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const role = d?.role || lookupResp?.role || "";
  const name = d?.name || lookupResp?.name || "";
  const rows = [
    [`${EMO.account} گزارش خلاصهٔ حساب شما در وُدّا`],
    "",
    [`${EMO.note} نام: ${name || "—"}`],
    [`${EMO.services} نقش: ${roleLabel(role)}`],
    "",
    [`${EMO.stats} وضعیت فعلی:`],
  ];
  if (d?.wallet_balance != null) rows.push([`${EMO.wallet} موجودی کیف پول: ${faToman(d.wallet_balance)}`]);
  if (d?.unseen_requests) rows.push([`${EMO.inbox} درخواست‌های بی‌پاسخ: ${faDigits(d.unseen_requests)}`]);
  if (d?.unread_notifications) rows.push([`${EMO.notif} اعلان‌های نخوانده: ${faDigits(d.unread_notifications)}`]);
  // پنل مدیریت — موردهای در انتظار رسیدگی هر بخش، با نمایشگر قرمز
  const ap = d?.admin_pending;
  if (ap) {
    rows.push("");
    rows.push([`${EMO.admin} موردهای در انتظار رسیدگی پنل مدیریت:`]);
    const admRows = [
      [EMO.disputes, "اختلاف جلسات", ap.open_disputes],
      [EMO.withdrawals, "برداشت‌ها", ap.pending_withdrawals],
      [EMO.teachers, "اساتید در انتظار", ap.pending_teachers],
      [EMO.services, "خدمات در انتظار", ap.pending_services],
      [EMO.support, "تیکت‌های پشتیبانی", ap.staff_unread],
      [EMO.contact, "پیام‌های تماس جدید", ap.new_support],
    ];
    for (const [icon, label, value] of admRows) {
      const n = Math.max(0, Number(value) || 0);
      if (n > 0) rows.push([`${icon} ${label}: 🔴 ${faDigits(n)}`]);
    }
    if (Number(ap.open_tickets) > 0) rows.push([`${EMO.chat} تیکت‌های بدون پاسخ: 🔴 ${faDigits(ap.open_tickets)}`]);
    const admTotal = Math.max(0, Number(ap.total) || 0);
    rows.push([admTotal > 0 ? `${EMO.warn} با دکمهٔ «🛡️ پنل مدیریت» جزئیات هر بخش را ببینید.` : `${EMO.ok} همهٔ بخش‌های مدیریت مرتب است.`]);
  }
  if (!d?.wallet_balance && !d?.unseen_requests && !d?.unread_notifications && !d?.admin_pending) {
    rows.push([`${EMO.ok} همه‌چیز مرتب است؛ مورد فوری‌ای نیست.`]);
  }
  const upcoming = Array.isArray(d?.upcoming) ? d.upcoming : [];
  rows.push("");
  if (upcoming.length) {
    rows.push([`${EMO.sessions} جلسات پیش‌رو (${faDigits(upcoming.length)} جلسه):`]);
    upcoming.slice(0, 3).forEach((s, i) => {
      rows.push([`${faDigits(i + 1)}) ${EMO.today} ${s?.title || "جلسه"}`]);
      rows.push([`   ${EMO.time} ${faDateTime(s?.scheduled_at)} · ${sessionStatus(s?.status)}`]);
    });
  } else {
    rows.push([`${EMO.sessions} جلسهٔ پیش‌روی ثبت‌شده ندارید.`]);
    rows.push([`${EMO.note} برای رزرو، از اپ وُدّا استاد و خدمت انتخاب کنید.`]);
  }
  rows.push("");
  rows.push([`${EMO.stats} گزارش همهٔ رویدادها (تأیید، پرداخت، تسویه، یادآور) به‌صورت کارت به همین چت ارسال می‌شود.`]);
  const text = card("حساب من", rows, "👇 بخش موردنظر را انتخاب کنید", { icon: EMO.account });
  const items = [];
  if (role === "admin") {
    items.push(btnData(`${EMO.admin} پنل مدیریت`, "admin"), btnData(`${EMO.notif} اعلان‌ها`, "notifs"));
  } else if (role === "teacher") {
    items.push(btnData(`${EMO.inbox} درخواست‌ها`, "t_inbox"), btnData(`${EMO.wallet} کیف پول`, "wallet"));
  } else {
    items.push(btnData(`${EMO.sessions} جلسات من`, "sessions"), btnData(`${EMO.wallet} کیف پول`, "wallet"));
  }
  items.push(btnData(`${EMO.settings} تنظیمات`, "settings"));
  return sendMessage(chatId, text, { reply_markup: subKbd(items) });
}

export async function cbMe(chatId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  return renderMe(chatId, lk);
}

// ============================================================
// خدمات — اساتید
// ============================================================
function teacherName(t) {
  return t?.name || t?.title || t?.full_name || t?.displayName || (t?.user ? t.user.name || t.user.full_name || t.user.title : "") || "استاد";
}
function teacherId(t) {
  const id = t?.id ?? t?.teacher_id ?? t?.user?.id;
  return id === undefined || id === null ? null : String(id);
}
function stars(r) {
  const n = Math.round(Number(r) || 0);
  return `${"⭐".repeat(Math.max(0, Math.min(5, n))) || "—"} ${Number(r) ? faDigits(Number(r).toFixed(1)) : ""}`.trim();
}

export async function cbTeachers(chatId) {
  let resp;
  try {
    resp = await api("/teachers?limit=8");
  } catch (e) {
    logErr(`[teachers] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const list = itemsOf(resp).filter((t) => teacherId(t) !== null);
  if (!list.length) {
    return sendMessage(chatId, card("اساتید وُدّا", [[`${EMO.warn} فعلاً استادی برای نمایش نیست.`], [`${EMO.note} به‌زودی برترین اساتید قرآن و مداحی معرفی می‌شوند.`]], "", { icon: EMO.teachers }), { reply_markup: subKbd([]) });
  }
  const rows = [
    [`${EMO.teachers} برترین اساتید قرآن و مداحی وُدّا`],
    [`${EMO.stats} نمایش ${faDigits(Math.min(8, list.length))} استاد برتر`],
    "",
    [`${EMO.note} برای دیدن پروفایل کامل (امتیاز، شهر، شرح و رزرو)، استاد را انتخاب کنید:`],
  ];
  const items = list.slice(0, 8).map((t) => btnData(teacherName(t), `teacher:${teacherId(t)}`));
  const text = card("اساتید قرآن و مداحی", rows, "", { icon: EMO.teachers });
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "اساتید") });
}

export async function cbTeacher(chatId, id) {
  let t;
  try {
    t = await api(`/teachers/${id}`);
  } catch (e) {
    if (e.status === 404) return sendMessage(chatId, TXT.notFound, { reply_markup: subKbd([]) });
    logErr(`[teacher] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const d = t && typeof t === "object" && !Array.isArray(t) ? t : {};
  const rows = [
    [`${EMO.teachers} پروفایل استاد`],
    "",
  ];
  const rate = d.rating ?? d.rate;
  if (rate !== undefined && rate !== null && rate !== "") rows.push([`${EMO.rate} امتیاز: ${stars(rate)}`]);
  const city = d.city || d.location;
  if (city) rows.push([`${EMO.city} شهر: ${city}`]);
  const bio = d.bio || d.short_bio || d.description;
  if (bio) {
    rows.push("");
    rows.push([`${EMO.note} معرفی:`]);
    rows.push([`${String(bio).slice(0, 350)}`]);
  }
  rows.push("");
  rows.push([`${EMO.sessions} نحوهٔ رزرو: انتخاب خدمت و زمان در اپ وُدّا؛ پس از ثبت، وضعیت و یادآور جلسه به همین چت گزارش می‌شود.`]);
  const text = card(`${teacherName(d)}`, rows, "👇 گزینهٔ موردنظر", { icon: EMO.teachers });
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnUrl(`${EMO.app} پروفایل کامل و رزرو`, `${CTX.cfg.appUrl}/app/teacher/${id}`)],
      "اساتید",
    ),
  });
}

// ============================================================
// خدمات — دوره‌ها
// ============================================================
function courseTitle(c) {
  return c?.title || c?.name || "دوره";
}

export async function cbCourses(chatId) {
  let resp;
  try {
    resp = await api("/courses?limit=8");
  } catch (e) {
    logErr(`[courses] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const list = itemsOf(resp).filter((c) => c?.id !== undefined && c?.id !== null);
  if (!list.length) {
    return sendMessage(chatId, card("دوره‌های آموزشی", [[`${EMO.warn} فعلاً دوره‌ای برای نمایش نیست.`]], "", { icon: EMO.courses }), { reply_markup: subKbd([]) });
  }
  const items = list.slice(0, 8).map((c) => btnData(courseTitle(c), `course:${c.id}`));
  const text = card(
    "دوره‌های آموزشی",
    [
      [`${EMO.courses} دوره‌های تخصصی قرآن و مداحی با اساتید برتر.`],
      [`${EMO.stats} نمایش ${faDigits(Math.min(8, list.length))} دوره`],
      "",
      [`${EMO.note} یک دوره را برای دیدن جزئیات (شهریه، ظرفیت و شرح) انتخاب کنید:`],
    ],
    "",
    { icon: EMO.courses },
  );
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "دوره‌ها") });
}

export async function cbCourse(chatId, id) {
  let c;
  try {
    c = await api(`/courses/${id}`);
  } catch (e) {
    if (e.status === 404) return sendMessage(chatId, TXT.notFound, { reply_markup: subKbd([]) });
    logErr(`[course] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const d = c && typeof c === "object" && !Array.isArray(c) ? c : {};
  const rows = [];
  const desc = d.description || d.summary;
  if (desc) {
    rows.push([`${EMO.note} دربارهٔ دوره:`]);
    rows.push([`${String(desc).slice(0, 500)}`]);
    rows.push("");
  }
  rows.push([`${EMO.stats} مشخصات:`]);
  if (d.price != null && d.price !== "") rows.push([`${EMO.money} شهریه: ${faToman(d.price)}`]);
  if (d.capacity != null) rows.push([`${EMO.stats} ظرفیت: ${faDigits(d.capacity)} نفر`]);
  rows.push([`${EMO.app} ثبت‌نام از اپ وُدّا انجام می‌شود؛ پس از ثبت‌نام، جلسات دوره در بخش «جلسات من» دیده می‌شود.`]);
  const text = card(courseTitle(d), rows, "", { icon: EMO.courses });
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnUrl(`${EMO.app} مشاهده و ثبت‌نام در اپ`, `${CTX.cfg.appUrl}/app/courses/${id}`)],
      "دوره‌ها",
    ),
  });
}

// ============================================================
// خدمات — منابع
// ============================================================
function resourceTitle(r) {
  return r?.title || r?.name || "منبع";
}

export async function cbResources(chatId) {
  let resp;
  try {
    resp = await api("/resources");
  } catch (e) {
    logErr(`[resources] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const list = itemsOf(resp).filter((r) => r?.id !== undefined && r?.id !== null);
  if (!list.length) {
    return sendMessage(chatId, card("منابع آموزشی", [[`${EMO.warn} فعلاً منبعی برای نمایش نیست.`]], "", { icon: EMO.resources }), { reply_markup: subKbd([]) });
  }
  const items = list.slice(0, 8).map((r) => btnData(resourceTitle(r), `resource:${r.id}`));
  const text = card(
    "منابع آموزشی",
    [
      [`${EMO.resources} جزوات، صوت‌ها و محتوای آموزشی رایگان وُدّا.`],
      [`${EMO.stats} نمایش ${faDigits(Math.min(8, list.length))} منبع`],
      "",
      [`${EMO.note} یک منبع را برای مشاهده انتخاب کنید:`],
    ],
    "",
    { icon: EMO.resources },
  );
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "منابع") });
}

export async function cbResource(chatId, id) {
  let resp;
  try {
    resp = await api("/resources");
  } catch (e) {
    logErr(`[resource] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const item = itemsOf(resp).find((r) => String(r?.id) === String(id));
  if (!item) return sendMessage(chatId, TXT.notFound, { reply_markup: subKbd([]) });
  const rows = [];
  const desc = item.description || item.summary || item.text;
  if (desc) {
    rows.push([`${EMO.note} دربارهٔ این منبع:`]);
    rows.push([`${String(desc).slice(0, 600)}`]);
    rows.push("");
  }
  if (item.category) rows.push([`${EMO.services} دسته: ${item.category}`]);
  rows.push([`${EMO.web} برای مشاهدهٔ کامل، دکمهٔ زیر را باز کنید.`]);
  const text = card(resourceTitle(item), rows, "", { icon: EMO.resources });
  const url = item.url || item.link;
  const items = url ? [btnUrl(`${EMO.web} مشاهده منبع`, url)] : [];
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "منابع") });
}

// ============================================================
// خدمات — مراسم و فراخوان
// ============================================================
export async function cbCeremonies(chatId) {
  const text = card(
    "خدمات حضوری مراسم",
    [
      [`${EMO.ceremonies} وُدّا هماهنگی حضوری مراسم مذهبی را ممکن می‌کند؛ از مداح و قاری تا گروه تواشیح.`],
      "",
      [`${EMO.note} اگر برگزارکنندهٔ مراسم هستید:`],
      [`${EMO.inbox} در هاب فراخوان، درخواست ثبت کنید؛ پیشنهادها به‌صورت کارت به شما می‌رسد.`],
      "",
      [`${EMO.teacher} اگر استاد هستید:`],
      [`${EMO.inbox} فراخوان‌های جدید با دکمه‌های پذیرش/رد به همین چت می‌آید.`],
      "",
      [`${EMO.time} پاسخ سریع به فراخوان‌ها، شانس همکاری را بالا می‌برد.`],
    ],
    "👇 ثبت درخواست در هاب فراخوان",
    { icon: EMO.ceremonies },
  );
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnUrl(`${EMO.services} هاب فراخوان وُدّا`, `${CTX.cfg.appUrl}/app/dispatch`)],
      "خدمات",
    ),
  });
}

// ============================================================
// جلسات هنرجو
// ============================================================
let lastSessions = new Map(); // chatId -> list (برای جزئیات)

export async function cbSessions(chatId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let resp;
  try {
    resp = await api("/sessions", { token });
  } catch (e) {
    logErr(`[sessions] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const now = Date.now();
  const upcoming = itemsOf(resp)
    .filter((s) => {
      if (s?.status === "canceled" || s?.status === "done") return false;
      const t = Date.parse(s?.scheduled_at || "");
      return Number.isNaN(t) ? true : t >= now - 3600 * 1000;
    })
    .sort((a, b) => Date.parse(a?.scheduled_at || 0) - Date.parse(b?.scheduled_at || 0));
  lastSessions.set(String(chatId), upcoming);
  const rows = [];
  if (!upcoming.length) {
    rows.push([`${EMO.warn} جلسهٔ پیش‌روی ثبت‌شده‌ای ندارید.`]);
    rows.push("");
    rows.push([`${EMO.note} دو راه رزرو:`]);
    rows.push([`${EMO.app} در اپ وُدّا: استاد و خدمت را انتخاب و زمان پیشنهاد دهید.`]);
    rows.push([`${EMO.courses} برای دوره‌های گروهی، از بخش دوره‌ها ثبت‌نام کنید.`]);
    rows.push("");
    rows.push([`${EMO.stats} بعد از رزرو، وضعیت و یادآور جلسه به‌صورت کارت به همین چت می‌آید.`]);
  } else {
    rows.push([`${EMO.stats} خلاصه: ${faDigits(upcoming.length)} جلسهٔ پیش‌رو دارید.`]);
    rows.push("");
    upcoming.slice(0, 5).forEach((s, i) => {
      rows.push([`${faDigits(i + 1)}) ${EMO.today} ${s?.title || "جلسه"}`]);
      rows.push([`   ${EMO.time} ${faDateTime(s?.scheduled_at)}`]);
      rows.push([`   ${EMO.pending} وضعیت: ${sessionStatus(s?.status)}`]);
      rows.push("");
    });
    rows.push([`${EMO.note} برای جزئیات کامل (مبلغ، یادداشت و ورود به کلاس)، دکمهٔ «جزئیات» را بزنید.`]);
  }
  const items = upcoming.length
    ? upcoming.slice(0, 5).map((s) => btnData(`جزئیات: ${s?.title || `#${s.id}`}`, `session:${s.id}`))
    : [];
  const text = card("جلسات من", rows, upcoming.length ? "👇 برای جزئیات کامل انتخاب کنید" : "", { icon: EMO.sessions });
  return sendMessage(chatId, text, {
    reply_markup: subKbd(items, "جلسات", {
      after: [btnUrl(`${EMO.app} رزرو جلسهٔ جدید`, `${CTX.cfg.appUrl}/app/sessions`)],
    }),
  });
}

export async function cbSessionDetail(chatId, id) {
  const list = lastSessions.get(String(chatId)) || [];
  const s = list.find((x) => String(x?.id) === String(id));
  if (!s) return cbSessions(chatId);
  const rows = [
    [`${EMO.note} گزارش کامل جلسه`],
    "",
    [`${EMO.services} عنوان: ${s?.title || "جلسه"}`],
    [`${EMO.id} کد جلسه: ${faDigits(id)}`],
    [`${EMO.time} زمان: ${faDateTime(s?.scheduled_at)}`],
    [`${EMO.pending} وضعیت: ${sessionStatus(s?.status)}`],
  ];
  if (s?.price != null) rows.push([`${EMO.money} مبلغ: ${faToman(s.price)}`]);
  if (s?.note) rows.push([`${EMO.note} یادداشت: ${String(s.note).slice(0, 120)}`]);
  rows.push("");
  rows.push([`${EMO.vc} راهنمای ورود:`]);
  rows.push([`${EMO.time} اتاق جلسه ۱۵ دقیقه پیش از شروع باز می‌شود.`]);
  rows.push([`${EMO.app} ورود از اپ وُدّا → جلسات → همین جلسه.`]);
  rows.push("");
  rows.push([`${EMO.vc} اگر می‌خواهید جلسه با تماس صوتی/تصویری بله برگزار شود، دکمهٔ «برگزاری در بله» را بزنید؛ پیشنهاد به طرف مقابل می‌رود و با پذیرش او، مخاطب‌ها برای تماس به هر دو طرف می‌رسد.`]);
  rows.push([`${EMO.support} اگر مشکل در برگزاری داشتید (خطا، صداهای نادرست و…)، دکمهٔ کمک جلسه سه راه سریع پیشنهاد می‌دهد.`]);
  const text = card(`جلسه #${faDigits(id)}`, rows, "👇 گزینه‌های جلسه", { icon: EMO.sessions });
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [
        btnData(`${EMO.vc} برگزاری در بله`, `bcall:sel:${id}`),
        btnData(`${EMO.vc} مشکل در برگزاری؟`, `vcask:${id}`),
      ],
      "جلسات",
      { after: [btnData(`${EMO.sessions} همهٔ جلسات`, "sessions")] },
    ),
  });
}

// ============================================================
// صندوق استاد — درخواست‌های در انتظار پاسخ
// ============================================================
export async function cbInbox(chatId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let resp;
  try {
    resp = await api("/teacher/sessions", { token });
  } catch (e) {
    logErr(`[inbox] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const pendingList = itemsOf(resp).filter((s) => s?.status === "pending" && s?.id !== undefined).slice(0, 5);
  if (!pendingList.length) {
    const text = card(
      "درخواست‌های من",
      [
        [`${EMO.ok} درخواست جلسهٔ بی‌پاسخی ندارید؛ همه‌چیز مرتب است!`],
        "",
        [`${EMO.stats} درخواست‌های جدید بلافاصله به‌صورت کارت با دکمه‌های پذیرش/رد به همین چت می‌آید.`],
      ],
      "",
      { icon: EMO.inbox },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([]) });
  }
  const rows = [
    [`${EMO.inbox} ${faDigits(pendingList.length)} درخواست در انتظار پاسخ شماست:`],
    "",
  ];
  pendingList.forEach((s, i) => {
    rows.push([`${faDigits(i + 1)}) ${EMO.today} #${faDigits(s.id)} — ${s?.title || "جلسه"}`]);
    rows.push([`   ${EMO.time} ${faDateTime(s?.scheduled_at)}`]);
    rows.push("");
  });
  rows.push([`${EMO.ok} پذیرش یا رد هر درخواست را از دکمه‌های زیر انجام دهید.`]);
  rows.push([`${EMO.note} پاسخ هر درخواست بلافاصله به هنرجو اطلاع داده می‌شود.`]);
  const text = card("درخواست‌های من", rows, "⏳ پاسخ سریع، شانس برگزاری را بالا می‌برد", { icon: EMO.inbox });
  const items = [];
  for (const s of pendingList) {
    items.push(btnData(`${EMO.ok} پذیرش #${faDigits(s.id)}`, `accept:${s.id}`));
    items.push(btnData(`${EMO.err} رد #${faDigits(s.id)}`, `reject:${s.id}`));
  }
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "درخواست‌ها") });
}

export async function cbDecide(chatId, action, id) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const path = `/teacher/sessions/${id}/${action}`;
  let ok = false;
  try {
    await api(path, { method: "POST", body: { note: "" }, token });
    ok = true;
  } catch (e) {
    if ((e.status === 400 || e.status === 422) && action === "reject") {
      try {
        await api(path, { method: "POST", body: { note: "رد شده از طریق ربات وُدّا" }, token });
        ok = true;
      } catch (e2) {
        logErr(`[decide] ${e2.message}`);
      }
    } else {
      logErr(`[decide] ${e.message}`);
    }
  }
  if (!ok) {
    return sendMessage(
      chatId,
      card(
        "ثبت پاسخ ناموفق",
        [[`${EMO.err} پاسخ برای درخواست #${faDigits(id)} ثبت نشد؛ احتمالاً قبلاً پاسخ داده شده یا منقضی است.`]],
        "",
        { icon: EMO.inbox },
      ),
      { reply_markup: subKbd([]) },
    );
  }
  const ack =
    action === "accept"
      ? card(
          "درخواست پذیرفته شد ✅",
          [
            [`${EMO.ok} جلسهٔ #${faDigits(id)} با موفقیت تأیید شد.`],
            "",
            [`${EMO.stats} اقدامات بعدی:`],
            [`${EMO.notif} هنرجو به‌صورت خودکار مطلع می‌شود.`],
            [`${EMO.time} یادآور ۲۴ ساعت و ۱ ساعت پیش از جلسه به همین چت می‌آید.`],
            [`${EMO.vc} اتاق کلاس ۱۵ دقیقه پیش از شروع از اپ در دسترس است.`],
          ],
          "",
          { icon: EMO.sessions },
        )
      : card(
          "درخواست رد شد",
          [
            [`${EMO.cancel} جلسهٔ #${faDigits(id)} رد شد.`],
            "",
            [`${EMO.note} هنرجو می‌تواند زمان دیگری پیشنهاد دهد؛ درخواست بعدی مستقیم به همین چت می‌آید.`],
          ],
          "",
          { icon: EMO.inbox },
        );
  await sendMessage(chatId, ack);
  return cbInbox(chatId);
}

export async function cbTeacherSessions(chatId) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let resp;
  try {
    resp = await api("/teacher/sessions", { token });
  } catch (e) {
    logErr(`[t-sessions] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const now = Date.now();
  const upcoming = itemsOf(resp)
    .filter((s) => ["confirmed", "pending", "awaiting_payment"].includes(s?.status))
    .filter((s) => {
      const t = Date.parse(s?.scheduled_at || "");
      return Number.isNaN(t) ? true : t >= now - 3600 * 1000;
    })
    .sort((a, b) => Date.parse(a?.scheduled_at || 0) - Date.parse(b?.scheduled_at || 0))
    .slice(0, 6);
  const rows = [];
  if (!upcoming.length) {
    rows.push([`${EMO.warn} جلسهٔ پیش‌روی در تقویم شما نیست.`]);
    rows.push([`${EMO.note} درخواست‌های جدید به‌محض ثبت، به‌صورت کارت به همین چت می‌آید.`]);
  } else {
    rows.push([`${EMO.stats} برنامهٔ پیش‌روی شما (${faDigits(upcoming.length)} جلسه):`]);
    rows.push("");
    upcoming.forEach((s, i) => {
      rows.push([`${faDigits(i + 1)}) ${EMO.today} ${s?.title || "جلسه"}`]);
      rows.push([`   ${EMO.time} ${faDateTime(s?.scheduled_at)}`]);
      rows.push([`   ${EMO.pending} وضعیت: ${sessionStatus(s?.status)}`]);
      rows.push("");
    });
  }
  const text = card("جلسات استاد", rows, "", { icon: EMO.teachers });
  return sendMessage(chatId, text, { reply_markup: subKbd([], "جلسات") });
}

// ============================================================
// کیف پول
// ============================================================
export async function cbWallet(chatId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let resp;
  try {
    resp = await api("/wallet/transactions?limit=6", { token });
  } catch (e) {
    logErr(`[wallet] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const txs = itemsOf(resp, "transactions").slice(0, 6);
  const rows = [];
  try {
    const d = await api(`/bot/digest/${chatId}`, { secret: CTX.cfg.botSecret });
    if (d?.wallet_balance != null) {
      rows.push([`${EMO.money} موجودی فعلی: ${faToman(d.wallet_balance)}`]);
      rows.push("");
    }
  } catch {}
  if (!txs.length) {
    rows.push([`${EMO.warn} تراکنشی برای نمایش نیست.`]);
    rows.push([`${EMO.note} شارژ کیف پول از اپ وُدّا انجام می‌شود؛ رسید اینجا گزارش می‌شود.`]);
  } else {
    rows.push([`${EMO.receipt} ${faDigits(txs.length)} تراکنش اخیر:`]);
    rows.push("");
    txs.forEach((t, i) => {
      rows.push([`${faDigits(i + 1)}) ${EMO.money} ${faToman(t?.amount)}`]);
      rows.push([`   ${EMO.note} ${txType(t?.type)} · ${faDate(t?.created_at)}`]);
      rows.push("");
    });
    rows.push([`${EMO.note} نوع‌ها: 🟢 واریز · 🔴 برداشت · 🔵 پرداخت · ↩️ بازگشت · 🤝 تسویه`]);
  }
  const text = card("کیف پول", rows, "👇 گزارش کامل و رسیدها در اپ", { icon: EMO.wallet });
  return sendMessage(chatId, text, {
    reply_markup: subKbd([btnUrl(`${EMO.app} کیف پول کامل در اپ`, `${CTX.cfg.appUrl}/app/wallet`)], "کیف پول"),
  });
}

// ============================================================
// اعلان‌ها
// ============================================================
export async function cbNotifs(chatId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let resp;
  try {
    resp = await api("/notifications?limit=10", { token });
  } catch (e) {
    logErr(`[notifs] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const list = itemsOf(resp, "notifications").slice(0, 10);
  const unread = list.filter((n) => !n?.read).length;
  const rows = [];
  if (!list.length) {
    rows.push([`${EMO.ok} اعلانی ندارید؛ همه‌چیز مرتب است.`]);
    rows.push([`${EMO.stats} همهٔ رویدادهای حساب (تأیید جلسه، پرداخت، یادآور و…) از همین بخش قابل پیگیری است.`]);
  } else {
    rows.push([`${EMO.stats} خلاصه: ${faDigits(unread)} خوانده‌نشده از ${faDigits(list.length)} اعلان`]);
    rows.push("");
    list.forEach((n, i) => {
      rows.push([`${faDigits(i + 1)}) ${n?.read ? "🔸" : "🟠"} ${String(n?.title || "اعلان").slice(0, 60)}`]);
      rows.push([`   ${EMO.time} ${faDate(n?.created_at)}`]);
    });
    rows.push("");
    rows.push([`${EMO.note} برای مشاهدهٔ متن کامل، اعلان را از دکمه‌های زیر باز کنید.`]);
  }
  const items = list.map((n) => btnData(`${n?.read ? "📄" : "🟠"} ${String(n?.title || "").slice(0, 22)}`, `notif:${n.id}`));
  const text = card("اعلان‌ها", rows, list.length ? "👇 برای جزئیات، اعلان را انتخاب کنید" : "", { icon: EMO.notif });
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "اعلان‌ها") });
}

export async function cbNotifDetail(chatId, id) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let list;
  try {
    const resp = await api("/notifications?limit=30", { token });
    list = itemsOf(resp, "notifications");
  } catch (e) {
    logErr(`[notif] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const n = list.find((x) => String(x?.id) === String(id));
  if (!n) return cbNotifs(chatId);
  try {
    await api(`/notifications/${id}/read`, { method: "POST", token });
  } catch {}
  const rows = [
    [`${EMO.note} ${String(n?.body || "").slice(0, 600)}`],
    "",
    [`${EMO.time} زمان ارسال: ${faDateTime(n?.created_at)}`],
    [`${EMO.stats} همهٔ رویدادهای مشابه، به‌صورت خودکار به همین چت اطلاع داده می‌شود.`],
  ];
  const text = card(String(n?.title || "اعلان"), rows, "", { icon: EMO.notif });
  return sendMessage(chatId, text, { reply_markup: subKbd([btnData(`${EMO.notif} همهٔ اعلان‌ها`, "notifs")], "اعلان‌ها") });
}

// ============================================================
// تنظیمات و انتخاب گزارش‌ها
// ============================================================
export const PREF_LABELS = {
  sessions: `${EMO.sessions} جلسات و یادآورها`,
  financial: `${EMO.wallet} تراکنش‌ها و تسویه`,
  dispatch: `${EMO.inbox} فراخوان‌ها`,
  support: `${EMO.support} پشتیبانی`,
  otp: `${EMO.security} کد ورود و هشدار امنیتی`,
};

async function loadPrefs(chatId) {
  try {
    const resp = await api(`/bot/prefs/${chatId}`, { secret: CTX.cfg.botSecret });
    if (resp && typeof resp === "object" && resp.prefs) return resp.prefs;
    return null;
  } catch (e) {
    return null;
  }
}

export async function cbSettings(chatId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    const text = card(
      "تنظیمات",
      [
        [`${EMO.settings} تنظیمات گزارش‌ها پس از اتصال حساب فعال می‌شود.`],
        "",
        [`${EMO.note} با اتصال حساب می‌توانید انتخاب کنید کدام گزارش‌ها به این چت بیاید: جلسات، مالی، فراخوان‌ها، پشتیبانی و امنیت.`],
      ],
      "",
      { icon: EMO.settings },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([btnData(`${EMO.link} اتصال حساب`, "link")], "تنظیمات") });
  }
  const prefs = (await loadPrefs(chatId)) || {};
  const rows = [
    [`${EMO.settings} انتخاب کنید کدام گزارش‌ها به همین چت بیایند:`],
    "",
  ];
  for (const k of Object.keys(PREF_LABELS)) {
    const on = prefs[k] !== false; // پیش‌فرض روشن
    rows.push([`${on ? "🟢" : "⚪"} ${PREF_LABELS[k]}`]);
  }
  rows.push("");
  rows.push([`${EMO.note} توضیح بخش‌ها:`]);
  rows.push([`${EMO.sessions} جلسات — تأیید، یادآورها و وضعیت جلسات`]);
  rows.push([`${EMO.wallet} مالی — پرداخت‌های موفق و تسویه‌حساب‌ها`]);
  rows.push([`${EMO.inbox} فراخوان‌ها — پیشنهادهای خدمات مراسم`]);
  rows.push([`${EMO.support} پشتیبانی — پاسخ تیکت‌ها`]);
  rows.push([`${EMO.security} امنیت — کد ورود و هشدار ورود جدید`]);
  rows.push("");
  rows.push([`${EMO.link} قطع کامل اتصال: از بخش «🔗 اتصال حساب».`]);
  const text = card("تنظیمات گزارش‌ها", rows, "👇 برای تغییر هر بخش، روی آن بزنید", { icon: EMO.settings });
  const shortLabels = {
    sessions: "جلسات",
    financial: "مالی",
    dispatch: "فراخوان‌ها",
    support: "پشتیبانی",
    otp: "امنیت",
  };
  const items = Object.keys(PREF_LABELS).map((k) => btnData(`${prefs[k] !== false ? "🟢" : "⚪"} ${shortLabels[k]}`, `pref:${k}`));
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "تنظیمات") });
}

export async function cbPrefToggle(chatId, key) {
  if (!PREF_LABELS[key]) return cbSettings(chatId);
  const prefs = (await loadPrefs(chatId)) || {};
  const next = { ...prefs, [key]: prefs[key] === false };
  try {
    await api("/bot/prefs", { method: "POST", body: { chat_id: chatId, prefs: next }, secret: CTX.cfg.botSecret });
  } catch (e) {
    logErr(`[prefs] ${e.message}`);
    return sendMessage(chatId, TXT.soon);
  }
  return cbSettings(chatId);
}

// ============================================================
// پشتیبانی
// ============================================================
export async function cbSupport(chatId) {
  const lk = await lookup(chatId);
  const rows = [
    [`${EMO.support} تیم پشتیبانی وُدّا اینجاست.`],
    "",
    [`${EMO.chat} گفتگوی مستقیم — سؤال یا مشکل خود را در همین چت مطرح کنید؛ پاسخ به همین‌جا برمی‌گردد.`],
  ];
  if (lk?.linked) {
    rows.push([`${EMO.note} تیکت رسمی — پیگیری شماره‌دار؛ گفتگوی تیکت در اپ هم قابل مشاهده است.`]);
    rows.push("");
    rows.push([`${EMO.time} پاسخ‌گویی در ساعات کاری، معمولاً کمتر از ۲۴ ساعت.`]);
  } else {
    rows.push([`${EMO.link} برای تیکت و پیگیری کامل، ابتدا حساب خود را متصل کنید.`]);
  }
  const text = card("پشتیبانی وُدّا", rows, "👇 گزینهٔ موردنظر", { icon: EMO.support });
  const items = lk?.linked
    ? [btnData(`${EMO.note} تیکت جدید`, "sup_new"), btnData(`${EMO.receipt} تیکت‌های من`, "sup_list")]
    : [btnData(`${EMO.link} اتصال حساب`, "link"), btnData(`${EMO.chat} سؤال متداول`, "help")];
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "پشتیبانی") });
}

export async function cbSupportNew(chatId) {
  setPending(chatId, { type: "support", stage: "subject" });
  const text = card(
    "تیکت جدید",
    [
      [`${EMO.note} ثبت تیکت در دو گام انجام می‌شود:`],
      [`${EMO.id} گام ۱ — موضوع کوتاه (مثلاً: مشکل پرداخت جلسه)`],
      [`${EMO.chat} گام ۲ — شرح کامل مشکل یا سؤال`],
      "",
      [`${EMO.cancel} انصراف: دکمهٔ «🏠 منوی اصلی» پایین چت.`],
    ],
    "👇 موضوع را بفرستید",
    { icon: EMO.support },
  );
  return sendMessage(chatId, text);
}

export async function cbSupportList(chatId) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let resp;
  try {
    resp = await api("/support/tickets", { token });
  } catch (e) {
    logErr(`[tickets] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const list = itemsOf(resp, "tickets").slice(0, 8);
  if (!list.length) {
    const text = card(
      "تیکت‌های من",
      [
        [`${EMO.ok} تیکت بازی ندارید.`],
        "",
        [`${EMO.note} برای هر مشکل یا سؤال جدید، تیکت ثبت کنید؛ پیگیری شماره‌دار می‌شود و پاسخ به همین چت برمی‌گردد.`],
      ],
      "",
      { icon: EMO.support },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([btnData(`${EMO.note} تیکت جدید`, "sup_new")], "پشتیبانی") });
  }
  const rows = [[`${EMO.receipt} ${faDigits(list.length)} تیکت اخیر شما:`], ""];
  const items = [];
  list.forEach((t, i) => {
    const st = t?.status === "open" || t?.status === "in_progress" ? "🟢 باز" : "✅ بسته";
    rows.push([`${faDigits(i + 1)}) ${st} #${faDigits(t?.id)} — ${String(t?.subject || "").slice(0, 40)}`]);
    rows.push([`   ${EMO.time} ${faDate(t?.created_at || t?.updated_at)}`]);
    rows.push("");
    items.push(btnData(`💬 گفتگو #${faDigits(t?.id)}`, `sup_thread:${t.id}`));
  });
  rows.push([`${EMO.chat} برای دیدن گفتگو و پاسخ‌ها، تیکت را انتخاب کنید.`]);
  const text = card("تیکت‌های من", rows, "👇 برای گفتگو انتخاب کنید", { icon: EMO.support });
  return sendMessage(chatId, text, { reply_markup: subKbd(items, "تیکت‌ها") });
}

export async function cbSupportThread(chatId, id) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[session-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let t;
  try {
    t = await api(`/support/tickets/${id}`, { token });
  } catch (e) {
    logErr(`[ticket] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const msgs = itemsOf(t?.messages ?? t, "messages").slice(-5);
  const rows = [
    [`${EMO.note} موضوع: ${String(t?.subject || t?.ticket?.subject || "").slice(0, 60)}`],
    [`${EMO.id} کد تیکت: ${faDigits(id)}`],
    "",
    [`${EMO.chat} آخرین پیام‌های گفتگو:`],
    "",
  ];
  for (const m of msgs) {
    const who = m?.from_staff || m?.staff || m?.is_staff ? `${EMO.support} پشتیبانی` : `${EMO.learner} شما`;
    rows.push([who]);
    rows.push([`${String(m?.body || m?.text || "").slice(0, 160)}`]);
    rows.push("");
  }
  rows.push([`${EMO.chat} پاسخ شما بلافاصله به تیم پشتیبانی می‌رسد.`]);
  const text = card(`تیکت #${faDigits(id)}`, rows, "", { icon: EMO.support });
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnData(`${EMO.chat} پاسخ به این تیکت`, `sup_reply:${id}`)],
      "تیکت‌ها",
      { after: [btnData(`${EMO.receipt} همهٔ تیکت‌ها`, "sup_list")] },
    ),
  });
}

export async function cbSupportReply(chatId, id) {
  setPending(chatId, { type: "support_reply", data: { id } });
  const text = card(
    "پاسخ به تیکت",
    [[`${EMO.chat} متن پاسخ خود را بنویسید و ارسال کنید.`]],
    "",
    { icon: EMO.chat },
  );
  return sendMessage(chatId, text);
}

export async function cbSupportClose(chatId, id) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    return sendMessage(chatId, TXT.retry);
  }
  try {
    await api(`/support/tickets/${id}/close`, { method: "POST", body: {}, token });
  } catch (e) {
    logErr(`[close] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const text = card(
    "تیکت بسته شد ✅",
    [
      [`${EMO.ok} تیکت #${faDigits(id)} با موفقیت بسته شد.`],
      "",
      [`${EMO.note} اگر موضوع دیگری داشتید، تیکت جدید ثبت کنید؛ هر تیکت پیگیری مستقل خودش را دارد.`],
    ],
    "",
    { icon: EMO.support },
  );
  return sendMessage(chatId, text, { reply_markup: subKbd([btnData(`${EMO.note} تیکت جدید`, "sup_new")], "پشتیبانی") });
}

export async function handleSupportText(chatId, p, text) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    return sendMessage(chatId, TXT.retry);
  }
  if (p.stage === "subject") {
    setPending(chatId, { type: "support", stage: "body", data: { subject: text.slice(0, 120) } });
    const t = card(
      "موضوع ثبت شد",
      [
        [`${EMO.ok} موضوع تیکت ذخیره شد: ${text.slice(0, 60)}`],
        "",
        [`${EMO.chat} حالا گام ۲ — شرح کامل مشکل یا سؤال را بنویسید (می‌تواند چند خط باشد).`],
        [`${EMO.note} هرچه دقیق‌تر بنویسید، پاسخ سریع‌تر و کامل‌تر می‌رسد.`],
      ],
      "👇 شرح را بفرستید",
      { icon: EMO.note },
    );
    return sendMessage(chatId, t);
  }
  if (p.stage === "body") {
    clearPending(chatId);
    try {
      await api("/support/tickets", {
        method: "POST",
        body: { subject: p.data.subject, body: text.slice(0, 1500) },
        token,
      });
    } catch (e) {
      logErr(`[ticket-new] ${e.message}`);
      return sendMessage(chatId, TXT.retry);
    }
    const t = card(
      "تیکت ثبت شد ✅",
      [
        [`${EMO.ok} تیکت شما با موفقیت در سامانهٔ پشتیبانی وُدّا ثبت شد.`],
        [`${EMO.note} موضوع: ${String(p?.data?.subject || "").slice(0, 60)}`],
        "",
        [`${EMO.time} پاسخ پشتیبانی به همین چت و اپ ارسال می‌شود.`],
        [`${EMO.receipt} پیگیری از بخش «🧾 تیکت‌های من»`],
      ],
      "",
      { icon: EMO.support },
    );
    return sendMessage(chatId, t, { reply_markup: subKbd([btnData(`${EMO.receipt} تیکت‌های من`, "sup_list")], "پشتیبانی") });
  }
  return null;
}

export async function handleSupportReplyText(chatId, p, text) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    return sendMessage(chatId, TXT.retry);
  }
  clearPending(chatId);
  try {
    await api(`/support/tickets/${p.data.id}/messages`, {
      method: "POST",
      body: { body: text.slice(0, 1500) },
      token,
    });
  } catch (e) {
    logErr(`[ticket-reply] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const t = card(
    "پاسخ ارسال شد ✅",
    [
      [`${EMO.ok} پیام شما به پشتیبانی رسید.`],
      [`${EMO.time} پاسخ پشتیبانی به همین چت اطلاع داده می‌شود.`],
      "",
      [`${EMO.note} می‌توانید گفتگوی همین تیکت را دنبال کنید یا بعداً از بخش «🧾 تیکت‌های من» بازش کنید.`],
    ],
    "",
    { icon: EMO.chat },
  );
  return sendMessage(chatId, t, { reply_markup: subKbd([btnData(`${EMO.chat} گفتگوی تیکت`, `sup_thread:${p.data.id}`)], "پشتیبانی") });
}

// ============================================================
// مشکل در برگزاری جلسه (فاز C — واسطه‌گری بله)
// ============================================================
export async function cbVcAsk(chatId, sessionId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  // توکن جلسهٔ فوری از بک‌اند؛ اگر فعال نبود راهنمای جایگزین
  let resp;
  try {
    resp = await api("/bot/vc-token", {
      method: "POST",
      body: { session_id: sessionId, chat_id: chatId },
      secret: CTX.cfg.botSecret,
    });
  } catch (e) {
    logErr(`[vc-token] ${e.message}`);
    const text = card(
      "همراهی در مشکل جلسه",
      [
        [`${EMO.vc} برای حل مشکل جلسه، سه راه سریع دارید:`],
        "",
        [`${EMO.refresh} ۱) اتاق جلسه را ببندید و دوباره باز کنید — اغلب خطاها همین‌جا حل می‌شود.`],
        [`${EMO.vc} ۲) تماس تصویری بله — با یک دکمه، مخاطب طرف مقابل برایتان ارسال می‌شود.`],
        [`${EMO.support} ۳) تیکت پشتیبانی — فوری پیگیری می‌کنیم.`],
        "",
        [`${EMO.note} راهنمای قدم‌به‌قدم بعد از انتخاب، همین‌جا نمایش داده می‌شود.`],
      ],
      "",
      { icon: EMO.vc },
    );
    return sendMessage(chatId, text, {
      reply_markup: subKbd(
        [btnData(`${EMO.support} تیکت پشتیبانی`, "sup_new")],
        "جلسات",
        { after: [btnUrl(`${EMO.app} صفحهٔ جلسه در اپ`, `${CTX.cfg.appUrl}/app/sessions`)] },
      ),
    });
  }
  if (resp?.token) return runVcFlow(chatId, resp.token);
  return sendMessage(chatId, TXT.retry);
}

// اجرای جریان واسطه‌گری با توکن معتبر
export async function runVcFlow(chatId, vcToken) {
  let ctx;
  try {
    ctx = await api(`/bot/vc-context/${encodeURIComponent(vcToken)}`, { secret: CTX.cfg.botSecret });
  } catch (e) {
    logErr(`[vc-context] ${e.message}`);
    return sendMessage(chatId, TXT.soon);
  }
  const other = ctx?.other || {};
  const rows = [
    [`${EMO.vc} جلسهٔ فوری از طریق تماس تصویری بله`],
    "",
    [`${EMO.sessions} جلسه: ${ctx?.session?.title || "جلسه وُدّا"}`],
    [`${EMO.time} زمان: ${faDateTime(ctx?.session?.scheduled_at)}`],
    "",
    [`${EMO.note} راهنمای قدم‌به‌قدم:`],
    [`${EMO.id} ۱) کارت مخاطب «${other?.name || "طرف مقابل"}» در پیام بعدی ارسال می‌شود.`],
    [`${EMO.chat} ۲) روی کارت بزنید تا چت او در بله باز شود.`],
    [`${EMO.vc} ۳) از دکمهٔ تماس تصویری بله، تماس را شروع کنید.`],
    "",
    [`${EMO.refresh} اگر ترجیح می‌دهید، اتاق جلسهٔ وُدّا را دوباره امتحان کنید — گاهی خطا موقتی است.`],
    [`${EMO.note} هر دو طرف از این جریان مطلع شده‌اند.`],
  ];
  const text = card("جلسهٔ فوری از طریق بله", rows, "👇 گزینه‌های ادامه", { icon: EMO.vc });
  await sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnUrl(`${EMO.refresh} تلاش مجدد اتاق جلسه`, `${CTX.cfg.appUrl}/app/sessions`)],
      "جلسات",
      { after: [btnData(`${EMO.support} گزارش مشکل`, "sup_new")] },
    ),
  });
  if (other?.phone) {
    await sendContact(chatId, other.phone, other.name || "طرف مقابل جلسه");
  }
  return true;
}

// ============================================================
// برگزاری جلسه در بله (تماس صوتی/تصویری) — پیشنهاد دوطرفه با پذیرش اجباری
// ------------------------------------------------------------
//  • bcall:sel:<id>          → انتخاب نوع تماس (تصویری/صوتی)
//  • bcall:new:<id>:<kind>   → ثبت پیشنهاد از سمت هر دو طرف
//  • bcall:acc|rej:<id>      → پذیرش/ردِ طرف مقابل (از دکمه‌های کارت)
//  • bcall:wd:<id>           → پس گرفتن پیشنهاد توسط پیشنهاددهنده
// کارت‌های گزارشی «ثبت شد/تأیید شد/مخاطب» همه از صف رویدادهای بک‌اند می‌آیند؛
// اینجا فقط انتخاب، تأیید کوتاه و خطاهای دوست‌دار کاربر رندر می‌شود.
// ============================================================

// کارت خطای مشترک نقاط bcall — هر خطا توضیح دقیق دارد
function bcallErrorCard(chatId, sessionId, e) {
  const status = e?.status;
  let why = "خطای غیرمنتظره رخ داد؛ چند لحظه بعد دوباره تلاش کنید.";
  if (status === 409) why = "پیشنهاد فعلی دیگری روی این جلسه در جریان است یا وضعیت جلسه اجازهٔ پیشنهاد جدید نمی‌دهد.";
  else if (status === 403) why = "این پیشنهاد متعلق به خودتان است یا به این جلسه دسترسی ندارید.";
  else if (status === 404) why = "جلسه پیدا نشد؛ ممکن است لغو یا حذف شده باشد.";
  else if (status === 400 || status === 422) why = "درخواست کامل ثبت نشد؛ دوباره تلاش کنید.";
  const text = card(
    "ثبت پاسخ ناموفق",
    [
      [`${EMO.warn} پاسخ برای جلسهٔ #${faDigits(sessionId)} ثبت نشد.`],
      [`${EMO.note} ${why}`],
      [`${EMO.support} اگر مشکل ادامه داشت، تیکت پشتیبانی فوری پیگیری می‌کند.`],
    ],
    "",
    { icon: EMO.warn },
  );
  return sendMessage(chatId, text, {
    reply_markup: subKbd([btnData(`${EMO.support} تیکت پشتیبانی`, "sup_new")], "جلسات"),
  });
}

// انتخاب نوع تماس برای پیشنهاد برگزاری جلسه در بله
export async function cbBaleCallChoice(chatId, sessionId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  const text = card(
    "برگزاری جلسه در بله",
    [
      [`${EMO.vc} جلسهٔ #${faDigits(sessionId)} را از طریق تماس بله برگزار کنید.`],
      [`${EMO.vc} تماس تصویری: با تصویر زنده — نزدیک‌ترین حالت به کلاس واقعی.`],
      [`${EMO.phone} تماس صوتی: سبک و کم‌مصرف — مناسب اینترنت ضعیف.`],
      "",
      [`${EMO.note} پیشنهاد شما به طرف مقابل ارسال می‌شود؛ پس از پذیرش او، کارت مخاطب برای تماس به هر دو طرف می‌رسد.`],
    ],
    "👇 نوع تماس را انتخاب کنید",
    { icon: EMO.vc },
  );
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [
        btnData(`${EMO.vc} تماس تصویری`, `bcall:new:${sessionId}:video`),
        btnData(`${EMO.phone} تماس صوتی`, `bcall:new:${sessionId}:voice`),
      ],
      "جلسات",
    ),
  });
}

// ثبت پیشنهاد از سمت ربات (هر دو نقش)
export async function cbBaleCallPropose(chatId, sessionId, kind) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  if (kind !== "voice" && kind !== "video") kind = "video";
  let resp;
  try {
    resp = await api("/bot/bale-call/propose", {
      method: "POST",
      body: { chat_id: chatId, session_id: Number(sessionId), kind },
      secret: CTX.cfg.botSecret,
    });
  } catch (e) {
    logErr(`[bcall-propose] ${e.message}`);
    return bcallErrorCard(chatId, sessionId, e);
  }
  if (resp?.status === "pending") {
    const text = card(
      "پیشنهاد ارسال شد",
      [
        [`${EMO.ok} پیشنهاد برگزاری جلسهٔ #${faDigits(sessionId)} در بله ثبت شد.`],
        [`${EMO.time} پس از پذیرش طرف مقابل، کارت مخاطب برای تماس به چت شما می‌آید.`],
      ],
      "",
      { icon: EMO.vc },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([]) });
  }
  return sendMessage(chatId, TXT.retry);
}

// پذیرش/رد پیشنهاد از دکمه‌های کارت (طرف مقابل پیشنهاددهنده)
export async function cbBaleCallRespond(chatId, sessionId, accept) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  let resp;
  try {
    resp = await api("/bot/bale-call/answer", {
      method: "POST",
      body: { chat_id: chatId, session_id: Number(sessionId), accept: Boolean(accept) },
      secret: CTX.cfg.botSecret,
    });
  } catch (e) {
    logErr(`[bcall-respond] ${e.message}`);
    return bcallErrorCard(chatId, sessionId, e);
  }
  const st = resp?.status;
  if (st === "accepted" || st === "rejected") {
    const text = card(
      "پاسخ شما ثبت شد",
      [
        st === "accepted"
          ? [`${EMO.ok} پذیرش شما ثبت شد؛ کارت مخاطب طرف مقابل برای تماس در پیام بعدی می‌آید.`]
          : [`${EMO.err} ردِ پیشنهاد ثبت شد؛ به پیشنهاددهنده اطلاع داده می‌شود.`],
      ],
      "",
      { icon: EMO.vc },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([]) });
  }
  return sendMessage(chatId, TXT.retry);
}

// پس گرفتن پیشنهاد در انتظار (فقط پیشنهاددهنده)
export async function cbBaleCallWithdraw(chatId, sessionId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  let resp;
  try {
    resp = await api("/bot/bale-call/withdraw", {
      method: "POST",
      body: { chat_id: chatId, session_id: Number(sessionId) },
      secret: CTX.cfg.botSecret,
    });
  } catch (e) {
    logErr(`[bcall-withdraw] ${e.message}`);
    return bcallErrorCard(chatId, sessionId, e);
  }
  if (resp?.status === "canceled") {
    const text = card(
      "پیشنهاد پس گرفته شد",
      [
        [`${EMO.ok} پیشنهاد برگزاری جلسهٔ #${faDigits(sessionId)} در بله پس گرفته شد.`],
        [`${EMO.note} به طرف مقابل اطلاع داده شد؛ هر زمان می‌توانید دوباره پیشنهاد بدهید.`],
      ],
      "",
      { icon: EMO.vc },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([]) });
  }
  return sendMessage(chatId, TXT.retry);
}

// ============================================================
// امتیازدهی پس از جلسه
// ============================================================
export async function cbFeedback(chatId, sessionId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) return sendMessage(chatId, TXT.notLinked(lk?.name));
  const text = card(
    "امتیاز به جلسه",
    [
      [`${EMO.rate} تجربهٔ جلسهٔ #${faDigits(sessionId)} چطور بود؟`],
      "",
      [`${EMO.note} امتیاز شما مستقیم در پروفایل استاد ثبت می‌شود و به بهترشدن کیفیت آموزش و انتخاب استاد برای هنرجویان دیگر کمک می‌کند.`],
      [`${EMO.ok} امتیاز ثبت‌شده قابل ویرایش نیست؛ با دقت انتخاب کنید.`],
    ],
    "👇 تعداد ستاره را انتخاب کنید",
    { icon: EMO.rate },
  );
  const items = [
    btnData("⭐", `rate:${sessionId}:1`),
    btnData("⭐⭐", `rate:${sessionId}:2`),
    btnData("⭐⭐⭐", `rate:${sessionId}:3`),
    btnData("⭐⭐⭐⭐", `rate:${sessionId}:4`),
    btnData("⭐⭐⭐⭐⭐", `rate:${sessionId}:5`),
    btnMenu,
  ];
  return sendMessage(chatId, text, { reply_markup: { inline_keyboard: pairButtons(items) } });
}

export async function cbRate(chatId, sessionId, n) {
  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    return sendMessage(chatId, TXT.retry);
  }
  try {
    await api("/reviews", {
      method: "POST",
      body: { session_id: Number(sessionId), rating: Number(n) },
      token,
    });
  } catch (e) {
    logErr(`[rate] ${e.message}`);
    const text = card(
      "ثبت امتیاز ناموفق",
      [[`${EMO.warn} احتمالاً برای این جلسه قبلاً امتیاز ثبت کرده‌اید.`]],
      "",
      { icon: EMO.rate },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([]) });
  }
  const text = card(
    "امتیاز ثبت شد 🌟",
    [
      [`${EMO.ok} ${"⭐".repeat(Math.min(5, Number(n)))} برای جلسهٔ #${faDigits(sessionId)} ثبت شد.`],
      "",
      [`${EMO.about} از همراهی شما سپاسگزاریم؛ امتیازتان به استاد انگیزه می‌دهد و به جامعهٔ وُدّا در انتخاب بهتر کمک می‌کند.`],
      [`${EMO.sessions} جلسهٔ بعدی؟ از بخش «📅 جلسات من» یا رزرو جدید در اپ ادامه دهید.`],
    ],
    "",
    { icon: EMO.rate },
  );
  return sendMessage(chatId, text, { reply_markup: subKbd([]) });
}

// ============================================================
// مینی‌اپ
// ============================================================
export async function cbMini(chatId) {
  let resp;
  try {
    resp = await api("/bot/mini-session", {
      method: "POST",
      body: { chat_id: chatId },
      secret: CTX.cfg.botSecret,
    });
  } catch (e) {
    logErr(`[mini] ${e.message}`);
    const text = card(
      "مینی‌اپ وُدّا",
      [
        [`${EMO.mini} مینی‌اپ نسخهٔ سبک وُدّا در دل بله است؛ جلسات، کیف پول و اعلان‌ها بدون خروج از پیام‌رسان.`],
        "",
        [`${EMO.time} فعال‌سازی نهایی در حال انجام است؛ تا آن زمان از اپ اصلی استفاده کنید.`],
        [`${EMO.note} خبر فعال‌سازی به همین چت اطلاع داده می‌شود.`],
      ],
      "",
      { icon: EMO.mini },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([btnUrl(`${EMO.app} اپ کامل وُدّا`, CTX.cfg.appUrl)], null) });
  }
  const url = resp?.url || CTX.cfg.miniUrl;
  if (!url) return sendMessage(chatId, TXT.soon);
  const text = card(
    "مینی‌اپ وُدّا 🚀",
    [
      [`${EMO.mini} نسخهٔ سبک وُدّا در دل بله — بدون خروج از پیام‌رسان.`],
      "",
      [`${EMO.stats} چه چیزهایی در مینی‌اپ هست:`],
      [`${EMO.sessions} جلسات — فهرست و وضعیت`],
      [`${EMO.wallet} کیف پول — موجودی و تراکنش‌ها`],
      [`${EMO.notif} اعلان‌ها — همهٔ رویدادها`],
      "",
      [`${EMO.security} ورود خودکار با حساب متصل‌شدهٔ شما — بدون رمز و بدون کد.`],
      [`${EMO.app} امکانات کامل (رزرو، پرداخت، پروفایل) در اپ اصلی در دسترس است.`],
    ],
    "👇 برای باز شدن، دکمهٔ زیر را بزنید",
    { icon: EMO.mini },
  );
  return sendMessage(chatId, text, {
    reply_markup: subKbd([btnUrl(`${EMO.mini} بازکردن مینی‌اپ`, url)], null),
  });
}

// ============================================================
// راهنما و درباره
// ============================================================
export async function cbHelp(chatId) {
  const text = card(
    "راهنمای ربات وُدّا",
    [
      [`${EMO.link} اتصال حساب — سه راه: لینک از اپ (پیشنهادی)، تایپ شماره، مخاطب`],
      [`${EMO.services} خدمات — اساتید، دوره‌ها، منابع و مراسم؛ بدون اتصال هم فعال است`],
      [`${EMO.sessions} جلسات من — فهرست، جزئیات، ورود به کلاس و کمک جلسهٔ فوری`],
      [`${EMO.inbox} درخواست‌ها (استاد) — پذیرش/رد با یک لمس روی کارت`],
      [`${EMO.wallet} کیف پول — موجودی، آخرین تراکنش‌ها و تسویه‌ها`],
      [`${EMO.notif} اعلان‌ها — خواندن و پیگیری همهٔ رویدادها`],
      [`${EMO.rate} امتیازدهی — بعد از هر جلسه با ستاره (۱ تا ۵)`],
      [`${EMO.support} پشتیبانی — تیکت و گفتگوی کامل داخل چت`],
      [`${EMO.settings} تنظیمات — انتخاب گزارش‌های دلخواه`],
      [`${EMO.mini} مینی‌اپ — وُدّای سبک در دل بله`],
      "",
      [`${EMO.help} دستورهای فعال:`],
      [`${EMO.menu} /start · /menu · /me · /help · /about · /settings · /support · /unlink`],
      "",
      [`${EMO.note} هر دکمه‌ای که بزنید، پاسخ فوری می‌گیرید؛ هیچ مسیر بن‌بست ندارد.`],
    ],
    "👇 شروع سریع از دکمه‌های زیر",
    { icon: EMO.help },
  );
  return sendMessage(chatId, text, { reply_markup: subKbd([btnData(`${EMO.about} دربارهٔ وُدّا`, "about"), btnData(`${EMO.mini} مینی‌اپ`, "mini")], "راهنما") });
}

export async function cbAbout(chatId) {
  const text = card(
    "دربارهٔ وُدّا",
    [
      [`${EMO.about} ${BRAND} پلتفرم آموزش قرآن و مداحی است؛ پلی میان هنرجویان و برترین اساتید سراسر ایران.`],
      "",
      [`${EMO.stats} خدمات اصلی:`],
      [`${EMO.teachers} اتصال هنرجویان به اساتید برتر قرآن و مداحی`],
      [`${EMO.sessions} رزرو جلسات آنلاین با کلاس تصویری داخلی`],
      [`${EMO.ceremonies} فراخوان خدمات حضوری مراسم مذهبی`],
      [`${EMO.courses} دوره‌های تخصصی و منابع آموزشی`],
      [`${EMO.wallet} کیف پول و تسویهٔ شفاف با کارمزد مشخص`],
      "",
      [`${EMO.note} این ربات، همراه همیشه‌در دسترس وُدّاست: گزارش همهٔ رویدادهای حساب، یادآور جلسات و پشتیبانی درون‌چت.`],
      "",
      [`${EMO.web} وب‌سایت: ${CTX.cfg.siteUrl}`],
      [`${EMO.app} اپلیکیشن: ${CTX.cfg.appUrl}`],
    ],
    "👇 پیوندهای سریع",
    { icon: EMO.about },
  );
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnUrl(`${EMO.web} وب‌سایت وُدّا`, CTX.cfg.siteUrl), btnUrl(`${EMO.app} ورود به اپ`, CTX.cfg.appUrl)],
      "درباره",
    ),
  });
}

// ============================================================
// پنل مدیریت (نقش ادمین) — نمایشگر قرمز هر بخش + ورود به جزئیات
// ------------------------------------------------------------
// هر بخش پنل مدیریت یک شمارندهٔ در انتظار دارد؛ ادمین با یک نگاه
// می‌فهمد پیام برای کدام بخش است و با کلیک، فهرست همان بخش را
// همین‌جا در چت می‌بیند.
// ============================================================

const ADMIN_SECTIONS = [
  { key: "disputes", emoji: EMO.disputes, label: "اختلاف جلسات", field: "open_disputes", ack: "اختلاف‌ها…" },
  { key: "withdrawals", emoji: EMO.withdrawals, label: "برداشت‌ها", field: "pending_withdrawals", ack: "برداشت‌ها…" },
  { key: "teachers", emoji: EMO.teachers, label: "اساتید در انتظار", field: "pending_teachers", ack: "اساتید…" },
  { key: "services", emoji: EMO.services, label: "خدمات در انتظار", field: "pending_services", ack: "خدمات…" },
  { key: "tickets", emoji: EMO.support, label: "تیکت‌های پشتیبانی", field: "staff_unread", ack: "تیکت‌ها…" },
  { key: "contact", emoji: EMO.contact, label: "پیام‌های تماس جدید", field: "new_support", ack: "پیام‌های تماس…" },
];

const ADM_QUERY = {
  disputes: "/admin/disputes?limit=8",
  withdrawals: "/admin/withdrawals?status=pending&limit=8",
  teachers: "/admin/teachers?status=pending&limit=8",
  services: "/admin/services",
  tickets: "/support-staff/tickets?limit=8",
  contact: "/admin/support/messages?limit=8",
};

const DISPUTE_REASONS = {
  teacher_absent: "غیبت استاد",
  learner_absent: "غیبت قرآن‌آموز",
  quality_issue: "کیفیت آموزش",
  refund_request: "درخواست بازگشت وجه",
  other: "سایر",
};

const TICKET_STATUS = {
  open: "🟡 باز",
  pending: "🟡 در انتظار پاسخ شما",
  answered: "🟢 پاسخ داده‌شده",
  closed: "⚫ بسته",
};

// کارت هاب پنل مدیریت — شمارندهٔ قرمز هر بخش
export async function cbAdminPanel(chatId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) {
    await sendMessage(chatId, TXT.notLinked(lk?.name));
    return sendLinkMenu(chatId);
  }
  if (lk.role !== "admin") {
    const text = card(
      "پنل مدیریت",
      [
        [`${EMO.admin} این بخش فقط برای حساب مدیریت وُدّا فعال است.`],
        [`${EMO.note} اگر حساب ادمین دارید، همان حساب را به ربات متصل کنید.`],
      ],
      "",
      { icon: EMO.admin },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([]) });
  }
  let s = null;
  try {
    s = await api(`/bot/admin-summary/${chatId}`, { secret: CTX.cfg.botSecret });
  } catch (e) {
    logErr(`[adm] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const rows = [
    [`${EMO.admin} گزارش زندهٔ موردهای در انتظار رسیدگی شما`],
    "",
  ];
  let total = 0;
  for (const sec of ADMIN_SECTIONS) {
    const count = Math.max(0, Number(s?.[sec.field]) || 0);
    total += count;
    rows.push([count > 0
      ? `${sec.emoji} ${sec.label}: 🔴 ${faDigits(count)} در انتظار`
      : `${sec.emoji} ${sec.label}: 🟢 بدون مورد`]);
  }
  rows.push("");
  rows.push([total > 0
    ? `${EMO.warn} جمع کل: 🔴 ${faDigits(total)} مورد نیاز به رسیدگی`
    : `${EMO.ok} همهٔ بخش‌ها مرتب است؛ مورد در انتظاری نیست.`]);
  rows.push([`${EMO.note} با لمس هر بخش، فهرست همان بخش همین‌جا باز می‌شود.`]);

  const items = ADMIN_SECTIONS.map((sec) => {
    const count = Math.max(0, Number(s?.[sec.field]) || 0);
    const badge = count > 0 ? ` 🔴${faDigits(count)}` : "";
    return btnData(`${sec.emoji} ${sec.label}${badge}`, `adm:${sec.key}`);
  });
  const appLink = btnUrl(`${EMO.app} بازکردن پنل در اپ`, `${CTX.cfg.appUrl}/a`);
  const text = card("پنل مدیریت وُدّا", rows, "👇 بخش موردنظر را انتخاب کنید", { icon: EMO.admin });
  return sendMessage(chatId, text, { reply_markup: subKbd([...items, appLink], "پنل مدیریت") });
}

// فهرست جزئیات یک بخش — همان «ورود به بخش و جزئیات»
export async function cbAdminSection(chatId, key) {
  const lk = await lookup(chatId);
  if (!lk?.linked || lk.role !== "admin") return cbAdminPanel(chatId);
  const sec = ADMIN_SECTIONS.find((x) => x.key === key);
  if (!sec) return cbAdminPanel(chatId);

  let token;
  try {
    token = await userToken(chatId);
  } catch (e) {
    logErr(`[adm-token] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  let resp;
  try {
    resp = await api(ADM_QUERY[sec.key] || "/admin/summary", { token });
  } catch (e) {
    logErr(`[adm:${sec.key}] ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
  const list = itemsOf(resp).slice(0, 8);

  const rows = [];
  const items = [];
  let count = 0;

  if (sec.key === "disputes") {
    const open = list.filter((d) => d?.status === "open" || d?.status === "in_review");
    count = open.length;
    if (!open.length) rows.push([`${EMO.ok} اختلاف در انتظار رسیدگی ندارید.`]);
    open.forEach((d) => {
      rows.push([`#${faDigits(d.id)} «${String(d.session_title || "جلسه").slice(0, 40)}»`]);
      rows.push([`   ${EMO.disputes} دلیل: ${DISPUTE_REASONS[d.reason] || d.reason} · ${d.opened_by_role === "teacher" ? "استاد" : "قرآن‌آموز"}`]);
      if (d.opened_by_name) rows.push([`   ${EMO.learner} ثبت‌کننده: ${String(d.opened_by_name).slice(0, 30)}`]);
      rows.push([`   ${EMO.note} ${String(d.description || "").slice(0, 90)}${String(d.description || "").length > 90 ? "…" : ""}`]);
      rows.push([`   ${EMO.time} ${faDate(d.created_at)} · ${d.status === "in_review" ? "در حال بررسی" : "در انتظار بررسی"}`]);
      rows.push("");
    });
    if (open.length) rows.push([`${EMO.note} رسیدگی و تعیین مبالغ در بخش «اختلاف جلسات» اپ مدیریت انجام می‌شود.`]);
  } else if (sec.key === "withdrawals") {
    count = list.length;
    if (!list.length) rows.push([`${EMO.ok} درخواست برداشت در انتظار پرداخت نیست.`]);
    list.forEach((wd) => {
      rows.push([`#${faDigits(wd.id)} ${EMO.money} ${faToman(wd.amount)}`]);
      if (wd.user?.name) rows.push([`   ${EMO.teacher} استاد: ${String(wd.user.name).slice(0, 30)}`]);
      if (wd.sheba || wd.card) rows.push([`   ${EMO.receipt} مقصد: ${String(wd.sheba || wd.card).slice(-12)}`]);
      rows.push([`   ${EMO.time} ${faDate(wd.created_at)}`]);
      rows.push("");
    });
    if (list.length) rows.push([`${EMO.note} ثبت پرداخت یا رد، از بخش «برداشت‌ها» اپ مدیریت.`]);
  } else if (sec.key === "teachers") {
    count = list.length;
    if (!list.length) rows.push([`${EMO.ok} پروفایل استادی در انتظار بررسی نیست.`]);
    list.forEach((t) => {
      rows.push([`${EMO.teachers} ${teacherName(t).slice(0, 34)}`]);
      if (t.field) rows.push([`   ${EMO.services} رشته: ${String(t.field).slice(0, 30)}`]);
      if (t.city) rows.push([`   ${EMO.city} شهر: ${String(t.city).slice(0, 24)}`]);
      rows.push([`   ${EMO.time} ${faDate(t.created_at)}`]);
      rows.push("");
    });
    if (list.length) rows.push([`${EMO.note} تأیید یا رد پروفایل، از بخش «اساتید» اپ مدیریت.`]);
  } else if (sec.key === "services") {
    count = list.length;
    if (!list.length) rows.push([`${EMO.ok} خدمتی در انتظار تأیید نیست.`]);
    list.forEach((sv) => {
      rows.push([`${EMO.services} «${String(sv.title || "خدمت").slice(0, 40)}»`]);
      if (sv.price) rows.push([`   ${EMO.money} ${faToman(sv.price)}`]);
      rows.push([`   ${EMO.time} ${faDate(sv.created_at)}`]);
      rows.push("");
    });
    if (list.length) rows.push([`${EMO.note} تأیید یا رد خدمت، از بخش «خدمات» اپ مدیریت.`]);
  } else if (sec.key === "tickets") {
    const alive = list.filter((tk) => tk?.status !== "closed");
    count = alive.filter((tk) => tk?.status === "open" || tk?.status === "pending").length;
    if (!alive.length) rows.push([`${EMO.ok} تیکت زندهٔ پشتیبانی ندارید.`]);
    alive.forEach((tk) => {
      const unread = Math.max(0, Number(tk.unread_staff) || 0);
      rows.push([`#${faDigits(tk.id)} ${unread > 0 ? "🟠" : "📄"} «${String(tk.subject || "تیکت").slice(0, 40)}»`]);
      rows.push([`   ${TICKET_STATUS[tk.status] || tk.status}${unread > 0 ? ` · 🔴 ${faDigits(unread)} پیام تازه` : ""}`]);
      rows.push([`   ${EMO.time} آخرین پیام: ${faDate(tk.last_message_at || tk.updated_at)}`]);
      rows.push("");
    });
    if (alive.length) rows.push([`${EMO.note} پاسخ‌گویی از بخش «پشتیبانی» اپ مدیریت.`]);
  } else if (sec.key === "contact") {
    const fresh = list.filter((m) => m?.status === "new");
    count = fresh.length;
    if (!fresh.length) rows.push([`${EMO.ok} پیام تماس جدیدی ندارید.`]);
    fresh.forEach((m) => {
      rows.push([`#${faDigits(m.id)} ${EMO.learner} ${String(m.name || "—").slice(0, 30)}`]);
      rows.push([`   ${EMO.phone} ${String(m.contact || "—").slice(0, 30)}`]);
      rows.push([`   ${EMO.note} ${String(m.message || "").slice(0, 90)}${String(m.message || "").length > 90 ? "…" : ""}`]);
      rows.push([`   ${EMO.time} ${faDate(m.created_at)}`]);
      rows.push("");
    });
    if (fresh.length) rows.push([`${EMO.note} رسیدگی پیام‌های تماس، از بخش پشتیبانی اپ مدیریت.`]);
  } else {
    rows.push([`${EMO.warn} این بخش از داخل چت پشتیبانی نمی‌شود.`]);
  }

  const header = count > 0
    ? `${sec.emoji} ${sec.label} — 🔴 ${faDigits(count)} در انتظار رسیدگی`
    : `${sec.emoji} ${sec.label} — 🟢 مرتب است`;
  const kb = [
    btnData(`${EMO.refresh} تازه‌سازی`, `adm:${sec.key}`),
    btnData(`${EMO.admin} همهٔ بخش‌ها`, "admin"),
    btnUrl(`${EMO.app} بازکردن در اپ`, `${CTX.cfg.appUrl}/a`),
  ];
  const text = card(header, rows.length ? rows : [[`${EMO.warn} موردی یافت نشد.`]], "", { icon: sec.emoji });
  return sendMessage(chatId, text, { reply_markup: subKbd(kb, "پنل مدیریت") });
}
