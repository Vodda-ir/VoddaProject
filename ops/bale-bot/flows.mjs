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
  EMO, SEP, BRAND, card, pairButtons, btnMenu, btnUrl, btnData,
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
export function mainReplyKeyboard(linked, role) {
  const rows = [];
  rows.push([{ text: "📖 خدمات وُدّا" }, { text: "🏠 خانه" }]);
  if (linked && role === "teacher") {
    rows.push([{ text: "📥 درخواست‌های من" }, { text: "👨‍🏫 جلسات استاد" }]);
    rows.push([{ text: "💳 کیف پول" }, { text: "🔔 اعلان‌ها" }]);
  } else if (linked) {
    rows.push([{ text: "📅 جلسات من" }, { text: "💳 کیف پول" }]);
    rows.push([{ text: "🔔 اعلان‌ها" }, { text: "📊 حساب من" }]);
  } else {
    rows.push([{ text: "🔗 اتصال حساب وُدّا" }, { text: "ℹ️ دربارهٔ وُدّا" }]);
  }
  rows.push([{ text: "🆘 پشتیبانی" }, { text: "⚙️ تنظیمات" }]);
  rows.push([{ text: "🚀 مینی‌اپ وُدّا" }]);
  return { keyboard: rows, resize_keyboard: true, is_persistent: true };
}

// ---------- کارت منوی اصلی ----------
export function mainMenuText(linked, role, name) {
  if (!linked) {
    return card(
      "به وُدّا خوش آمدید 🌿",
      [
        [`${EMO.about} ${BRAND} پلتفرم آموزش قرآن و مداحی است؛ از یافتن استاد و دوره تا رزرو جلسه، فراخوان مراسم و کیف پول.`],
        "",
        [`${EMO.services} اساتید و دوره‌ها را همین‌جا ببینید.`],
        [`${EMO.link} برای جلسات، کیف پول و گزارش‌های اختصاصی، حساب وُدّای خود را متصل کنید.`],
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
      [`${EMO.sessions} جلسات، ${EMO.wallet} کیف پول و ${EMO.notif} اعلان‌ها از همین‌جا در دسترس‌اند.`],
      [`${EMO.stats} همهٔ رویدادهای حساب‌تان به‌صورت کارت به این چت ارسال می‌شود.`],
      "",
      [`${EMO.help} راهنما: /help  |  تنظیمات: /settings`],
    ],
    "👇 از دکمه‌های پایین استفاده کنید",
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
      [`${EMO.link} با اتصال حساب، همهٔ گزارش‌ها به این چت می‌آید:`],
      [`${EMO.sessions} ثبت، تأیید و یادآور جلسات`],
      [`${EMO.wallet} تراکنش‌ها و تسویه‌حساب‌ها`],
      [`${EMO.inbox} درخواست‌های فراخوان و پشتیبانی`],
      [`${EMO.security} کد ورود (OTP) بدون نیاز به پیامک`],
      "",
      [`${EMO.phone} شماره باید با شمارهٔ ثبت‌شده در وُدّا یکی باشد.`],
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
      [`${EMO.phone} لطفاً شمارهٔ موبایل حساب وُدّای خود را بفرستید.`],
      [`${EMO.note} نمونه: ۰۹۱۲۳۴۵۶۷۸۹`],
      "",
      [`${EMO.cancel} انصراف: دکمهٔ «منوی اصلی» پایین چت.`],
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
      [`${EMO.phone} دکمهٔ «اشتراک‌گذاری شمارهٔ تماس» پایین صفحه را بزنید.`],
      [`${EMO.warn} اگر این دکمه در بلهٔ شما کار نکرد، از «تایپ شماره» یا «اتصال از اپ» استفاده کنید.`],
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
      [`${EMO.app} سریع‌ترین راه اتصال، از داخل خودِ اپ است:`],
      [`${EMO.note} اپ وُدّا → پروفایل / تنظیمات → «اتصال به بله»`],
      [`${EMO.ok} با یک لمس، اتصال بدون تایپ هیچ شماره‌ای انجام می‌شود.`],
      "",
      [`${EMO.link} لینک مستقیم ربات برای اشتراک‌گذاری: ble.ir/${CTX.cfg.botUser}`],
    ],
    "👇 اپ را باز کنید یا دکمهٔ زیر را بزنید",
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
        [[`${EMO.warn} قالب شماره درست نیست؛ باید مثل ۰۹۱۲۳۴۵۶۷۸۹ باشد.`]],
        "👇 دوباره شماره را بفرستید یا «منوی اصلی» را بزنید",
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
          [`${EMO.warn} با شمارهٔ ${faDigits(phone)} حساب فعالی در وُدّا نیست.`],
          [`${EMO.note} ابتدا در اپ وُدّا با همین شماره ثبت‌نام کنید؛ سپس اینجا اتصال را انجام دهید.`],
        ],
        "👇 ثبت‌نام در اپ",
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
  const text = card(
    "اتصال انجام شد 🎉",
    [
      [`${EMO.ok} ${name ? `${name} عزیز، ` : ""}حساب وُدّای شما به این چت متصل شد.`],
      [`${EMO.stats} از این لحظه همهٔ گزارش‌های حساب — جلسات، پرداخت‌ها، تسویه‌ها و یادآورها — به‌صورت کارت همین‌جا ارسال می‌شود.`],
      [`${EMO.security} کدهای ورود (OTP) هم از همین‌جا می‌آیند.`],
      [`${EMO.settings} انتخاب گزارش‌ها: منوی «⚙️ تنظیمات»`],
    ],
    "👇 منوی اصلی باز شد",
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
          [`${EMO.warn} این لینک یک‌بارمصرف اعتبار خود را از دست داده است.`],
          [`${EMO.note} از اپ وُدّا یک لینک تازه بگیرید یا اتصال را همین‌جا با شماره انجام دهید.`],
        ],
        "",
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
      [`${EMO.cancel} اطلاع‌رسانی‌های وُدّا برای این چت متوقف شد.`],
      [`${EMO.link} هر وقت خواستید دوباره وصل شوید، از منوی اصلی «اتصال حساب وُدّا» را بزنید.`],
    ],
    "",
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
    [`${EMO.account} نام: ${name || "—"}`],
    [`${EMO.services} نقش: ${roleLabel(role)}`],
  ];
  if (d?.wallet_balance != null) rows.push([`${EMO.wallet} موجودی کیف پول: ${faToman(d.wallet_balance)}`]);
  if (d?.unseen_requests) rows.push([`${EMO.inbox} درخواست‌های بی‌پاسخ: ${faDigits(d.unseen_requests)}`]);
  if (d?.unread_notifications) rows.push([`${EMO.notif} اعلان‌های نخوانده: ${faDigits(d.unread_notifications)}`]);
  const upcoming = Array.isArray(d?.upcoming) ? d.upcoming : [];
  rows.push("");
  if (upcoming.length) {
    rows.push([`${EMO.sessions} جلسات پیش‌رو:`]);
    for (const s of upcoming.slice(0, 3)) {
      rows.push([`${EMO.today} ${s?.title || "جلسه"}`]);
      rows.push([`${EMO.time} ${faDateTime(s?.scheduled_at)} — ${sessionStatus(s?.status)}`]);
    }
  } else {
    rows.push([`${EMO.sessions} جلسهٔ پیش‌روی ثبت‌شده ندارید.`]);
  }
  const text = card("حساب من", rows, "👇 بخش موردنظر را انتخاب کنید", { icon: EMO.account });
  const items = [];
  if (role === "teacher") {
    items.push(btnData(`${EMO.inbox} درخواست‌ها`, "t_inbox"), btnData(`${EMO.wallet} کیف پول`, "wallet"));
  } else {
    items.push(btnData(`${EMO.sessions} جلسات من`, "sessions"), btnData(`${EMO.wallet} کیف پول`, "wallet"));
  }
  items.push(btnData(`${EMO.notif} اعلان‌ها`, "notifs"), btnData(`${EMO.settings} تنظیمات`, "settings"));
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
    return sendMessage(chatId, card("اساتید وُدّا", [[`${EMO.warn} فعلاً استادی برای نمایش نیست.`]], "", { icon: EMO.teachers }), { reply_markup: subKbd([]) });
  }
  const rows = [[`${EMO.teachers} برترین اساتید قرآن و مداحی وُدّا:`], [`${EMO.note} برای دیدن پروفایل کامل، استاد را انتخاب کنید:`], ""];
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
  const rows = [];
  const rate = d.rating ?? d.rate;
  if (rate !== undefined && rate !== null && rate !== "") rows.push([`${EMO.rate} امتیاز: ${stars(rate)}`]);
  const city = d.city || d.location;
  if (city) rows.push([`${EMO.city} شهر: ${city}`]);
  const bio = d.bio || d.short_bio || d.description;
  if (bio) {
    rows.push("");
    rows.push([`${EMO.note} ${String(bio).slice(0, 350)}`]);
  }
  rows.push("");
  rows.push([`${EMO.sessions} رزرو جلسه با استاد از اپ وُدّا انجام می‌شود.`]);
  const text = card(`${teacherName(d)}`, rows, "👇 گزینهٔ موردنظر", { icon: EMO.teachers });
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnUrl(`${EMO.app} پروفایل کامل و رزرو`, `${CTX.cfg.appUrl}/app/teacher/${id}`)],
      "اساتید",
      { after: [btnData(`${EMO.teachers} فهرست اساتید`, "teachers")] },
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
      [`${EMO.note} یک دوره را برای دیدن جزئیات انتخاب کنید:`],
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
    rows.push([`${EMO.note} ${String(desc).slice(0, 500)}`]);
    rows.push("");
  }
  if (d.price != null && d.price !== "") rows.push([`${EMO.money} شهریه: ${faToman(d.price)}`]);
  if (d.capacity != null) rows.push([`${EMO.stats} ظرفیت: ${faDigits(d.capacity)} نفر`]);
  rows.push([`${EMO.app} ثبت‌نام از اپ وُدّا انجام می‌شود.`]);
  const text = card(courseTitle(d), rows, "", { icon: EMO.courses });
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnUrl(`${EMO.app} مشاهده و ثبت‌نام در اپ`, `${CTX.cfg.appUrl}/app/courses/${id}`)],
      "دوره‌ها",
      { after: [btnData(`${EMO.courses} فهرست دوره‌ها`, "courses")] },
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
    [[`${EMO.resources} جزوات، صوت‌ها و محتوای آموزشی رایگان وُدّا.`], [`${EMO.note} یک منبع را برای مشاهده انتخاب کنید:`]],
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
    rows.push([`${EMO.note} ${String(desc).slice(0, 600)}`]);
    rows.push("");
  }
  if (item.category) rows.push([`${EMO.services} دسته: ${item.category}`]);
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
      [`${EMO.inbox} اگر برای مراسمی هنر دارد، درخواست فراخوان ثبت کنید؛ پیشنهادها به‌صورت کارت همین‌جا به شما می‌رسد.`],
      [`${EMO.teacher} اگر استاد هستید، فراخوان‌های جدید با دکمه‌های پذیرش/رد به همین چت می‌آید.`],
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
    rows.push([`${EMO.services} برای رزرو جدید، از اپ وُدّا استاد و خدمت انتخاب کنید.`]);
  } else {
    rows.push([`${EMO.sessions} ${faDigits(upcoming.length)} جلسهٔ پیش‌رو دارید:`]);
    rows.push("");
    for (const s of upcoming.slice(0, 5)) {
      rows.push([`${EMO.today} ${s?.title || "جلسه"} — ${sessionStatus(s?.status)}`]);
      rows.push([`${EMO.time} ${faDateTime(s?.scheduled_at)}`]);
      rows.push("");
    }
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
    [`${EMO.services} عنوان: ${s?.title || "جلسه"}`],
    [`${EMO.time} زمان: ${faDateTime(s?.scheduled_at)}`],
    [`${EMO.pending} وضعیت: ${sessionStatus(s?.status)}`],
  ];
  if (s?.price != null) rows.push([`${EMO.money} مبلغ: ${faToman(s.price)}`]);
  if (s?.note) rows.push([`${EMO.note} یادداشت: ${String(s.note).slice(0, 120)}`]);
  rows.push("");
  rows.push([`${EMO.vc} اتاق جلسه ۱۵ دقیقه پیش از شروع باز می‌شود.`]);
  rows.push([`${EMO.support} اگر مشکل در برگزاری داشتید، از دکمهٔ زیر کمک بگیرید.`]);
  const text = card(`جلسه #${faDigits(id)}`, rows, "👇 گزینه‌های جلسه", { icon: EMO.sessions });
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [btnData(`${EMO.vc} مشکل در برگزاری؟`, `vcask:${id}`)],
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
      [[`${EMO.ok} درخواست جلسهٔ بی‌پاسخی ندارید. همه چیز مرتب است!`]],
      "",
      { icon: EMO.inbox },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([]) });
  }
  const rows = [[`${EMO.inbox} ${faDigits(pendingList.length)} درخواست در انتظار پاسخ شماست:`], ""];
  for (const s of pendingList) {
    rows.push([`${EMO.today} #${faDigits(s.id)} — ${s?.title || "جلسه"}`]);
    rows.push([`${EMO.time} ${faDateTime(s?.scheduled_at)}`]);
    rows.push("");
  }
  rows.push([`${EMO.ok} پذیرش یا رد هر درخواست را از دکمه‌های زیر انجام دهید.`]);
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
            [`${EMO.ok} جلسهٔ #${faDigits(id)} تأیید شد.`],
            [`${EMO.notif} هنرجو به‌صورت خودکار مطلع می‌شود.`],
            [`${EMO.time} یادآور ۲۴ ساعت و ۱ ساعت پیش از جلسه به این چت می‌آید.`],
          ],
          "",
          { icon: EMO.sessions },
        )
      : card(
          "درخواست رد شد",
          [
            [`${EMO.cancel} جلسهٔ #${faDigits(id)} رد شد.`],
            [`${EMO.note} هنرجو می‌تواند زمان دیگری پیشنهاد دهد.`],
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
  } else {
    rows.push([`${EMO.sessions} برنامهٔ پیش‌روی شما:`]);
    rows.push("");
    for (const s of upcoming) {
      rows.push([`${EMO.today} ${s?.title || "جلسه"} — ${sessionStatus(s?.status)}`]);
      rows.push([`${EMO.time} ${faDateTime(s?.scheduled_at)}`]);
      rows.push("");
    }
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
      rows.push([`${EMO.wallet} موجودی فعلی: ${faToman(d.wallet_balance)}`]);
      rows.push("");
    }
  } catch {}
  if (!txs.length) {
    rows.push([`${EMO.warn} تراکنشی برای نمایش نیست.`]);
  } else {
    rows.push([`${EMO.receipt} آخرین تراکنش‌ها:`]);
    rows.push("");
    for (const t of txs) {
      rows.push([`${EMO.money} ${faToman(t?.amount)}`]);
      rows.push([`${EMO.note} ${txType(t?.type)} — ${faDate(t?.created_at)}`]);
      rows.push("");
    }
  }
  const text = card("کیف پول", rows, "👇 گزارش کامل در اپ", { icon: EMO.wallet });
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
    rows.push([`${EMO.ok} اعلانی ندارید؛ همه چیز مرتب است.`]);
  } else {
    rows.push([`${EMO.notif} ${faDigits(unread)} اعلان خوانده‌نشده از ${faDigits(list.length)} اعلان:`]);
    rows.push("");
    for (const n of list) {
      rows.push([`${n?.read ? "🔸" : "🟠"} ${String(n?.title || "اعلان").slice(0, 60)}`]);
      rows.push([`${EMO.time} ${faDate(n?.created_at)}`]);
      rows.push("");
    }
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
    [`${EMO.time} ${faDateTime(n?.created_at)}`],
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
      ],
      "",
      { icon: EMO.settings },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([btnData(`${EMO.link} اتصال حساب`, "link")], "تنظیمات") });
  }
  const prefs = (await loadPrefs(chatId)) || {};
  const rows = [[`${EMO.settings} انتخاب کنید کدام گزارش‌ها به این چت بیایند:`], ""];
  for (const k of Object.keys(PREF_LABELS)) {
    const on = prefs[k] !== false; // پیش‌فرض روشن
    rows.push([`${on ? "🟢" : "⚪"} ${PREF_LABELS[k]}`]);
  }
  rows.push("");
  rows.push([`${EMO.link} قطع اتصال: از دکمهٔ «اتصال حساب» بخش اتصال.`]);
  const text = card("تنظیمات گزارش‌ها", rows, "👇 برای تغییر، هر بخش را بزنید", { icon: EMO.settings });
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
    [`${EMO.chat} سؤال یا مشکل خود را مستقیم در همین چت مطرح کنید؛ پاسخ به همین‌جا برمی‌گردد.`],
  ];
  if (lk?.linked) rows.push([`${EMO.note} برای پیگیری بهتر، تیکت ثبت کنید؛ همهٔ گفتگوها در اپ هم قابل پیگیری است.`]);
  else rows.push([`${EMO.link} برای تیکت و پیگیری کامل، ابتدا حساب خود را متصل کنید.`]);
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
    [[`${EMO.note} موضوع تیکت را در یک خط بنویسید (مثلاً: مشکل پرداخت جلسه).`]],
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
    const text = card("تیکت‌های من", [[`${EMO.ok} تیکت بازی‌ای ندارید.`]], "", { icon: EMO.support });
    return sendMessage(chatId, text, { reply_markup: subKbd([btnData(`${EMO.note} تیکت جدید`, "sup_new")], "پشتیبانی") });
  }
  const rows = [[`${EMO.receipt} تیکت‌های اخیر شما:`], ""];
  const items = [];
  for (const t of list) {
    const st = t?.status === "open" || t?.status === "in_progress" ? "🟢 باز" : "✅ بسته";
    rows.push([`${st} #${faDigits(t?.id)} — ${String(t?.subject || "").slice(0, 40)}`]);
    rows.push([`${EMO.time} ${faDate(t?.created_at || t?.updated_at)}`]);
    rows.push("");
    items.push(btnData(`💬 گفتگو #${faDigits(t?.id)}`, `sup_thread:${t.id}`));
  }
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
    [[`${EMO.ok} تیکت #${faDigits(id)} بسته شد. اگر باز هم نیاز بود، تیکت جدید بزنید.`]],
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
      [[`${EMO.ok} حالا شرح کامل مشکل یا سؤال را بنویسید (می‌تواند چند خط باشد).`]],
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
        [`${EMO.time} پاسخ پشتیبانی به همین چت و اپ ارسال می‌شود.`],
        [`${EMO.receipt} پیگیری از «تیکت‌های من»`],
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
    [[`${EMO.ok} پیام شما به پشتیبانی رسید؛ پاسخ به همین‌جا برمی‌گردد.`]],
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
        [`${EMO.vc} برای حل مشکل جلسه، دو راه سریع دارید:`],
        [`${EMO.refresh} ۱) اتاق جلسه را ببندید و دوباره باز کنید.`],
        [`${EMO.support} ۲) تیکت پشتیبانی بزنید تا فوری پیگیری کنیم.`],
        [`${EMO.vc} ۳) تماس تصویری بله بین شما و طرف مقابل — به‌زودی با یک دکمه فعال می‌شود.`],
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
    [`${EMO.vc} جلسه: ${ctx?.session?.title || "جلسه وُدّا"}`],
    [`${EMO.time} زمان: ${faDateTime(ctx?.session?.scheduled_at)}`],
    "",
    [`${EMO.vc} برای تماس تصویری بله:`],
    [`${EMO.phone} کارت مخاطب «${other?.name || "طرف مقابل"}» برای شما ارسال می‌شود.`],
    [`${EMO.chat} روی کارت بزنید تا چت او باز شود؛ از آنجا تماس تصویری بگیرید.`],
    [`${EMO.refresh} اگر ترجیح می‌دهید، اتاق جلسهٔ وُدّا را دوباره امتحان کنید.`],
    "",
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
// امتیازدهی پس از جلسه
// ============================================================
export async function cbFeedback(chatId, sessionId) {
  const lk = await lookup(chatId);
  if (!lk?.linked) return sendMessage(chatId, TXT.notLinked(lk?.name));
  const text = card(
    "امتیاز به جلسه",
    [
      [`${EMO.rate} تجربهٔ جلسهٔ #${faDigits(sessionId)} چطور بود؟`],
      [`${EMO.note} امتیاز شما مستقیم در پروفایل استاد ثبت می‌شود و به بهترشدن کیفیت کمک می‌کند.`],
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
      [`${EMO.about} از همراهی شما سپاسگزاریم؛ امتیازتان به استاد و جامعهٔ وُدّا کمک می‌کند.`],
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
        [`${EMO.time} فعال‌سازی نهایی در حال انجام است؛ تا آن زمان از اپ اصلی استفاده کنید.`],
      ],
      "",
      { icon: EMO.mini },
    );
    return sendMessage(chatId, text, { reply_markup: subKbd([btnUrl(`${EMO.app} اپ کامل وُدّا`, CTX.cfg.appUrl)], "منو") });
  }
  const url = resp?.url || CTX.cfg.miniUrl;
  if (!url) return sendMessage(chatId, TXT.soon);
  const text = card(
    "مینی‌اپ وُدّا 🚀",
    [
      [`${EMO.mini} نسخهٔ سبک وُدّا در دل بله.`],
      [`${EMO.sessions} جلسات  ${EMO.wallet} کیف پول  ${EMO.notif} اعلان‌ها`],
      [`${EMO.security} ورود خودکار با حساب متصل‌شدهٔ شما.`],
    ],
    "👇 برای باز شدن، دکمه را بزنید",
    { icon: EMO.mini },
  );
  return sendMessage(chatId, text, {
    reply_markup: subKbd([btnUrl(`${EMO.mini} بازکردن مینی‌اپ`, url)], "منو"),
  });
}

// ============================================================
// راهنما و درباره
// ============================================================
export async function cbHelp(chatId) {
  const text = card(
    "راهنمای ربات وُدّا",
    [
      [`${EMO.link} اتصال حساب: سه راه — لینک از اپ، تایپ شماره، مخاطب`],
      [`${EMO.sessions} جلسات من: فهرست، جزئیات و مشکل برگزاری`],
      [`${EMO.inbox} درخواست‌ها (استاد): پذیرش/رد با یک لمس`],
      [`${EMO.wallet} کیف پول: موجودی و آخرین تراکنش‌ها`],
      [`${EMO.notif} اعلان‌ها: خواندن و پیگیری`],
      [`${EMO.rate} امتیازدهی پس از جلسه با ستاره`],
      [`${EMO.support} پشتیبانی: تیکت و گفتگو داخل چت`],
      [`${EMO.settings} تنظیمات: انتخاب گزارش‌های دلخواه`],
      [`${EMO.mini} مینی‌اپ: نسخهٔ سبک وُدّا در بله`],
      "",
      [`${EMO.note} دستورها: /start · /menu · /me · /settings · /help · /unlink`],
    ],
    "👇 شروع سریع",
    { icon: EMO.help },
  );
  return sendMessage(chatId, text, { reply_markup: subKbd([btnData(`${EMO.menu} منوی اصلی`, "menu"), btnData(`${EMO.about} دربارهٔ وُدّا`, "about")], "راهنما") });
}

export async function cbAbout(chatId) {
  const text = card(
    "دربارهٔ وُدّا",
    [
      [`${EMO.about} ${BRAND} پلتفرم آموزش قرآن و مداحی است.`],
      [`${EMO.teachers} اتصال هنرجویان به اساتید برتر سراسر ایران`],
      [`${EMO.sessions} رزرو جلسات آنلاین و حضوری`],
      [`${EMO.ceremonies} فراخوان خدمات حضوری مراسم`],
      [`${EMO.courses} دوره‌های تخصصی و منابع آموزشی`],
      [`${EMO.wallet} کیف پول و تسویهٔ شفاف`],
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
