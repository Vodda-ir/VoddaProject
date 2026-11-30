// ============================================================
// ربات بلهٔ وُدّا — لایهٔ پیام‌رسان پلتفرم آموزش قرآن و مداحی
// ------------------------------------------------------------
// معماری ماژولار (بدون هیچ وابستگی خارجی؛ Node.js 20+):
//   bot.mjs    — ورود: پیکربندی، حلقهٔ آپدیت، حلقهٔ رویدادها، محتوا، CLI
//   api.mjs    — کلاینت بله و بک‌اند + صف ارسال با محدودیت نرخ
//   ui.mjs     — سیستم طراحی: کارت استاندارد، ایموجی، کیبورد دودکمه‌ای
//   router.mjs — مسیریابی کامل: کال‌بک، دستور، کیبورد ریپلای، متن آزاد
//   flows.mjs  — جریان‌ها: اتصال سه‌لایه، جلسات، کیف پول، پشتیبانی، …
//   events.mjs — موتور گزارش‌ها: صف بک‌اند → کارت‌های رشدار
//   digest.mjs — محتوای روزانهٔ کانال (۰۹:۰۰ و ۲۱:۰۰ تهران)
//   calendar.mjs / content.mjs — موتور تقویم و محتوا (مشترک با ایتا)
//
// Bale Bot API سازگار با تلگرام: POST https://tapi.bale.ai/bot<TOKEN>/METHOD
// ============================================================

import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname } from "node:path";

import { configClients, bale, sendMessage, sendMessageStrict, log, logErr, sleep, hasToken, hasSecret } from "./api.mjs";
import { card, EMO, SEP, BOT_USER } from "./ui.mjs";
import { CTX } from "./flows.mjs";
import { handleUpdate } from "./router.mjs";
import { makeEventsTick } from "./events.mjs";
import { makeDigestEngine, CONTENT_SLOTS } from "./digest.mjs";

// ---------- پیکربندی ----------
// فایل اختیاری /app/env (یا ENV_FILE): خطوط KEY=VALUE — پایدار در برابر
// بازسازی کانتینر (CHANNEL_CHAT_ID، ADMIN_CHAT_ID، MINI_URL، …)
function loadEnvFile(path) {
  try {
    const raw = readFileSync(path, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const eq = t.indexOf("=");
      if (eq <= 0) continue;
      const k = t.slice(0, eq).trim();
      const v = t.slice(eq + 1).trim();
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnvFile(process.env.ENV_FILE || "/app/env");

const TOKEN_FILE = process.env.TOKEN_FILE || "/app/token";
const BOT_SECRET_FILE = process.env.BOT_SECRET_FILE || "/app/bot-secret";
const API_BASE = process.env.API_BASE || "https://api.vodda.ir/api/v1";
const SITE_URL = process.env.SITE_URL || "https://vodda.ir";
const APP_URL = process.env.APP_URL || "https://app.vodda.ir";
const MINI_URL = process.env.MINI_URL || `${APP_URL}/bale-mini/index.html`;
const BOT_USER_ENV = process.env.BOT_USER || BOT_USER;
const CHANNEL_CHAT_ID = process.env.CHANNEL_CHAT_ID || "";
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || "";
const STATE_FILE = process.env.STATE_FILE || "/app/state.json";
const EVENTS_POLL_SEC = Math.max(3, Number(process.env.EVENTS_POLL_SEC || 10) || 10);
const CONTENT_POLL_SEC = Math.max(10, Number(process.env.CONTENT_POLL_SEC || 60) || 60);
const BALE_TIMEOUT_SEC = Math.max(5, Number(process.env.BALE_TIMEOUT_SEC || 25) || 25);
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

// ---------- پیکربندی کلاینت‌ها و زمینهٔ جریان‌ها ----------
configClients({ token: TOKEN, secret: SECRET, apiBase: API_BASE, dry: DRY });
CTX.cfg = {
  apiBase: API_BASE,
  siteUrl: SITE_URL,
  appUrl: APP_URL,
  miniUrl: MINI_URL,
  botUser: BOT_USER_ENV,
  botSecret: SECRET,
  channelChatId: CHANNEL_CHAT_ID,
  adminChatId: ADMIN_CHAT_ID,
};

// ---------- ماژول محتوا (اختیاری) ----------
let CONTENT = null;
try {
  CONTENT = await import("./content.mjs");
} catch (e) {
  logErr(`[content] load failed: ${e.message} — پیام‌های روزانه به حالت ساده می‌روند`);
}

let OFFICIAL_OCCASIONS = {};
try {
  const data = JSON.parse(readFileSync(OCCASIONS_FILE, "utf8"));
  OFFICIAL_OCCASIONS = data.byDate || {};
  log(`[occasions] ${Object.keys(OFFICIAL_OCCASIONS).length} روز مناسبت‌دار از تقویم رسمی`);
} catch (e) {
  logErr(`[occasions] load failed: ${e.message}`);
}

const DIGEST = makeDigestEngine({ CONTENT, OFFICIAL_OCCASIONS });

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
  if (DRY) return;
  try {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    const tmp = `${STATE_FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 2));
    renameSync(tmp, STATE_FILE);
  } catch (e) {
    logErr(`[state] write failed: ${e.message}`);
  }
}

function pruneContentSlots(today) {
  for (const k of Object.keys(state.contentSlots)) {
    if (!k.startsWith(today)) delete state.contentSlots[k];
  }
}

// ---------- هشدار ادمین (با سقف نرخ ۱۰ دقیقه) ----------
let lastAlertAt = 0;
const alertHistory = new Map(); // کلید → زمان آخرین هشدار
CTX.alertAdmin = async (title, detail = "", key = null) => {
  if (!ADMIN_CHAT_ID || DRY) return;
  const now = Date.now();
  const k = key || title;
  if (now - (alertHistory.get(k) || 0) < 10 * 60 * 1000) return;
  alertHistory.set(k, now);
  const text = card(
    "هشدار فنی ربات",
    [
      [`${EMO.warn} ${title}`],
      detail ? [`${EMO.note} ${String(detail).slice(0, 300)}`] : null,
      "",
      [`${EMO.time} ${new Date().toISOString()}`],
    ].filter(Boolean),
    "",
    { icon: "🛡️" },
  );
  try {
    await sendMessageStrict(ADMIN_CHAT_ID, text);
    log(`[alert] sent: ${title}`);
  } catch (e) {
    logErr(`[alert] failed: ${e.message}`);
  }
};

// ---------- حلقهٔ آپدیت (long polling) ----------
let consecutiveUpdateErrors = 0;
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
      consecutiveUpdateErrors = 0;
    } catch (e) {
      consecutiveUpdateErrors++;
      logErr(`[updates] ${e.message} — تلاش مجدد پس از ۵ ثانیه (${consecutiveUpdateErrors})`);
      if (consecutiveUpdateErrors >= 5) {
        await CTX.alertAdmin("خطای پیوستهٔ دریافت آپدیت‌ها از بله", e.message, "update-loop");
      }
      await sleep(5000);
      continue;
    }
    if (!Array.isArray(updates) || !updates.length) continue;
    for (const u of updates) {
      if (!u || typeof u.update_id !== "number") continue;
      state.offset = u.update_id + 1;
      saveState();
      try {
        await handleUpdate(u, lookupSafe);
      } catch (e) {
        logErr(`[update] ${u.update_id}: ${e.message}`);
      }
    }
  }
}

async function lookupSafe(chatId) {
  try {
    const { api } = await import("./api.mjs");
    return await api(`/bot/lookup/${chatId}`, { secret: SECRET });
  } catch (e) {
    logErr(`[lookup] ${e.message}`);
    return null;
  }
}

// ---------- حلقهٔ رویدادها ----------
const eventsTick = makeEventsTick(state, saveState, { dry: DRY });

// ---------- محتوای روزانهٔ کانال ----------
const pad2 = (n) => String(n).padStart(2, "0");
let contentBusy = false;
async function contentTick() {
  if (contentBusy) return;
  contentBusy = true;
  try {
    const { tehranParts } = await import("./ui.mjs");
    const now = Date.now();
    const p = tehranParts(now);
    const today = `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
    pruneContentSlots(today);
    const hourKey = pad2(p.hour);
    for (const slot of CONTENT_SLOTS) {
      const slotHour = slot.slice(0, 2);
      if (hourKey !== slotHour) continue;
      const key = `${today}T${slotHour}`;
      if (state.contentSlots[key]) continue;
      const targets = [CHANNEL_CHAT_ID, ADMIN_CHAT_ID].filter(Boolean);
      if (!targets.length) {
        state.contentSlots[key] = true;
        saveState();
        continue;
      }
      const text = DIGEST.buildSlotText(slot, now, SITE_URL);
      let ok = true;
      for (const t of targets) ok = (await sendMessage(t, text)) && ok;
      if (ok) {
        state.contentSlots[key] = true;
        saveState();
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
    const { api } = await import("./api.mjs");
    await api("/resources");
    log(`[check] backend ok: ${API_BASE}/resources`);
  } catch (e) {
    logErr(`[check] backend failed: ${e.message}`);
    ok = false;
  }
  log(`[check] bot-secret: ${SECRET ? "loaded" : "MISSING — قابلیت‌های حساب غیرفعال می‌مانند"}`);
  log(`[check] admin chat: ${ADMIN_CHAT_ID ? "set" : "not set"} | channel: ${CHANNEL_CHAT_ID ? "set" : "not set"}`);
  log(`[check] mini url: ${MINI_URL}`);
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
  const { tehranParts } = await import("./ui.mjs");
  const p = tehranParts(now);
  const key = `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${slot.slice(0, 2)}`;
  const text = DIGEST.buildSlotText(slot, now, SITE_URL);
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
  const info = DIGEST.dayInfo();
  log(
    `[boot] bale-bot v2 started | dry=${DRY} | api=${API_BASE} | now=${pad2(info.p.hour)}:${pad2(info.p.minute)} ${info.jalaliFull}`,
  );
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
    log("[dry-run] preview mode — getUpdates skipped");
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
  if (!SECRET) {
    await CTX.alertAdmin("bot-secret یافت نشد", "فایل bot-secret روی سرور موجود نیست؛ اتصال حساب و گزارش‌ها غیرفعال‌اند.", "no-secret");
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
