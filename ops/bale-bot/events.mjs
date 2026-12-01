// ============================================================
// events.mjs — موتور رویدادها (صف خروجی بک‌اند → کارت بله)
// ------------------------------------------------------------
// قرارداد با بک‌اند (فاز B):
//   هر رویداد: {id, chat_id, kind, text, data?}
//   data JSON: { t: عنوان, i: ایموجی‌کلید, r: [[برچسب, مقدار]...],
//                f: فوتر, b: [{l: برچسب, cb|u|s: مقصد}, ...] }
//   اگر data نبود → متن خام در قالب کارت عمومی نمایش داده می‌شود.
// ============================================================

import { api, sendMessage, sendContact, log, logErr } from "./api.mjs";
import { EMO, card, pairButtons, btnUrl, btnMenu, btnHelp, dedupeButtons } from "./ui.mjs";
import { CTX } from "./flows.mjs";

// ---------- آیکون هر نوع رویداد (وقتی data نیست) ----------
const KIND_META = {
  otp: { icon: EMO.security, title: "کد ورود وُدّا" },
  login_alert: { icon: EMO.security, title: "هشدار امنیتی حساب" },
  session_reminder: { icon: EMO.sessions, title: "یادآور جلسه" },
  session_request: { icon: EMO.inbox, title: "درخواست جلسهٔ جدید" },
  session_decided: { icon: EMO.sessions, title: "وضعیت جلسه" },
  session_done: { icon: EMO.rate, title: "جلسه انجام شد" },
  payment: { icon: EMO.wallet, title: "تراکنش مالی" },
  wallet: { icon: EMO.wallet, title: "کیف پول" },
  settlement: { icon: EMO.money, title: "تسویه حساب" },
  dispatch: { icon: EMO.inbox, title: "فراخوان" },
  support: { icon: EMO.support, title: "پشتیبانی" },
  ceremony: { icon: EMO.ceremonies, title: "مراسم" },
  challenge: { icon: EMO.gift, title: "چالش" },
  vc_fallback: { icon: EMO.vc, title: "جلسهٔ فوری" },
  bale_call: { icon: EMO.vc, title: "جلسه در بله" },
  bale_call_contact: { icon: EMO.vc, title: "مخاطب جلسه در بله" },
  daily_digest: { icon: EMO.today, title: "برنامهٔ امروز" },
  weekly_report: { icon: EMO.stats, title: "گزارش هفتگی" },
  link_welcome: { icon: EMO.link, title: "اتصال حساب" },
  notification: { icon: EMO.notif, title: "اعلان وُدّا" },
  // نتیجهٔ رسیدگی اختلاف — کارت کامل با متن رأی و مبالغ
  dispute: { icon: EMO.disputes, title: "اختلاف جلسه" },
  // پیام‌های بخش‌محور مدیریت — کادر 🛡️ متمایز برای حساب ادمین
  admin_notice: { icon: EMO.admin, title: "پیام مدیریت" },
};

// ---------- ساخت دکمه‌ها از data.b ----------
function buttonsOf(b) {
  if (!Array.isArray(b)) return [];
  const items = [];
  for (const x of b.slice(0, 8)) {
    if (!x?.l) continue;
    if (x.u) items.push(btnUrl(x.l, x.u));
    else if (x.cb) items.push({ text: x.l, callback_data: String(x.cb).slice(0, 64) });
    else if (x.s) {
      // پرش به بخش درون‌ربات
      const payload = Buffer.from(JSON.stringify({ s: x.s })).toString("base64url");
      items.push({ text: x.l, callback_data: `ev:${payload}`.slice(0, 64) });
    }
  }
  return items;
}

// ---------- رندر رویداد ----------
export function renderEvent(ev) {
  const kind = String(ev?.kind || "notification");
  let d = null;
  try {
    if (ev?.data) d = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
  } catch {
    d = null;
  }
  if (d && (d.t || d.r)) {
    const rows = Array.isArray(d.r) ? d.r : [];
    const text = card(String(d.t || KIND_META[kind]?.title || "اعلان وُدّا"), rows, d.f || "", {
      icon: (d.i && EMO[d.i]) || KIND_META[kind]?.icon || EMO.notif,
    });
    // دکمه‌های بک‌اند + جفت‌سازی بدون هیچ دکمهٔ تکراری
    const items = dedupeButtons(buttonsOf(d.b));
    if (items.length % 2 === 1) items.push(btnMenu);
    if (!items.length) items.push(btnMenu, btnHelp);
    // مخاطب تماس بله — پس از کارت، کارت مخاطب واقعی هم ارسال می‌شود
    const contact = d.contact && d.contact.phone ? { name: String(d.contact.name || "طرف مقابل"), phone: String(d.contact.phone) } : null;
    return { text, markup: { inline_keyboard: pairButtons(items) }, contact };
  }
  // fallback عمومی
  const meta = KIND_META[kind] || { icon: EMO.notif, title: "اعلان وُدّا" };
  const body = String(ev?.text || "").trim();
  const text = card(meta.title, body ? [body] : ["—"], "", { icon: meta.icon });
  return {
    text,
    markup: { inline_keyboard: pairButtons([btnMenu, btnHelp]) },
    contact: null,
  };
}

// ---------- حلقهٔ رویدادها ----------
let eventsBusy = false;

export function makeEventsTick(state, saveState, { dry = false } = {}) {
  return async function eventsTick() {
    if (eventsBusy) return;
    eventsBusy = true;
    try {
      if (!CTX.cfg.botSecret) {
        return; // رمز نیست؛ بخش‌های حساب غیرفعال می‌مانند
      }
      const resp = await api(`/bot/events?cursor=${state.eventCursor}&limit=50`, {
        secret: CTX.cfg.botSecret,
      });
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
        const { text, markup, contact } = renderEvent(ev);
        const ok = await sendMessage(ev?.chat_id, text, markup ? { reply_markup: markup } : {});
        if (!ok) allOk = false;
        // کارت مخاطب تماس بله — مخاطب واقعی طرف مقابل برای تماس یک‌لمسی
        if (ok && contact?.phone) {
          const contactOk = await sendContact(ev?.chat_id, contact.phone, contact.name);
          if (!contactOk) logErr(`[events] contact failed chat=${ev?.chat_id}`);
        }
      }
      state.eventCursor = cursor;
      saveState();
      if (dry) {
        log("[events] dry-run — ack ارسال نشد");
        return;
      }
      try {
        await api("/bot/events/ack", {
          method: "POST",
          body: { ids, success: allOk },
          secret: CTX.cfg.botSecret,
        });
      } catch (e) {
        logErr(`[events] ack failed: ${e.message}`);
      }
      log(`[events] processed ${ids.length} (ok=${allOk}) cursor=${cursor}`);
    } catch (e) {
      logErr(`[events] ${e.message}`);
      CTX.alertAdmin?.("خطای صف رویدادها", e.message);
    } finally {
      eventsBusy = false;
    }
  };
}
