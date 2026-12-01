// ============================================================
// router.mjs — مسیریابی کامل ورودی‌های ربات وُدّا
// ------------------------------------------------------------
//  • کال‌بک‌ها: جدول ثبت دقیق + پیشوندها — هر دکمه سرانجام دارد
//  • دستورها، برچسب‌های کیبورد ریپلای، متن آزاد و ورودی‌های در انتظار
//  • fallback دوست‌دار کاربر؛ هیچ دکمه‌ای بی‌پاسخ نمی‌ماند
// ============================================================

import { sendMessage, answerCb, log, logErr } from "./api.mjs";
import { EMO, card, subKbd, pairButtons, btnData, TXT } from "./ui.mjs";
import * as F from "./flows.mjs";

// ---------- جدول کال‌بک‌های دقیق ----------
const ROUTES = {
  menu: (id) => F.cbMenu(id),
  home: (id) => F.cbMenu(id),
  me: (id) => F.cbMe(id),
  link: (id) => F.cbLink(id),
  link_type: (id) => F.cbLinkType(id),
  link_contact: (id) => F.cbLinkContact(id),
  link_app: (id) => F.cbLinkApp(id),
  unlink: (id) => F.cbUnlink(id),
  teachers: (id) => F.cbTeachers(id),
  courses: (id) => F.cbCourses(id),
  resources: (id) => F.cbResources(id),
  ceremonies: (id) => F.cbCeremonies(id),
  services: (id) => cbServices(id),
  sessions: (id) => F.cbSessions(id),
  t_inbox: (id) => F.cbInbox(id),
  t_sessions: (id) => F.cbTeacherSessions(id),
  wallet: (id) => F.cbWallet(id),
  notifs: (id) => F.cbNotifs(id),
  settings: (id) => F.cbSettings(id),
  support: (id) => F.cbSupport(id),
  sup_new: (id) => F.cbSupportNew(id),
  sup_list: (id) => F.cbSupportList(id),
  help: (id) => F.cbHelp(id),
  about: (id) => F.cbAbout(id),
  mini: (id) => F.cbMini(id),
  // پنل مدیریت (نقش ادمین) — شمارندهٔ قرمز هر بخش + ورود به جزئیات
  admin: (id) => F.cbAdminPanel(id),
};

// ---------- کال‌بک‌های پیشوندی ----------
const PREFIX_ROUTES = [
  { p: "teacher:", h: (id, v) => F.cbTeacher(id, v), ack: "در حال بازکردن پروفایل…" },
  { p: "course:", h: (id, v) => F.cbCourse(id, v), ack: "در حال بازکردن دوره…" },
  { p: "resource:", h: (id, v) => F.cbResource(id, v), ack: "در حال بازکردن منبع…" },
  { p: "session:", h: (id, v) => F.cbSessionDetail(id, v), ack: "جزئیات جلسه…" },
  { p: "accept:", h: (id, v) => F.cbDecide(id, "accept", v), ack: "ثبت پذیرش…" },
  { p: "reject:", h: (id, v) => F.cbDecide(id, "reject", v), ack: "ثبت رد…" },
  { p: "notif:", h: (id, v) => F.cbNotifDetail(id, v), ack: "بازکردن اعلان…" },
  { p: "pref:", h: (id, v) => F.cbPrefToggle(id, v), ack: "در حال تغییر…" },
  { p: "sup_thread:", h: (id, v) => F.cbSupportThread(id, v), ack: "بازکردن گفتگو…" },
  { p: "sup_reply:", h: (id, v) => F.cbSupportReply(id, v), ack: "آمادهٔ پاسخ…" },
  { p: "sup_close:", h: (id, v) => F.cbSupportClose(id, v), ack: "بستن تیکت…" },
  { p: "vcask:", h: (id, v) => F.cbVcAsk(id, v), ack: "در حال آماده‌سازی کمک جلسه…" },
  { p: "vc:", h: (id, v) => F.runVcFlow(id, v), ack: "در حال آماده‌سازی جلسهٔ فوری…" },
  { p: "bcall:sel:", h: (id, v) => F.cbBaleCallChoice(id, v), ack: "انتخاب نوع تماس…" },
  { p: "bcall:new:", h: (id, v, rest) => F.cbBaleCallPropose(id, v, rest), ack: "در حال ثبت پیشنهاد…" },
  { p: "bcall:acc:", h: (id, v) => F.cbBaleCallRespond(id, v, true), ack: "در حال ثبت پذیرش…" },
  { p: "bcall:rej:", h: (id, v) => F.cbBaleCallRespond(id, v, false), ack: "در حال ثبت رد…" },
  { p: "bcall:wd:", h: (id, v) => F.cbBaleCallWithdraw(id, v), ack: "در حال پس گرفتن…" },
  { p: "adm:", h: (id, v) => F.cbAdminSection(id, v), ack: "بازکردن بخش مدیریت…" },
  { p: "fb:", h: (id, v) => F.cbFeedback(id, v), ack: "فرم امتیاز…" },
  { p: "rate:", h: (id, v, rest) => F.cbRate(id, v, rest), ack: "ثبت امتیاز…" },
  { p: "ev:", h: (id, v) => cbEventAction(id, v), ack: "در حال انجام…" },
];

// ---------- زیرمنوی خدمات ----------
export async function cbServices(chatId) {
  const text = card(
    "خدمات وُدّا",
    [
      [`${EMO.services} همهٔ خدمات وُدّا از همین‌جا:`],
      [`${EMO.teachers} اساتید: پروفایل و امتیاز برترین‌ها`],
      [`${EMO.courses} دوره‌ها: آموزش تخصصی قرآن و مداحی`],
      [`${EMO.resources} منابع: جزوات و محتوای رایگان`],
      [`${EMO.ceremonies} مراسم: فراخوان خدمات حضوری`],
    ],
    "👇 بخش موردنظر را انتخاب کنید",
    { icon: EMO.services },
  );
  return sendMessage(chatId, text, {
    reply_markup: subKbd(
      [
        btnData(`${EMO.teachers} اساتید`, "teachers"),
        btnData(`${EMO.courses} دوره‌ها`, "courses"),
        btnData(`${EMO.resources} منابع`, "resources"),
        btnData(`${EMO.ceremonies} مراسم`, "ceremonies"),
      ],
      "خدمات",
    ),
  });
}

// ---------- اکشن‌های دکمه‌ای رویدادها ----------
// ev:<base64 payload> — payload JSON {cb} یا {s} (پرش به بخش)
export async function cbEventAction(chatId, payloadB64) {
  let p = null;
  try {
    p = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    p = null;
  }
  if (!p) return sendMessage(chatId, TXT.notFound, { reply_markup: subKbd([]) });
  if (p.s && ROUTES[p.s]) return ROUTES[p.s](chatId);
  if (p.cb && (ROUTES[p.cb] || PREFIX_ROUTES.some((r) => p.cb.startsWith(r.p)))) {
    return handleCallbackData(chatId, p.cb);
  }
  return sendMessage(chatId, TXT.notFound, { reply_markup: subKbd([]) });
}

// ---------- پردازش دادهٔ کال‌بک ----------
async function handleCallbackData(chatId, data) {
  if (ROUTES[data]) return ROUTES[data](chatId);
  for (const r of PREFIX_ROUTES) {
    if (data.startsWith(r.p)) {
      const rest = data.slice(r.p.length);
      const [v1, ...v2] = rest.split(":");
      return r.h(chatId, v1, v2.join(":"));
    }
  }
  // دکمهٔ ناشناخته — هرگز بی‌پاسخ نمی‌ماند
  logErr(`[router] unknown callback: ${data}`);
  const text = card(
    "دکمهٔ ناشناخته",
    [[`${EMO.warn} این دکمه دیگر معتبر نیست (منقضی یا قدیمی).`], [`${EMO.menu} از منوی اصلی ادامه دهید.`]],
    "",
    { icon: EMO.warn },
  );
  return sendMessage(chatId, text, { reply_markup: subKbd([]) });
}

const ACK_TEXT = {
  menu: "", me: "حساب شما…", link: "اتصال حساب…", teachers: "اساتید…",
  courses: "دوره‌ها…", resources: "منابع…", ceremonies: "مراسم…",
  services: "خدمات…", sessions: "جلسات شما…", t_inbox: "صندوق درخواست…",
  t_sessions: "برنامهٔ استاد…", wallet: "کیف پول…", notifs: "اعلان‌ها…",
  settings: "تنظیمات…", support: "پشتیبانی…", help: "راهنما…", about: "دربارهٔ وُدّا…",
  mini: "مینی‌اپ…", unlink: "قطع اتصال…", sup_new: "تیکت جدید…", sup_list: "تیکت‌های شما…",
  link_type: "فرم شماره…", link_contact: "اشتراک مخاطب…", link_app: "راهنمای اتصال از اپ…",
  admin: "پنل مدیریت…",
};

// ---------- کال‌بک ----------
export async function handleCallback(cq) {
  const chat = cq?.message?.chat;
  if (!chat) return;
  const chatId = String(chat.id);
  const data = String(cq.data || "");
  log(`[callback] ${data} chat=${chatId}`);
  const ack = ACK_TEXT[data] || "";
  // کال‌بک‌های پرشتاب بدون پیام ack باز
  const silent = ["accept:", "reject:", "rate:", "pref:"].some((p) => data.startsWith(p)) || !ack;
  await answerCb(cq.id, silent ? "" : ack);
  try {
    return await handleCallbackData(chatId, data);
  } catch (e) {
    logErr(`[callback] ${data}: ${e.message}`);
    return sendMessage(chatId, TXT.retry);
  }
}

// ---------- برچسب‌های کیبورد ریپلای ----------
const REPLY_LABELS = {
  "🏠 خانه": "menu",
  "📖 خدمات وُدّا": "services",
  "📅 جلسات من": "sessions",
  "💳 کیف پول": "wallet",
  "📊 حساب من": "me",
  "🔔 اعلان‌ها": "notifs",
  "🆘 پشتیبانی": "support",
  "⚙️ تنظیمات": "settings",
  "ℹ️ دربارهٔ وُدّا": "about",
  "🔗 اتصال حساب وُدّا": "link",
  "📥 درخواست‌های من": "t_inbox",
  "👨‍🏫 جلسات استاد": "t_sessions",
  "🚀 مینی‌اپ وُدّا": "mini",
  "🛡️ پنل مدیریت": "admin",
};

// ---------- دستورها ----------
export async function handleCommand(m, text, lookupFn) {
  const chatId = String(m.chat.id);
  const [cmd, ...rest] = text.split(/\s+/);
  const payload = rest.join(" ").trim();
  switch (cmd.toLowerCase().split("@")[0]) {
    case "/start": {
      if (payload.startsWith("LNK-")) return F.handleDeepLinkToken(chatId, payload.slice(4));
      if (payload.startsWith("VC-")) {
        await sendMessage(chatId, card("جلسهٔ فوری", [[`${EMO.vc} در حال آماده‌سازی تماس تصویری جایگزین…`]], "", { icon: EMO.vc }));
        return F.runVcFlow(chatId, payload.slice(3));
      }
      if (payload) {
        // پیلود ناشناخته — خوش‌آمد عادی
        log(`[start] unknown payload: ${payload.slice(0, 12)}…`);
      }
      return F.cbMenu(chatId);
    }
    case "/menu":
    case "/home":
      return F.cbMenu(chatId);
    case "/me":
      return F.cbMe(chatId);
    case "/help":
      return F.cbHelp(chatId);
    case "/about":
      return F.cbAbout(chatId);
    case "/settings":
      return F.cbSettings(chatId);
    case "/support":
      return F.cbSupport(chatId);
    case "/unlink":
      return F.cbUnlink(chatId);
    case "/services":
      return cbServices(chatId);
    case "/sessions":
      return F.cbSessions(chatId);
    case "/wallet":
      return F.cbWallet(chatId);
    case "/teachers":
      return F.cbTeachers(chatId);
    case "/admin":
      return F.cbAdminPanel(chatId);
    case "/courses":
      return F.cbCourses(chatId);
    default: {
      const lk = await lookupFn(chatId);
      if (!lk?.linked) return F.cbMenu(chatId);
      return sendMessage(chatId, TXT.unknownCmd, {
        reply_markup: subKbd([btnData(`${EMO.help} راهنمای کامل`, "help")], "منو"),
      });
    }
  }
}

// ---------- پیام متنی ----------
export async function handleText(m, lookupFn) {
  const chatId = String(m.chat.id);
  const text = typeof m.text === "string" ? m.text.trim() : "";

  // برچسب کیبورد ریپلای؟
  if (REPLY_LABELS[text]) {
    return handleCallbackData(chatId, REPLY_LABELS[text]);
  }

  // ورودی در انتظار؟
  const p = F.getPending(chatId);
  if (p?.type === "phone") return F.handlePhone(chatId, text);
  if (p?.type === "support") return F.handleSupportText(chatId, p, text);
  if (p?.type === "support_reply") return F.handleSupportReplyText(chatId, p, text);

  // شمارهٔ خام؟ (کاربر مستقیم شماره می‌فرستد)
  if (/^\+?\d[\d\s-]{9,14}$/.test(text)) {
    return F.handlePhone(chatId, text);
  }

  const lk = await lookupFn(chatId);
  if (!lk?.linked) {
    const hint = card(
      "پیام شما",
      [
        [`${EMO.warn} پیام متنی قابل پردازش نیست.`],
        [`${EMO.services} از دکمه‌های پایین چت یا منوی زیر استفاده کنید.`],
      ],
      "",
      { icon: EMO.home },
    );
    return sendMessage(chatId, hint, {
      reply_markup: F.mainReplyKeyboard(false),
    });
  }
  const hint = card(
    "پیام شما",
    [
      [`${EMO.warn} پیام متنی قابل پردازش نیست.`],
      [`${EMO.services} از دکمه‌های پایین چت استفاده کنید؛ برای پرسش، پشتیبانی گزینهٔ مناسبی است.`],
    ],
    "",
    { icon: EMO.home },
  );
  return sendMessage(chatId, hint, {
    reply_markup: F.mainReplyKeyboard(true, lk.role),
  });
}

// ---------- پیام مخاطب ----------
export async function handleContactMessage(m) {
  const chatId = String(m.chat.id);
  const phone = String(m.contact?.phone_number || "");
  if (!phone) return;
  return F.handlePhone(chatId, phone);
}

// ---------- ورودی اصلی آپدیت ----------
export async function handleUpdate(u, lookupFn) {
  const cq = u.callback_query;
  if (cq) {
    if (cq.message?.chat?.type !== "private") return;
    return handleCallback(cq);
  }
  const m = u.message;
  if (!m || m.chat?.type !== "private") return;
  if (!m.from || !m.from.id || m.from.id === 0) return;
  if (m.contact?.phone_number) return handleContactMessage(m);
  const text = typeof m.text === "string" ? m.text.trim() : "";
  if (text.startsWith("/")) return handleCommand(m, text, lookupFn);
  return handleText(m, lookupFn);
}
