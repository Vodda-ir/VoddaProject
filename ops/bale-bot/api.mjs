// ============================================================
// api.mjs — کلاینت‌های شبکه ربات وُدّا
// ------------------------------------------------------------
//  • bale()  — Bale Bot API (tapi.bale.ai) با تلاش مجدد 429
//  • api()   — بک‌اند وُدّا با X-Bot-Secret یا Bearer
//  • صف ارسال با محدودیت نرخ برای هر چت + شکاف سراسری
//  • sendText / sendCard / sendContact / answerCb / editMessage
// ============================================================

import http from "node:http";
import https from "node:https";

const BALE_BASE = "https://tapi.bale.ai";

let TOKEN = "";
let SECRET = "";
let API_BASE = "";
let DRY = false;

export function configClients({ token = "", secret = "", apiBase = "", dry = false }) {
  TOKEN = token;
  SECRET = secret;
  API_BASE = apiBase.replace(/\/$/, "");
  DRY = dry;
}

export const hasToken = () => Boolean(TOKEN);
export const hasSecret = () => Boolean(SECRET);

// ---------- لاگ ----------
const isoNow = () => new Date().toISOString();
export const log = (m) => console.log(`${isoNow()} ${m}`);
export const logErr = (m) => console.error(`${isoNow()} ${m}`);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- HTTP عمومی ----------
function requestJson(urlStr, { method = "GET", headers = {}, body = null, timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = new URL(urlStr);
    } catch {
      return reject(new Error("bad url"));
    }
    const mod = url.protocol === "http:" ? http : https;
    const req = mod.request(url, { method, headers, timeout: timeoutMs }, (res) => {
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
    });
    req.on("timeout", () => req.destroy(new Error("request timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

// ---------- کلاینت بله ----------
export async function bale(method, body = {}, query = null, opts = {}) {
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
  if (res.status === 429) {
    const ra = Number(res.json?.parameters?.retry_after ?? res.json?.retry_after ?? 3);
    const waitSec = Number.isFinite(ra) && ra > 0 ? Math.min(ra, 30) : 3;
    log(`[bale] ${method} 429 — retry after ${waitSec}s`);
    await sleep(waitSec * 1000 + 250);
    res = await call();
  }
  if (!res.json || res.json.ok !== true) {
    const err = new Error(`bale ${method}: ${res.json?.description || `HTTP ${res.status}`}`);
    err.baleCode = res.json?.error_code ?? res.status;
    throw err;
  }
  return res.json.result;
}

// ---------- کلاینت بک‌اند ----------
export async function api(path, { method = "GET", body, secret, token } = {}) {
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
export function itemsOf(resp, ...keys) {
  if (Array.isArray(resp)) return resp;
  if (!resp || typeof resp !== "object") return [];
  for (const k of ["items", ...keys]) {
    if (Array.isArray(resp[k])) return resp[k];
  }
  if (Array.isArray(resp.data)) return resp.data;
  return [];
}

// ---------- صف ارسال (محدودیت نرخ) ----------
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
  const p = sendChain.then(() => reserveSendSlot(String(chatId))).then(fn);
  sendChain = p.then(
    () => {},
    () => {},
  );
  return p;
}

// ---------- ارسال‌ها ----------
function clipText(t, max = 4000) {
  const s = String(t ?? "");
  return s.length <= max ? s : `${s.slice(0, max)}…`;
}

export async function sendMessage(chatId, text, extra = {}) {
  const body = { chat_id: chatId, text: clipText(text), disable_web_page_preview: true, ...extra };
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

// ارسال با تحویل گزارش‌شده — برای اعلان‌های مهم (needed در هشدار ادمین)
export async function sendMessageStrict(chatId, text, extra = {}) {
  const body = { chat_id: chatId, text: clipText(text), disable_web_page_preview: true, ...extra };
  if (DRY) {
    log(`[dry-run] strict message -> ${chatId}`);
    return true;
  }
  return queueSend(String(chatId), () => bale("sendMessage", body).then(() => true));
}

export async function sendContact(chatId, phone, firstName, extra = {}) {
  if (DRY) {
    log(`[dry-run] contact ${firstName} -> ${chatId}`);
    return true;
  }
  return queueSend(String(chatId), async () => {
    try {
      await bale("sendContact", { chat_id: chatId, phone_number: phone, first_name: firstName, ...extra });
      return true;
    } catch (e) {
      logErr(`[contact] failed -> ${chatId}: ${e.message}`);
      return false;
    }
  });
}

export async function answerCb(id, text = "", opts = {}) {
  if (DRY) return true;
  try {
    await bale("answerCallbackQuery", { callback_query_id: id, text: text || undefined, ...opts });
    return true;
  } catch (e) {
    logErr(`[callback-ack] ${e.message}`);
    return false;
  }
}

export async function editMessage(chatId, messageId, text, markup = null) {
  if (DRY) return true;
  try {
    await bale("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: clipText(text),
      disable_web_page_preview: true,
      ...(markup ? { reply_markup: markup } : {}),
    });
    return true;
  } catch (e) {
    logErr(`[edit] ${e.message}`);
    return false;
  }
}

export { requestJson };
