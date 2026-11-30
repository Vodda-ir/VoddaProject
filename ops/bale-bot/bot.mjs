// ============================================================
// ربات بلهٔ وُدّا — لایهٔ پیام‌رسان پلتفرم آموزش قرآن و مداحی
// ------------------------------------------------------------
// وظایف:
//   ۱) حلقهٔ آپدیت (getUpdates طولانی): منو، اتصال حساب، اساتید، دوره‌ها،
//      منابع آموزشی، خدمات حضوری، جلسات، درخواست‌های استاد و کیف پول
//   ۲) حلقهٔ رویدادها: ارسال اعلان‌های outbox بک‌اند به کاربران و ack
//   ۳) محتوای روزانهٔ کانال: پیام صبح ۰۹:۰۰ و پیام شب ۲۱:۰۰ به وقت تهران
// بدون هیچ وابستگی خارجی؛ Node.js 20+ — Bale Bot API سازگار با تلگرام:
//   POST https://tapi.bale.ai/bot<TOKEN>/<METHOD>
// ============================================================

import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname } from "node:path";
import http from "node:http";
import https from "node:https";

import {
  toJalaali,
  gregorianToHijri as toHijri,
  CALENDAR_SOURCE,
  HIJRI_RANGE,
  WEEKDAYS,
  JALALI_MONTHS,
  HIJRI_MONTHS,
  faDigits,
} from "./calendar.mjs";

// ---------- پیکربندی (متغیر محیطی با پیش‌فرض) ----------
const TOKEN_FILE = process.env.TOKEN_FILE || "/app/token";
const BOT_SECRET_FILE = process.env.BOT_SECRET_FILE || "/app/bot-secret";
const API_BASE = process.env.API_BASE || "https://api.vodda.ir/api/v1";
const SITE_URL = process.env.SITE_URL || "https://vodda.ir";
const APP_URL = process.env.APP_URL || "https://app.vodda.ir";
const CHANNEL_CHAT_ID = process.env.CHANNEL_CHAT_ID || "";
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || "";
const STATE_FILE = process.env.STATE_FILE || "/app/state.json";
const EVENTS_POLL_SEC = Math.max(3, Number(process.env.EVENTS_POLL_SEC || 10) || 10);
const CONTENT_POLL_SEC = Math.max(10, Number(process.env.CONTENT_POLL_SEC || 60) || 60);
const BALE_TIMEOUT_SEC = Math.max(5, Number(process.env.BALE_TIMEOUT_SEC || 25) || 25);
const BALE_BASE = "https://tapi.bale.ai";
const OCCASIONS_FILE = process.env.OCCASIONS_FILE || "/app/occasions.json";

// ---------- پرچم‌های CLI ----------
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const CHECK = has("--check");
const DRY = has("--dry-run");
const ONCE = has("--once");
const TEST_SEND = has("--test-send");
const FORCE_SLOT = has("--slot") ? String(argv[argv.indexOf("--slot") + 1] || "") : null;
const TEST_TARGET = TEST_SEND ? argv[argv.indexOf("--test-send") + 1] : null;
const TEST_TEXT = TEST_SEND ? argv.slice(argv.indexOf("--test-send") + 2).join(" ") : "";

// ---------- توکن و رمز (هرگز لاگ نمی‌شوند) ----------
let TOKEN = "";
let SECRET = "";
try {
  TOKEN = readFileSync(TOKEN_FILE, "utf8").trim().split(/\r?\n/)[0].trim();
} catch {
  TOKEN = "";
}
try {
  SECRET = readFileSync(BOT_SECRET_FILE, "utf8").trim().split(/\r?\n/)[0].trim();
} catch {
  SECRET = "";
}

// ---------- لاگ ----------
const isoNow = () => new Date().toISOString();
const log = (m) => console.log(`${isoNow()} ${m}`);
const logErr = (m) => console.error(`${isoNow()} ${m}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- ماژول محتوا (اختیاری؛ در نبودش پیام سادهٔ تقویمی ارسال می‌شود) ----------
let CONTENT = null;
try {
  CONTENT = await import("./content.mjs");
} catch (e) {
  logErr(`[content] load failed: ${e.message} — پیام‌های روزانه به حالت ساده می‌روند`);
}

// مناسبت‌های رسمی هر روز (تقویم رسمی کشور)
let OFFICIAL_OCCASIONS = {};
try {
  const data = JSON.parse(readFileSync(OCCASIONS_FILE, "utf8"));
  OFFICIAL_OCCASIONS = data.byDate || {};
  log(`[occasions] ${Object.keys(OFFICIAL_OCCASIONS).length} روز مناسبت‌دار از تقویم رسمی`);
} catch (e) {
  logErr(`[occasions] load failed: ${e.message}`);
}

// ---------- ابزارهای عمومی ----------
const pad2 = (n) => String(n).padStart(2, "0");

// کوتاه‌سازی عنوان بلند مناسبت‌های تقویم رسمی برای متن پیام
const shorten = (s, n = 90) => {
  const str = String(s);
  if (str.length <= n) return str;
  const cut = str.lastIndexOf(" ", n);
  return `${str.slice(0, cut > 0 ? cut : n)}…`;
};
const faThousands = (n) =>
  faDigits(String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, "٬"));
const faToman = (n) => `${faThousands(n)} تومان`;

function clipText(t, max = 4000) {
  const s = String(t);
  return s.length <= max ? s : `${s.slice(0, max)}…`;
}

// ---------- ثابت‌های متن ----------
const SEP = "───";
const RETRY_TEXT = "دریافت اطلاعات در این لحظه ممکن نشد؛ کمی بعد دوباره تلاش کنید.";
const NOT_FOUND_TEXT = "این مورد در دسترس نیست.";

const ROLE_LABELS = { learner: "هنرجو", teacher: "استاد", admin: "مدیر" };
const roleLabel = (r) => ROLE_LABELS[r] || String(r || "");

const SESSION_STATUS = {
  pending: "در انتظار تأیید استاد",
  awaiting_payment: "در انتظار پرداخت",
  confirmed: "تأییدشده",
  done: "انجام‌شده",
  canceled: "لغوشده",
};
const sessionStatus = (s) => SESSION_STATUS[s] || (s ? String(s) : "");

const TX_TYPES = {
  deposit: "واریز",
  withdrawal: "برداشت",
  payment: "پرداخت",
  refund: "بازگشت وجه",
  payout: "تسویه با استاد",
  session_payment: "پرداخت جلسه",
  charge: "شارژ کیف پول",
};
const txType = (t) => TX_TYPES[t] || (t ? String(t) : "");

// ---------- ابزار زمان (تهران) ----------
// تهران از ۱۴۰۱ به بعد بدون ساعت تابستانی است؛ با این حال بخش ساعت/تاریخ
// از طریق Intl با timeZone رسمی Asia/Tehran خوانده می‌شود.
const TEHRAN_OFFSET = 3.5 * 3600 * 1000;
const TEHRAN_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Tehran",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function tehranParts(ts = Date.now()) {
  const parts = TEHRAN_FMT.formatToParts(new Date(ts));
  const get = (t) => {
    const p = parts.find((x) => x.type === t);
    return p ? p.value : "0";
  };
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
  };
}

function tehranDayInfo(ts = Date.now()) {
  const p = tehranParts(ts);
  const j = toJalaali(p.year, p.month, p.day);
  const h = toHijri(p.year, p.month, p.day);
  const weekday = WEEKDAYS[new Date(ts + TEHRAN_OFFSET).getUTCDay()];
  const iso = `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
  return {
    ts,
    p,
    iso,
    weekday,
    official: OFFICIAL_OCCASIONS[iso] || null,
    jalali: j,
    hijri: h,
    jalaliFull: `${faDigits(j.jd)} ${JALALI_MONTHS[j.jm - 1]} ${faDigits(j.jy)}`,
    hijriFull: `${faDigits(h.hd)} ${HIJRI_MONTHS[Math.max(0, Math.min(11, h.hm - 1))]} ${faDigits(h.hy)}`,
    hijriApprox: h.approx === true,
  };
}

// تاریخ شمسی + ساعت تهران برای زمان جلسات (ورودی: ISO UTC)
function formatTehranDateTime(value) {
  if (!value) return "";
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return String(value);
  const p = tehranParts(ts);
  const j = toJalaali(p.year, p.month, p.day);
  return `${faDigits(`${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`)} ساعت ${faDigits(`${pad2(p.hour)}:${pad2(p.minute)}`)}`;
}

function formatTehranDate(value) {
  if (!value) return "";
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return String(value);
  const p = tehranParts(ts);
  const j = toJalaali(p.year, p.month, p.day);
  return faDigits(`${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`);
}

// ---------- وضعیت ----------
function loadState() {
  const def = { offset: 0, eventCursor: 0, contentSlots: {} };
  try {
    if (existsSync(STATE_FILE)) {
      return { ...def, ...JSON.parse(readFileSync(STATE_FILE, "utf8")) };
    }
  } catch (e) {
    logErr(`[state] read failed: ${e.message}`);
  }
  return def;
}

let state = loadState();

function saveState() {
  // در حالت پیش‌نمایش چیزی روی دیسک نوشته نمی‌شود
  if (DRY) return;
  try {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    const tmp = `${STATE_FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 2));
    renameSync(tmp, STATE_FILE); // نوشتن اتمی
  } catch (e) {
    logErr(`[state] write failed: ${e.message}`);
  }
}

function pruneContentSlots(today) {
  for (const k of Object.keys(state.contentSlots)) {
    if (!k.startsWith(today)) delete state.contentSlots[k];
  }
}

// ---------- کلاینت HTTP عمومی (node:http / node:https) ----------
function requestJson(urlStr, { method = "GET", headers = {}, body = null, timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = new URL(urlStr);
    } catch {
      return reject(new Error("bad url"));
    }
    const mod = url.protocol === "http:" ? http : https;
    const req = mod.request(
      url,
      { method, headers, timeout: timeoutMs },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            json = null;
          }
          resolve({ status: res.statusCode, json, text });
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("request timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

// ---------- کلاینت بله (توکن هرگز در لاگ نمی‌آید) ----------
async function bale(method, body = {}, query = null, opts = {}) {
  if (!TOKEN) throw new Error("bale token missing");
  let url = `${BALE_BASE}/bot${TOKEN}/${method}`;
  if (query) url += `?${new URLSearchParams(query).toString()}`;
  const payload = JSON.stringify(body);
  const timeoutMs = opts.timeoutMs || 15000;
  const call = () =>
    requestJson(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: payload,
      timeoutMs,
    });
  let res = await call();
  // محدودیت نرخ: یک‌بار با انتظار retry_after تلاش مجدد
  if (res.status === 429) {
    const ra = Number(res.json?.parameters?.retry_after ?? res.json?.retry_after ?? 3);
    const waitSec = Number.isFinite(ra) && ra > 0 ? Math.min(ra, 30) : 3;
    log(`[bale] ${method} 429 — retry after ${waitSec}s`);
    await sleep(waitSec * 1000 + 250);
    res = await call();
  }
  if (!res.json || res.json.ok !== true) {
    const desc = res.json?.description || `HTTP ${res.status}`;
    throw new Error(`bale ${method}: ${desc}`);
  }
  return res.json.result;
}

// ---------- کلاینت بک‌اند ----------
// درخواست‌های /bot/* به هدر X-Bot-Secret و درخواست‌های کاربری به Bearer نیاز دارند.
async function api(path, { method = "GET", body, secret, token } = {}) {
  const headers = { Accept: "application/json" };
  if (secret) headers["X-Bot-Secret"] = secret;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await requestJson(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? null : JSON.stringify(body),
    timeoutMs: 15000,
  });
  if (res.status < 200 || res.status >= 300) {
    const detail = res.json?.message || res.json?.error || "";
    const err = new Error(`API ${path} -> ${res.status}${detail ? ` ${detail}` : ""}`);
    err.status = res.status;
    throw err;
  }
  return res.json;
}

// پاسخ ممکن است آرایه باشد یا {items:[...]} — دسترسی دفاعی
function itemsOf(resp, ...keys) {
  if (Array.isArray(resp)) return resp;
  if (!resp || typeof resp !== "object") return [];
  for (const k of ["items", ...keys]) {
    if (Array.isArray(resp[k])) return resp[k];
  }
  if (Array.isArray(resp.data)) return resp.data;
  return [];
}

// ---------- صف ارسال (محدودیت نرخ) ----------
// حداکثر ۱۵ پیام در دقیقه برای هر چت + فاصلهٔ سراسری ۵۰ میلی‌ثانیه
const SEND_RATE_LIMIT = 15;
const SEND_WINDOW_MS = 60000;
const SEND_GLOBAL_GAP_MS = 50;
const chatSendTimes = new Map();
let lastSendAt = 0;
let sendChain = Promise.resolve();

async function reserveSendSlot(chatId) {
  for (;;) {
    const now = Date.now();
    const arr = (chatSendTimes.get(chatId) || []).filter((t) => now - t < SEND_WINDOW_MS);
    chatSendTimes.set(chatId, arr);
    let wait = Math.max(0, lastSendAt + SEND_GLOBAL_GAP_MS - now);
    if (arr.length >= SEND_RATE_LIMIT) {
      wait = Math.max(wait, arr[0] + SEND_WINDOW_MS - now);
    }
    if (wait <= 0) {
      lastSendAt = now;
      arr.push(now);
      return;
    }
    await sleep(wait);
  }
}

function queueSend(chatId, fn) {
  const p = sendChain.then(() => reserveSendSlot(chatId)).then(fn);
  sendChain = p.then(
    () => {},
    () => {},
  );
  return p;
}

// ---------- ارسال پیام ----------
async function sendMessage(chatId, text, extra = {}) {
  const body = { chat_id: chatId, text: clipText(text), ...extra };
  if (DRY) {
    log(`[dry-run] message -> ${chatId}`);
    console.log(body.text);
    console.log("-".repeat(50));
    return true;
  }
  return queueSend(String(chatId), async () => {
    try {
      await bale("sendMessage", body);
      log(`[send] ok -> ${chatId}`);
      return true;
    } catch (e) {
      logErr(`[send] failed -> ${chatId}: ${e.message}`);
      return false;
    }
  });
}

// ---------- کیبوردها ----------
function mainKeyboard(linked, role) {
  const rows = [];
  if (!linked) {
    rows.push([{ text: "اتصال حساب وُدّا", callback_data: "link_start" }]);
  } else {
    rows.push([{ text: "حساب من", callback_data: "me" }]);
  }
  rows.push([{ text: "اساتید قرآن و مداحی", callback_data: "teachers" }]);
  rows.push([{ text: "دوره‌های آموزشی", callback_data: "courses" }]);
  rows.push([{ text: "منابع آموزشی", callback_data: "resources" }]);
  rows.push([{ text: "خدمات حضوری مراسم", callback_data: "ceremonies" }]);
  if (linked && role === "teacher") {
    rows.push([
      { text: "درخواست‌های در انتظار پاسخ", callback_data: "t_inbox" },
      { text: "کیف پول", callback_data: "wallet" },
    ]);
  }
  if (linked && role === "learner") {
    rows.push([{ text: "جلسه‌های من", callback_data: "sessions" }]);
  }
  rows.push([{ text: "وب‌سایت وُدّا", url: SITE_URL }, { text: "ورود به اپ", url: APP_URL }]);
  return { inline_keyboard: rows };
}

function contactKeyboard() {
  return {
    keyboard: [[{ text: "اشتراک‌گذاری شمارهٔ تماس", request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

const MENU_ROW = [{ text: "منوی اصلی", callback_data: "menu" }];
const backMenu = () => ({ inline_keyboard: [MENU_ROW] });
const withBack = (rows) => ({ inline_keyboard: [...rows, MENU_ROW] });

// ---------- متن‌های پایه ----------
function welcomeText() {
  return [
    "به وُدّا خوش آمدید",
    "",
    "وُدّا همراه شماست برای یادگیری قرآن و مداحی؛ از انتخاب استاد و دوره تا رزرو جلسه و فراخوان مراسم.",
    "",
    "منوی اصلی:",
  ].join("\n");
}

function helpText() {
  return [
    "راهنمای ربات وُدّا",
    "",
    "/start — نمایش منوی اصلی",
    "/menu — بازکردن منو",
    "/me — خلاصهٔ حساب متصل (پس از اتصال)",
    "/unlink — قطع اتصال حساب",
    "/help — همین راهنما",
    "",
    "امکانات از منو:",
    "- اساتید قرآن و مداحی و پروفایل هر استاد",
    "- دوره‌های آموزشی و جزئیات هر دوره",
    "- منابع آموزشی",
    "- خدمات حضوری و فراخوان مراسم",
    "- برای هنرجو: جلسه‌های من",
    "- برای استاد: درخواست‌های در انتظار پاسخ و کیف پول",
    "",
    "اتصال حساب با اشتراک‌گذاری شمارهٔ تماس انجام می‌شود؛ شماره باید با شمارهٔ ثبت‌شده در حساب وُدّا یکی باشد.",
    "",
    `وب‌سایت: ${SITE_URL}`,
  ].join("\n");
}

// ---------- اتصال حساب ----------
async function lookupSafe(chatId) {
  try {
    return await api(`/bot/lookup/${chatId}`, { secret: SECRET });
  } catch (e) {
    logErr(`[lookup] ${e.message}`);
    return null;
  }
}

async function sendLinkPrompt(chatId) {
  return sendMessage(
    chatId,
    [
      "برای اتصال حساب وُدّا، دکمهٔ زیر را بزنید تا شمارهٔ تماس شما ارسال شود.",
      "",
      "شمارهٔ تماس باید با شمارهٔ ثبت‌شده در حساب وُدّا یکی باشد.",
    ].join("\n"),
    { reply_markup: contactKeyboard() },
  );
}

// اگر حساب متصل بود خروجی lookup، در غیر این صورت جریان اتصال و null
async function requireLink(chatId) {
  const resp = await lookupSafe(chatId);
  if (resp === null) {
    await sendMessage(chatId, RETRY_TEXT);
    return null;
  }
  if (resp?.linked) return resp;
  await sendLinkPrompt(chatId);
  return null;
}

async function sessionToken(chatId) {
  const resp = await api("/bot/session", {
    method: "POST",
    body: { chat_id: chatId },
    secret: SECRET,
  });
  if (!resp?.token) throw new Error("session token missing");
  return resp.token;
}

async function handleContact(m) {
  const chatId = String(m.chat.id);
  const phone = String(m.contact.phone_number || "");
  if (!phone) return;
  let resp;
  try {
    resp = await api("/bot/link", {
      method: "POST",
      body: { chat_id: chatId, phone },
      secret: SECRET,
    });
  } catch (e) {
    logErr(`[link] ${e.message}`);
    return sendMessage(chatId, "اتصال در این لحظه ممکن نشد؛ کمی بعد دوباره تلاش کنید.");
  }
  if (resp?.status === "linked") {
    const name = resp.name || "";
    const role = resp.role || "learner";
    const text = [
      "اتصال انجام شد",
      "",
      `${name ? `${name} عزیز، ` : ""}حساب وُدّای شما به همین چت متصل شد.`,
      "",
      "از این پس اطلاع‌رسانی‌ها و سرویس‌های وُدّا از همین‌جا در دسترس شماست.",
    ].join("\n");
    return sendMessage(chatId, text, { reply_markup: mainKeyboard(true, role) });
  }
  if (resp?.status === "user_not_found") {
    return sendMessage(
      chatId,
      [
        "اتصال انجام نشد",
        "",
        `با شمارهٔ ${faDigits(phone)} حسابی در وُدّا پیدا نشد.`,
        "",
        "ابتدا در اپ وُدّا با همین شماره ثبت‌نام کنید؛ سپس دوباره اینجا شمارهٔ تماس را اشتراک بگذارید.",
      ].join("\n"),
      { reply_markup: { inline_keyboard: [[{ text: "ورود به اپ", url: APP_URL }]] } },
    );
  }
  return sendMessage(chatId, "پاسخ سرویس اتصال نامعتبر بود؛ کمی بعد دوباره تلاش کنید.");
}

// ---------- نمایش‌های درون‌چت ----------
function teacherName(t) {
  return (
    t?.name ||
    t?.title ||
    t?.full_name ||
    t?.displayName ||
    (t?.user ? t.user.name || t.user.full_name || t.user.title : "") ||
    "استاد"
  );
}

function teacherId(t) {
  const id = t?.id ?? t?.teacher_id ?? t?.user?.id;
  return id === undefined || id === null ? null : String(id);
}

async function cbLinkStart(chatId) {
  const linked = await lookupSafe(chatId);
  if (linked?.linked) {
    await sendMessage(chatId, "حساب شما متصل است.");
    return renderMe(chatId, linked);
  }
  return sendLinkPrompt(chatId);
}

async function cbTeachers(chatId) {
  let resp;
  try {
    resp = await api("/teachers?limit=6");
  } catch (e) {
    logErr(`[teachers] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const list = itemsOf(resp).filter((t) => teacherId(t) !== null);
  if (!list.length) {
    return sendMessage(chatId, "فعلاً استادی برای نمایش نیست.", { reply_markup: backMenu() });
  }
  const rows = list.slice(0, 8).map((t) => [
    { text: teacherName(t), callback_data: `teacher:${teacherId(t)}` },
  ]);
  return sendMessage(
    chatId,
    ["اساتید قرآن و مداحی", "", "یک استاد را برای دیدن پروفایل انتخاب کنید:"].join("\n"),
    { reply_markup: withBack(rows) },
  );
}

async function cbTeacher(chatId, id) {
  let t;
  try {
    t = await api(`/teachers/${id}`);
  } catch (e) {
    if (e.status === 404) return sendMessage(chatId, NOT_FOUND_TEXT, { reply_markup: backMenu() });
    logErr(`[teacher] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const d = t && typeof t === "object" && !Array.isArray(t) ? t : {};
  const lines = [teacherName(d), ""];
  const city = d.city || d.location;
  if (city) lines.push(`شهر: ${city}`);
  const rate = d.rating ?? d.rate;
  if (rate !== undefined && rate !== null && rate !== "") {
    lines.push(`امتیاز: ${faDigits(rate)} از ۵`);
  }
  const bio = d.bio || d.short_bio || d.description;
  if (bio) lines.push("", String(bio).slice(0, 400));
  lines.push("", "پروفایل کامل در اپ وُدّا در دسترس است.");
  return sendMessage(chatId, lines.join("\n"), {
    reply_markup: {
      inline_keyboard: [
        [{ text: "پروفایل کامل در اپ", url: `${APP_URL}/app/teacher/${id}` }],
        [{ text: "بازگشت به فهرست اساتید", callback_data: "teachers" }],
        MENU_ROW,
      ],
    },
  });
}

function courseTitle(c) {
  return c?.title || c?.name || "دوره";
}

async function cbCourses(chatId) {
  let resp;
  try {
    resp = await api("/courses?limit=8");
  } catch (e) {
    logErr(`[courses] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const list = itemsOf(resp).filter((c) => c?.id !== undefined && c?.id !== null);
  if (!list.length) {
    return sendMessage(chatId, "فعلاً دوره‌ای برای نمایش نیست.", { reply_markup: backMenu() });
  }
  const rows = list.slice(0, 8).map((c) => [
    { text: courseTitle(c), callback_data: `course:${c.id}` },
  ]);
  rows.push([{ text: "همهٔ دوره‌ها", url: `${APP_URL}/app/courses` }]);
  return sendMessage(
    chatId,
    ["دوره‌های آموزشی", "", "یک دوره را برای دیدن جزئیات انتخاب کنید:"].join("\n"),
    { reply_markup: withBack(rows) },
  );
}

async function cbCourse(chatId, id) {
  let c;
  try {
    c = await api(`/courses/${id}`);
  } catch (e) {
    if (e.status === 404) return sendMessage(chatId, NOT_FOUND_TEXT, { reply_markup: backMenu() });
    logErr(`[course] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const d = c && typeof c === "object" && !Array.isArray(c) ? c : {};
  const lines = [courseTitle(d), ""];
  const desc = d.description || d.summary;
  if (desc) lines.push(String(desc).slice(0, 800));
  lines.push("", "ثبت‌نام و جزئیات کامل در اپ وُدّا.");
  return sendMessage(chatId, lines.join("\n"), {
    reply_markup: {
      inline_keyboard: [
        [{ text: "نمایش در اپ", url: `${APP_URL}/app/courses/${id}` }],
        [{ text: "بازگشت به دوره‌ها", callback_data: "courses" }],
        MENU_ROW,
      ],
    },
  });
}

function resourceTitle(r) {
  return r?.title || r?.name || "منبع";
}

async function cbResources(chatId) {
  let resp;
  try {
    resp = await api("/resources");
  } catch (e) {
    logErr(`[resources] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const list = itemsOf(resp).filter((r) => r?.id !== undefined && r?.id !== null);
  if (!list.length) {
    return sendMessage(chatId, "فعلاً منبعی برای نمایش نیست.", { reply_markup: backMenu() });
  }
  const rows = list.slice(0, 8).map((r) => [
    { text: resourceTitle(r), callback_data: `resource:${r.id}` },
  ]);
  return sendMessage(
    chatId,
    ["منابع آموزشی", "", "یک منبع را برای مشاهده انتخاب کنید:"].join("\n"),
    { reply_markup: withBack(rows) },
  );
}

async function cbResource(chatId, id) {
  let resp;
  try {
    resp = await api("/resources");
  } catch (e) {
    logErr(`[resource] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const item = itemsOf(resp).find((r) => String(r?.id) === String(id));
  if (!item) return sendMessage(chatId, NOT_FOUND_TEXT, { reply_markup: backMenu() });
  const lines = [resourceTitle(item), ""];
  const desc = item.description || item.summary || item.text;
  if (desc) lines.push(String(desc).slice(0, 800));
  if (item.category) lines.push("", `دسته: ${item.category}`);
  const url = item.url || item.link;
  const rows = [];
  if (url) rows.push([{ text: "مشاهده منبع", url }]);
  return sendMessage(chatId, lines.join("\n"), { reply_markup: withBack(rows) });
}

async function cbCeremonies(chatId) {
  const text = [
    "خدمات حضوری و فراخوان مراسم",
    "",
    "وُدّا هماهنگی حضوری مراسم مذهبی را ممکن می‌کند؛ از مداح و قاری تا گروه تواشیح و اجرا.",
    "",
    "اگر برای مراسمی نیاز به مداح، قاری یا گروه هنری دارید، درخواست خود را در هاب فراخوان ثبت کنید تا با گزینه‌های مناسب هماهنگ شود.",
  ].join("\n");
  return sendMessage(chatId, text, {
    reply_markup: {
      inline_keyboard: [[{ text: "هاب فراخوان", url: `${APP_URL}/app/dispatch` }], MENU_ROW],
    },
  });
}

async function renderMe(chatId, lookupResp) {
  let d;
  try {
    d = await api(`/bot/digest/${chatId}`, { secret: SECRET });
  } catch (e) {
    logErr(`[digest] ${e.message}`);
    return sendMessage(
      chatId,
      "دریافت اطلاعات حساب در این لحظه ممکن نشد؛ کمی بعد دوباره تلاش کنید.",
    );
  }
  const lines = ["حساب من", ""];
  const name = d?.name || lookupResp?.name || "";
  const role = d?.role || lookupResp?.role || "";
  if (name) lines.push(`نام: ${name}`);
  if (role) lines.push(`نقش: ${roleLabel(role)}`);
  const upcoming = Array.isArray(d?.upcoming) ? d.upcoming : [];
  if (upcoming.length) {
    lines.push("", "جلسه‌های پیش‌رو:");
    for (const s of upcoming.slice(0, 5)) {
      const when = formatTehranDateTime(s?.scheduled_at) || "زمان نامشخص";
      lines.push(`- ${s?.title || "جلسه"} | ${when} | ${sessionStatus(s?.status)}`);
    }
  } else if (d?.upcoming) {
    lines.push("", "جلسهٔ پیش‌روی ثبت‌شده‌ای ندارید.");
  }
  if (d?.unseen_requests != null) {
    lines.push("", `درخواست‌های بی‌پاسخ: ${faDigits(d.unseen_requests)}`);
  }
  if (d?.wallet_balance != null) {
    lines.push(`موجودی کیف پول: ${faToman(d.wallet_balance)}`);
  }
  if (d?.unread_notifications != null) {
    lines.push(`اعلان‌های نخوانده: ${faDigits(d.unread_notifications)}`);
  }
  return sendMessage(chatId, lines.join("\n"), { reply_markup: backMenu() });
}

async function cbMe(chatId) {
  const linked = await requireLink(chatId);
  if (!linked) return;
  return renderMe(chatId, linked);
}

async function cbMenu(chatId) {
  const linked = await lookupSafe(chatId);
  return sendMessage(chatId, "منوی اصلی وُدّا:", {
    reply_markup: mainKeyboard(Boolean(linked?.linked), linked?.role),
  });
}

async function cbSessions(chatId) {
  const linked = await requireLink(chatId);
  if (!linked) return;
  let token;
  try {
    token = await sessionToken(chatId);
  } catch (e) {
    logErr(`[session] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  let resp;
  try {
    resp = await api("/sessions", { token });
  } catch (e) {
    logErr(`[sessions] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const now = Date.now();
  const upcoming = itemsOf(resp)
    .filter((s) => {
      if (s?.status === "canceled" || s?.status === "done") return false;
      const t = Date.parse(s?.scheduled_at || "");
      return Number.isNaN(t) ? true : t >= now - 3600 * 1000;
    })
    .sort(
      (a, b) => Date.parse(a?.scheduled_at || 0) - Date.parse(b?.scheduled_at || 0),
    )
    .slice(0, 3);
  const lines = ["جلسه‌های من", ""];
  if (!upcoming.length) {
    lines.push("جلسهٔ پیش‌روی ثبت‌شده‌ای ندارید.");
  } else {
    for (const s of upcoming) {
      const when = formatTehranDateTime(s?.scheduled_at) || "زمان نامشخص";
      lines.push(`- ${s?.title || "جلسه"}`, `  ${when} | ${sessionStatus(s?.status)}`);
    }
  }
  return sendMessage(chatId, lines.join("\n"), {
    reply_markup: withBack([[{ text: "جزئیات در اپ", url: `${APP_URL}/app/sessions` }]]),
  });
}

async function cbInbox(chatId) {
  const linked = await requireLink(chatId);
  if (!linked) return;
  let token;
  try {
    token = await sessionToken(chatId);
  } catch (e) {
    logErr(`[session] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  let resp;
  try {
    resp = await api("/teacher/sessions", { token });
  } catch (e) {
    logErr(`[inbox] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const pending = itemsOf(resp)
    .filter((s) => s?.status === "pending" && s?.id !== undefined)
    .slice(0, 5);
  if (!pending.length) {
    return sendMessage(chatId, "درخواست جلسهٔ در انتظار پاسخی ندارید.", {
      reply_markup: backMenu(),
    });
  }
  const lines = ["درخواست‌های در انتظار پاسخ", "", "برای هر درخواست، پذیرش یا رد را انتخاب کنید:"];
  const rows = [];
  for (const s of pending) {
    const when = formatTehranDateTime(s?.scheduled_at);
    lines.push(`- #${s.id}${s?.title ? ` ${s.title}` : ""}${when ? ` | ${when}` : ""}`);
    rows.push([
      { text: `پذیرش #${s.id}`, callback_data: `accept:${s.id}` },
      { text: `رد #${s.id}`, callback_data: `reject:${s.id}` },
    ]);
  }
  return sendMessage(chatId, lines.join("\n"), { reply_markup: withBack(rows) });
}

async function cbDecide(chatId, action, id) {
  const linked = await requireLink(chatId);
  if (!linked) return;
  let token;
  try {
    token = await sessionToken(chatId);
  } catch (e) {
    logErr(`[session] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const path = `/teacher/sessions/${id}/${action}`;
  let ok = false;
  try {
    await api(path, { method: "POST", body: { note: "" }, token });
    ok = true;
  } catch (e) {
    // برخی پیاده‌سازی‌ها برای «رد» یادداشت اجباری می‌خواهند؛ یک‌بار با متن جایگزین
    if ((e.status === 400 || e.status === 422) && action === "reject") {
      try {
        await api(path, { method: "POST", body: { note: "رد شده از طریق ربات" }, token });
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
      `ثبت پاسخ برای درخواست #${faDigits(id)} ممکن نشد؛ از اپ وُدّا استفاده کنید.`,
    );
  }
  await sendMessage(
    chatId,
    action === "accept"
      ? `درخواست #${faDigits(id)} پذیرفته شد.`
      : `درخواست #${faDigits(id)} رد شد.`,
  );
  return cbInbox(chatId);
}

async function cbWallet(chatId) {
  const linked = await requireLink(chatId);
  if (!linked) return;
  let token;
  try {
    token = await sessionToken(chatId);
  } catch (e) {
    logErr(`[session] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  let resp;
  try {
    resp = await api("/wallet/transactions?limit=5", { token });
  } catch (e) {
    logErr(`[wallet] ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
  const txs = itemsOf(resp, "transactions").slice(0, 5);
  const lines = ["کیف پول", ""];
  if (!txs.length) {
    lines.push("تراکنشی برای نمایش نیست.");
  } else {
    lines.push("آخرین تراکنش‌ها:");
    for (const t of txs) {
      const date = formatTehranDate(t?.created_at);
      lines.push(`- ${faToman(t?.amount)} | ${txType(t?.type)}${date ? ` | ${date}` : ""}`);
    }
  }
  lines.push("", "جزئیات کامل در اپ وُدّا در دسترس است.");
  return sendMessage(chatId, lines.join("\n"), { reply_markup: backMenu() });
}

// ---------- مسیریابی کال‌بک ----------
async function handleCallback(cq) {
  const chat = cq?.message?.chat;
  if (!chat) return;
  const chatId = String(chat.id);
  // برای هر کال‌بک یک answerCallbackQuery می‌فرستیم؛ خطا فقط لاگ می‌شود
  try {
    await bale("answerCallbackQuery", { callback_query_id: cq.id });
  } catch (e) {
    logErr(`[callback-ack] ${e.message}`);
  }
  const data = String(cq.data || "");
  log(`[callback] ${data} chat=${chatId}`);
  try {
    if (data === "link_start") return await cbLinkStart(chatId);
    if (data === "teachers") return await cbTeachers(chatId);
    if (data.startsWith("teacher:")) return await cbTeacher(chatId, data.slice("teacher:".length));
    if (data === "courses") return await cbCourses(chatId);
    if (data.startsWith("course:")) return await cbCourse(chatId, data.slice("course:".length));
    if (data === "resources") return await cbResources(chatId);
    if (data.startsWith("resource:")) {
      return await cbResource(chatId, data.slice("resource:".length));
    }
    if (data === "ceremonies") return await cbCeremonies(chatId);
    if (data === "menu") return await cbMenu(chatId);
    if (data === "me") return await cbMe(chatId);
    if (data === "sessions") return await cbSessions(chatId);
    if (data === "t_inbox") return await cbInbox(chatId);
    if (data === "wallet") return await cbWallet(chatId);
    if (data.startsWith("accept:")) return await cbDecide(chatId, "accept", data.slice("accept:".length));
    if (data.startsWith("reject:")) return await cbDecide(chatId, "reject", data.slice("reject:".length));
    return await cbMenu(chatId);
  } catch (e) {
    logErr(`[callback] ${data}: ${e.message}`);
    return sendMessage(chatId, RETRY_TEXT);
  }
}

// ---------- دستورها و متن آزاد ----------
async function handleCommand(m, text) {
  const chatId = String(m.chat.id);
  const cmd = text.split(/[\s@]/)[0].toLowerCase();
  if (cmd === "/start") {
    const linked = await lookupSafe(chatId);
    return sendMessage(chatId, welcomeText(), {
      reply_markup: mainKeyboard(Boolean(linked?.linked), linked?.role),
    });
  }
  if (cmd === "/help") {
    return sendMessage(chatId, helpText(), { reply_markup: backMenu() });
  }
  if (cmd === "/menu") {
    const linked = await lookupSafe(chatId);
    return sendMessage(chatId, "منوی اصلی وُدّا:", {
      reply_markup: mainKeyboard(Boolean(linked?.linked), linked?.role),
    });
  }
  if (cmd === "/unlink") {
    try {
      await api("/bot/unlink", { method: "POST", body: { chat_id: chatId }, secret: SECRET });
    } catch (e) {
      logErr(`[unlink] ${e.message}`);
      return sendMessage(chatId, "قطع اتصال در این لحظه ممکن نشد؛ کمی بعد دوباره تلاش کنید.");
    }
    return sendMessage(
      chatId,
      [
        "اتصال قطع شد",
        "",
        "اطلاع‌رسانی‌های وُدّا برای این چت متوقف می‌شود.",
        "برای اتصال دوباره، از منو گزینهٔ «اتصال حساب وُدّا» را انتخاب کنید و شمارهٔ تماس را بفرستید.",
      ].join("\n"),
      { reply_markup: mainKeyboard(false) },
    );
  }
  // دستور ناشناخته
  const linked = await lookupSafe(chatId);
  if (!linked?.linked) {
    return sendMessage(chatId, welcomeText(), { reply_markup: mainKeyboard(false) });
  }
  return sendMessage(chatId, "این دستور شناخته نشد؛ از منوی زیر استفاده کنید.", {
    reply_markup: mainKeyboard(true, linked.role),
  });
}

async function handleFreeText(m, text) {
  const chatId = String(m.chat.id);
  const linked = await lookupSafe(chatId);
  if (!linked?.linked) {
    // هر متن ناشناخته وقتی حساب متصل نیست: خوش‌آمد + منو
    return sendMessage(chatId, welcomeText(), { reply_markup: mainKeyboard(false) });
  }
  const hint = text
    ? "این پیام قابل پردازش نیست؛ از منوی زیر استفاده کنید."
    : "این نوع پیام پشتیبانی نمی‌شود؛ از منوی زیر استفاده کنید.";
  return sendMessage(chatId, hint, { reply_markup: mainKeyboard(true, linked.role) });
}

async function handleUpdate(u) {
  // کال‌بک: فقط چت خصوصی
  const cq = u.callback_query;
  if (cq) {
    if (cq.message?.chat?.type !== "private") return;
    return handleCallback(cq);
  }
  const m = u.message;
  if (!m || m.chat?.type !== "private") return; // نویز: پست کانال‌های دیگر و غیره
  if (!m.from || !m.from.id || m.from.id === 0) return; // پیام‌های سیستمی/نویز
  if (m.contact?.phone_number) return handleContact(m);
  const text = typeof m.text === "string" ? m.text.trim() : "";
  if (text.startsWith("/")) return handleCommand(m, text);
  return handleFreeText(m, text);
}

// ---------- حلقهٔ آپدیت (long polling) ----------
async function updateLoop() {
  for (;;) {
    let updates = null;
    try {
      updates = await bale(
        "getUpdates",
        { offset: state.offset, timeout: BALE_TIMEOUT_SEC, limit: 100 },
        null,
        { timeoutMs: (BALE_TIMEOUT_SEC + 10) * 1000 },
      );
    } catch (e) {
      logErr(`[updates] ${e.message} — تلاش مجدد پس از ۵ ثانیه`);
      await sleep(5000);
      continue;
    }
    if (!Array.isArray(updates) || !updates.length) continue;
    for (const u of updates) {
      if (!u || typeof u.update_id !== "number") continue;
      state.offset = u.update_id + 1;
      saveState();
      try {
        await handleUpdate(u);
      } catch (e) {
        // خطای یک آپدیت نباید حلقه را بیندازد
        logErr(`[update] ${u.update_id}: ${e.message}`);
      }
    }
  }
}

// ---------- حلقهٔ رویدادها (outbox بک‌اند) ----------
let eventsBusy = false;
async function eventsTick() {
  if (eventsBusy) return;
  eventsBusy = true;
  try {
    if (!SECRET) {
      logErr("[events] bot secret خوانده نشده است — رد شد");
      return;
    }
    const resp = await api(`/bot/events?cursor=${state.eventCursor}&limit=50`, { secret: SECRET });
    const cursor = Number(resp?.cursor ?? state.eventCursor);
    const events = Array.isArray(resp?.events) ? resp.events : [];
    if (!events.length) {
      state.eventCursor = cursor;
      saveState();
      return;
    }
    let allOk = true;
    const ids = [];
    for (const ev of events) {
      if (ev?.id !== undefined && ev?.id !== null) ids.push(ev.id);
      const ok = await sendMessage(ev?.chat_id, String(ev?.text || ""));
      if (!ok) allOk = false;
    }
    state.eventCursor = cursor;
    saveState(); // در حالت dry-run فقط در حافظه پیش می‌رود
    if (DRY) {
      log("[events] dry-run — ack ارسال نشد");
      return;
    }
    try {
      await api("/bot/events/ack", {
        method: "POST",
        body: { ids, success: allOk },
        secret: SECRET,
      });
    } catch (e) {
      logErr(`[events] ack failed: ${e.message}`);
    }
    log(`[events] processed ${ids.length} (ok=${allOk}) cursor=${cursor}`);
  } catch (e) {
    logErr(`[events] ${e.message}`);
  } finally {
    eventsBusy = false;
  }
}

// ---------- محتوای روزانهٔ کانال ----------
const CONTENT_SLOTS = ["09:00", "21:00"];

function occasionOf(info) {
  const hijriKey = `${info.hijri.hm}/${info.hijri.hd}`;
  const jalaliKey = `${info.jalali.jm}/${info.jalali.jd}`;
  if (CONTENT) {
    const o = CONTENT.HIJRI_OCCASIONS?.[hijriKey] || CONTENT.JALALI_OCCASION_META?.[jalaliKey];
    if (o?.title) return o;
    const t = CONTENT.OCCASIONS?.[jalaliKey];
    if (t) return { title: t };
  }
  return info.official ? { title: shorten(info.official) } : null;
}

// آیهٔ روز؛ آیات سجدهٔ واجب از چرخه حذف می‌شوند
function verseOfDay(ts) {
  if (!CONTENT?.VERSES?.length) return null;
  const sajdah = CONTENT.SAJDAH_VERSES || [];
  const safe = CONTENT.VERSES.filter(
    (v) => !sajdah.some((s) => s.surah === v.surah && s.ayah === v.ayah),
  );
  const pool = safe.length ? safe : CONTENT.VERSES;
  const day = Math.floor((ts + TEHRAN_OFFSET) / 86400000);
  return pool[day % pool.length];
}

function buildMorning(info) {
  const occ = occasionOf(info);
  const verse = verseOfDay(info.ts);
  const lines = [
    "صبح بخیر؛ همراه وُدّا",
    "",
    SEP,
    "",
    info.weekday,
    `شمسی: ${info.jalaliFull}`,
    `قمری: ${info.hijriFull}${info.hijriApprox ? " (تقریبی)" : ""}`,
    `مناسبت امروز: ${occ ? occ.title : "مناسبت خاصی نیست"}`,
  ];
  if (verse) {
    lines.push("", "آیه امروز", `«${verse.text}»`, `— ${verse.surah}، آیه ${faDigits(verse.ayah)}`);
  }
  lines.push(
    "",
    SEP,
    "",
    "امروز را با یاد قرآن آغاز کنید؛ دوره‌ها و جلسات وُدّا در اپ در دسترس است.",
    "",
    SITE_URL,
  );
  return lines.join("\n");
}

function buildNight(info) {
  const friday = info.weekday === "جمعه";
  const verse = verseOfDay(info.ts);
  const lines = [friday ? "شب جمعه؛ همراه وُدّا" : "شب بخیر؛ همراه وُدّا", "", SEP, ""];
  if (verse) {
    lines.push("آیه امروز", `«${verse.text}»`, `— ${verse.surah}، آیه ${faDigits(verse.ayah)}`, "");
  }
  if (friday) {
    lines.push(
      "شب جمعه، شب زیارت و دعاست؛ اگر امشب تلاوت کردید، آن را برای اموات و عزیزانتان هدیه کنید.",
      "",
    );
  }
  lines.push(
    SEP,
    "",
    friday
      ? "اوقات فراغت جمعه را به یادگیری قرآن اختصاص دهید."
      : "فردا هم با دوره‌ها و جلسات تازه در خدمت شما هستیم.",
    "",
    SITE_URL,
  );
  return lines.join("\n");
}

// اگر ماژول محتوا در دسترس نباشد: متن سادهٔ تقویمی
function buildSimple(info) {
  const occ = occasionOf(info);
  return [
    `${info.weekday} — ${info.jalaliFull}`,
    `قمری: ${info.hijriFull}${info.hijriApprox ? " (تقریبی)" : ""}`,
    `مناسبت امروز: ${occ ? occ.title : "مناسبت خاصی نیست"}`,
    "",
    SITE_URL,
  ].join("\n");
}

function buildSlotText(slot, ts) {
  const info = tehranDayInfo(ts);
  if (!CONTENT) return buildSimple(info);
  if (slot === "09:00") return buildMorning(info);
  if (slot === "21:00") return buildNight(info);
  return buildSimple(info);
}

let contentBusy = false;
async function contentTick() {
  if (contentBusy) return;
  contentBusy = true;
  try {
    const now = Date.now();
    const p = tehranParts(now);
    const today = `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
    pruneContentSlots(today);
    const hourKey = pad2(p.hour);
    for (const slot of CONTENT_SLOTS) {
      const slotHour = slot.slice(0, 2);
      if (hourKey !== slotHour) continue; // فقط در ساعت همان اسلات
      const key = `${today}T${slotHour}`;
      if (state.contentSlots[key]) continue;
      const targets = [CHANNEL_CHAT_ID, ADMIN_CHAT_ID].filter(Boolean);
      if (!targets.length) {
        logErr("[content] CHANNEL_CHAT_ID/ADMIN_CHAT_ID تنظیم نشده است — اسلات علامت‌گذاری شد");
        state.contentSlots[key] = true;
        saveState();
        continue;
      }
      const text = buildSlotText(slot, now);
      let ok = true;
      for (const t of targets) ok = (await sendMessage(t, text)) && ok;
      if (ok) {
        state.contentSlots[key] = true;
        saveState(); // در حالت dry-run فقط در حافظه
        log(`[content] slot ${slot} sent (${key})`);
      }
    }
  } catch (e) {
    logErr(`[content] ${e.message}`);
  } finally {
    contentBusy = false;
  }
}

// ---------- CLI: --check ----------
async function check() {
  let ok = true;
  try {
    const me = await bale("getMe");
    log(`[check] bale ok: @${me?.username} (id ${me?.id})`);
  } catch (e) {
    logErr(`[check] bale getMe failed: ${e.message}`);
    ok = false;
  }
  try {
    await api("/resources");
    log(`[check] backend ok: ${API_BASE}/resources`);
  } catch (e) {
    logErr(`[check] backend failed: ${e.message}`);
    ok = false;
  }
  process.exit(ok ? 0 : 1);
}

// ---------- CLI: --once --slot HH:MM ----------
async function runOnce() {
  const slot = FORCE_SLOT && /^\d{2}:\d{2}$/.test(FORCE_SLOT) ? FORCE_SLOT : "09:00";
  const targets = [CHANNEL_CHAT_ID, ADMIN_CHAT_ID].filter(Boolean);
  if (!targets.length) {
    logErr("[once] CHANNEL_CHAT_ID/ADMIN_CHAT_ID تنظیم نشده است");
    process.exit(1);
  }
  const now = Date.now();
  const p = tehranParts(now);
  const key = `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${slot.slice(0, 2)}`;
  const text = buildSlotText(slot, now);
  let ok = true;
  for (const t of targets) ok = (await sendMessage(t, text)) && ok;
  if (!DRY && ok) {
    state.contentSlots[key] = true;
    saveState();
  }
  log(`[once] slot ${slot} done (ok=${ok}, dry=${DRY})`);
  process.exit(ok ? 0 : 1);
}

// ---------- شروع ----------
async function main() {
  const info = tehranDayInfo();
  log(
    `[boot] bale-bot started | dry=${DRY} | api=${API_BASE} | now=${pad2(info.p.hour)}:${pad2(info.p.minute)} ${info.jalaliFull}`,
  );
  log(`[calendar] ${CALENDAR_SOURCE} | hijri data: ${HIJRI_RANGE.from} -> ${HIJRI_RANGE.to}`);
  log(`[secret] bot-secret ${SECRET ? "loaded" : "MISSING (قابلیت‌های حساب غیرفعال می‌ماند)"}`);

  if (CHECK) return check();
  if (TEST_SEND) {
    if (!TEST_TARGET || !TEST_TEXT) {
      logErr("usage: --test-send <chat_id> <text>");
      process.exit(1);
    }
    const ok = await sendMessage(TEST_TARGET, TEST_TEXT);
    process.exit(ok ? 0 : 1);
  }
  if (ONCE) return runOnce();

  if (DRY) {
    // پیش‌نمایش: بدون getUpdates (برای جلوگیری از تعارض با نمونهٔ اصلی)
    log("[dry-run] content/events preview mode — getUpdates skipped");
    await contentTick();
    await eventsTick();
    setInterval(() => contentTick(), CONTENT_POLL_SEC * 1000);
    setInterval(() => eventsTick(), EVENTS_POLL_SEC * 1000);
    return;
  }

  if (!TOKEN) {
    logErr(`[boot] token file not readable: ${TOKEN_FILE}`);
    process.exit(1);
  }

  // پاک‌سازی وب‌هوک قدیمی (خطا نادیده گرفته می‌شود)
  try {
    await bale("deleteWebhook");
    log("[boot] webhook cleared");
  } catch (e) {
    logErr(`[boot] deleteWebhook ignored: ${e.message}`);
  }
  try {
    const me = await bale("getMe");
    log(`[boot] bot @${me?.username} (id ${me?.id})`);
  } catch (e) {
    logErr(`[boot] getMe failed: ${e.message}`);
    process.exit(1);
  }

  setInterval(() => eventsTick(), EVENTS_POLL_SEC * 1000);
  setInterval(() => contentTick(), CONTENT_POLL_SEC * 1000);
  await updateLoop();
}

// ---------- پایداری فرایند ----------
process.on("unhandledRejection", (r) => logErr(`[unhandledRejection] ${r?.message || r}`));
process.on("uncaughtException", (e) => logErr(`[uncaughtException] ${e?.message || e}`));
process.on("SIGTERM", () => {
  try {
    saveState();
  } catch {}
  log("[shutdown] SIGTERM — state saved, exiting");
  process.exit(0);
});

main().catch((e) => {
  logErr(`[fatal] ${e?.message || e}`);
  process.exit(1);
});
