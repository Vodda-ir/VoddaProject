// ============================================================
// digest.mjs — محتوای روزانهٔ کانال (صبح ۰۹:۰۰ / شب ۲۱:۰۰ تهران)
// ------------------------------------------------------------
// تقویم شمسی/قمری + مناسبت رسمی + آیهٔ روز — با قالب جدید وُدّا
// ============================================================

import {
  toJalaali,
  gregorianToHijri as toHijri,
  WEEKDAYS,
  JALALI_MONTHS,
  HIJRI_MONTHS,
  faDigits,
} from "./calendar.mjs";
import { EMO, SEP, card, tehranParts } from "./ui.mjs";

const TEHRAN_OFFSET = 3.5 * 3600 * 1000;
const pad2 = (n) => String(n).padStart(2, "0");

export function makeDigestEngine({ CONTENT, OFFICIAL_OCCASIONS }) {
  function dayInfo(ts = Date.now()) {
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

  const shorten = (s, n = 90) => {
    const str = String(s);
    if (str.length <= n) return str;
    const cut = str.lastIndexOf(" ", n);
    return `${str.slice(0, cut > 0 ? cut : n)}…`;
  };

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

  function buildMorning(info, siteUrl) {
    const occ = occasionOf(info);
    const verse = verseOfDay(info.ts);
    const rows = [
      [`${EMO_W(info.weekday)} ${info.weekday}`],
      [`${EMO.date} شمسی: ${info.jalaliFull}`],
      [`${EMO.time} قمری: ${info.hijriFull}${info.hijriApprox ? " (تقریبی)" : ""}`],
      [`${EMO.gift} مناسبت: ${occ ? occ.title : "مناسبت خاصی نیست"}`],
    ];
    if (verse) {
      rows.push("");
      rows.push([`${EMO.resources} آیهٔ امروز:`]);
      rows.push([`«${verse.text}»`]);
      rows.push([`${EMO.note} ${verse.surah}، آیهٔ ${faDigits(verse.ayah)}`]);
    }
    rows.push("");
    rows.push([`${EMO.courses} امروز را با یاد قرآن آغاز کنید؛ دوره‌ها و جلسات وُدّا در اپ در دسترس است.`]);
    return card("صبح بخیر؛ همراه وُدّا", rows, `${EMO.web} ${siteUrl}`, { icon: "☀️" });
  }

  function buildNight(info, siteUrl) {
    const friday = info.weekday === "جمعه";
    const verse = verseOfDay(info.ts);
    const rows = [];
    if (verse) {
      rows.push([`${EMO.resources} آیهٔ امروز:`]);
      rows.push([`«${verse.text}»`]);
      rows.push([`${EMO.note} ${verse.surah}، آیهٔ ${faDigits(verse.ayah)}`]);
      rows.push("");
    }
    if (friday) {
      rows.push([`${EMO.about} شب جمعه، شب زیارت و دعاست؛ اگر امشب تلاوت کردید، آن را برای اموات و عزیزانتان هدیه کنید.`]);
      rows.push("");
    }
    rows.push([
      friday
        ? `${EMO.sessions} اوقات فراغت جمعه را به یادگیری قرآن اختصاص دهید.`
        : `${EMO.sessions} فردا هم با دوره‌ها و جلسات تازه در خدمت شما هستیم.`,
    ]);
    return card(friday ? "شب جمعه؛ همراه وُدّا" : "شب بخیر؛ همراه وُدّا", rows, `${EMO.web} ${siteUrl}`, { icon: "🌙" });
  }

  function buildSimple(info, siteUrl) {
    const occ = occasionOf(info);
    return card(
      `${EMO_W(info.weekday)} ${info.weekday} — همراه وُدّا`,
      [
        [`${EMO.date} شمسی: ${info.jalaliFull}`],
        [`${EMO.time} قمری: ${info.hijriFull}${info.hijriApprox ? " (تقریبی)" : ""}`],
        [`${EMO.gift} مناسبت: ${occ ? occ.title : "مناسبت خاصی نیست"}`],
      ],
      `${EMO.web} ${siteUrl}`,
      { icon: "🌿" },
    );
  }

  const EMO_W = (wd) =>
    ({ "جمعه": "🕌", "شنبه": "🌱", "یکشنبه": "🌿", "دوشنبه": "🌿", "سه‌شنبه": "🌿", "چهارشنبه": "🌿", "پنجشنبه": "🌤️" }[wd] || "🌿");

  return { dayInfo, buildSlotText(slot, ts, siteUrl) {
    const info = dayInfo(ts);
    if (!CONTENT) return buildSimple(info, siteUrl);
    if (slot === "09:00") return buildMorning(info, siteUrl);
    if (slot === "21:00") return buildNight(info, siteUrl);
    return buildSimple(info, siteUrl);
  } };
}

export const CONTENT_SLOTS = ["09:00", "21:00"];
