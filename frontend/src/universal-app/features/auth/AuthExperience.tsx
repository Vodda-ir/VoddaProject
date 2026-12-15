"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AppNotificationBanner } from "../notifications/AppNotificationBanner";
import type { FormEvent, ReactNode } from "react";
import type { UniversalAppConfig } from "../../config";
import { usePlatform } from "../../platform/context";
import type { AuthUser } from "../../platform/types";
import {
  navigateApp,
  popReturnRoute,
  resolveAppRoute,
  setReturnRoute,
  currentAppRoutePath,
  type AppRouteName,
} from "../../router";
import { Button, Card, Icon, colors, digitsOnly, shadows, spacing, typography } from "../../ui";
import { useAppearance } from "../../ui/appearance";
import { messageOf } from "../../ui/errorMessage";
import { localizedDigits } from "../../ui/persian";

function normalizedMobile(value: string) {
  return digitsOnly(value, 11);
}

function normalizedOtp(value: string) {
  return digitsOnly(value, 5);
}

const teacherOnlyRoutes = new Set<AppRouteName>([
  "teacher-home",
  "teacher-requests",
  "teacher-sessions",
  "teacher-services",
  "teacher-work-times",
  "teacher-wallet",
  "teacher-withdraw",
  "teacher-profile",
  "teacher-reviews",
]);

export function defaultRouteForUser(user: AuthUser) {
  return user.role === "teacher" ? "/t" : "/";
}

/* مصرفِ returnTo ذخیره‌شده — فقط اگر مسیر معتبر و برای این نقش مجاز باشد؛
 * در غیر این صورت null تا مسیر پیش‌فرض نقش استفاده شود. */
function consumeReturnRoute(user: AuthUser, config: UniversalAppConfig): string | null {
  const returnTo = popReturnRoute();
  if (!returnTo) return null;
  const resolved = resolveAppRoute(returnTo, config);
  if (resolved.name === "not-found" || resolved.name === "login") return null;
  if (!canAccessAppRoute(user, resolved.name)) return null;
  return returnTo;
}

export function canAccessAppRoute(user: AuthUser, routeName: AppRouteName) {
  if (teacherOnlyRoutes.has(routeName)) {
    return user.role === "teacher" || user.role === "admin";
  }

  // Learner routes are intentionally available to every authenticated account.
  // Teacher/admin accounts need this namespace for the learner-mode role switch.
  return true;
}

export function LaunchScreen() {
  const { t, L, dir } = useAppearance();
  return (
    <main
      dir={dir}
      id="main-content"
      data-universal-app="vodda"
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: spacing.xl,
        background: colors.sand50,
        color: colors.ink,
        fontFamily: typography.fontFamily,
      }}
    >
      <div style={{ display: "grid", justifyItems: "center", gap: 12, textAlign: "center" }}>
        <img
          src="/vodda-logo.svg"
          alt={L("وُدّا")}
          width={150}
          height={173}
          style={{ width: 150, height: "auto", display: "block" }}
        />
        <strong
          className="vodda-display"
          style={{ fontSize: 18, color: colors.ink, lineHeight: 1.7 }}
        >
          {t("login_subtitle")}
        </strong>
      </div>
    </main>
  );
}

type SessionBootstrapProps = {
  routeName: AppRouteName;
  config: UniversalAppConfig;
  children: ReactNode;
};

type BootstrapStatus = "loading" | "ready" | "error";

function SessionRestoreError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { L, dir } = useAppearance();
  return (
    <main
      dir={dir}
      id="main-content"
      data-universal-app="vodda"
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: spacing.xl,
        background: colors.sand50,
        color: colors.ink,
        fontFamily: typography.fontFamily,
      }}
    >
      <Card elevated style={{ width: "min(100%, 460px)", textAlign: "center" }}>
        <div style={{ display: "grid", gap: spacing.md, justifyItems: "center" }}>
          <strong style={{ ...typography.title, color: colors.danger }}>{L("اتصال به حساب برقرار نشد")}</strong>
          <p style={{ ...typography.bodySmall, margin: 0, color: colors.inkMuted }}>
            {L(message)}
          </p>
          <Button type="button" onClick={onRetry}>
            {L("تلاش دوباره")}
          </Button>
        </div>
      </Card>
    </main>
  );
}

export function SessionBootstrap({ routeName, config, children }: SessionBootstrapProps) {
  const platform = usePlatform();
  const [sessionUser, setSessionUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<BootstrapStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  // باگ refresh-loop: اجرای دیرهنگامِ یک اعتبارسنجی قدیمی نباید روی session تازه بنشیند.
  const validateGeneration = useRef(0);

  // بازیابی کامل نشست فقط روی mount اول و retry دستی انجام می‌شود؛
  // تغییر مسیر/تب یک refresh سبک است، نه restore کامل (باگ refresh-loop).
  useEffect(() => {
    let cancelled = false;

    async function restore() {
      setStatus("loading");
      setError(null);

      try {
        const [user] = await Promise.all([
          platform.restoreSession(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 450)),
        ]);
        if (cancelled) return;

        setSessionUser(user);
        setStatus("ready");
      } catch (restoreError) {
        if (cancelled) return;
        setError(messageOf(restoreError, "وضعیت ورود از سرور دریافت نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید."));
        setStatus("error");
      }
    }

    void restore();
    return () => {
      cancelled = true;
    };
  }, [platform, retryKey]);

  // refresh سبک هنگام تغییر مسیر: اعتبارسنجی پس‌زمینه بدون remount و بدون
  // فلش صفحهٔ لودینگ. خطای گذرا (شبکه/تب) نشست قبلی را نگه می‌دارد و کاربر
  // به‌اشتباه به ورود پرتاب نمی‌شود (باگ refresh-loop).
  useEffect(() => {
    if (status !== "ready") return;
    const generation = ++validateGeneration.current;
    let cancelled = false;

    platform
      .restoreSession()
      .then((user) => {
        if (cancelled || validateGeneration.current !== generation) return;
        setSessionUser(user);
      })
      .catch(() => {
        // خطای گذرا — نشست شناخته‌شده قبلی حفظ می‌شود.
      });

    return () => {
      cancelled = true;
    };
  }, [platform, routeName, status]);

  // گارد مسیر: هرگز حین status === "loading" ریدایرکت نمی‌زند و همیشه replace
  // می‌کند تا تاریخچه شلوغ نشود (باگ refresh-loop).
  useEffect(() => {
    if (status !== "ready") return;

    if (!sessionUser) {
      if (routeName !== "login") {
        // قبل از پرتاب به ورود، مقصد ذخیره می‌شود تا پس از OTP به همان صفحه برگردیم
        // (قیف ثبت‌نام استاد و لینک‌های عمیق — باگ «پس از ورود فرم ثبت‌نام دیده نمی‌شد»).
        setReturnRoute(currentAppRoutePath(config));
        navigateApp("/login", config, { replace: true });
      }
      return;
    }

    if (sessionUser.needProfile && routeName !== "profile-edit") {
      navigateApp("/profile/edit", config, { replace: true });
      return;
    }

    if (routeName === "login") {
      // نشست بازیابی‌شده روی صفحهٔ ورود — اول مسیر بازگشت ذخیره‌شده، بعد مسیر پیش‌فرض نقش.
      const returnTo = consumeReturnRoute(sessionUser, config);
      if (returnTo) {
        navigateApp(returnTo, config, { replace: true });
        return;
      }
      navigateApp(defaultRouteForUser(sessionUser), config, { replace: true });
      return;
    }

    if (!canAccessAppRoute(sessionUser, routeName)) {
      navigateApp(defaultRouteForUser(sessionUser), config, { replace: true });
    }
  }, [config, routeName, sessionUser, status]);

  if (status === "loading") return <LaunchScreen />;
  if (status === "error") {
    return (
      <SessionRestoreError
        message={error ?? "وضعیت ورود از سرور دریافت نشد."}
        onRetry={() => setRetryKey((value) => value + 1)}
      />
    );
  }

  // تا وقتی ریدایرکت گارد در جراه است، محتوای محافظت‌شده رندر نمی‌شود.
  const redirectPending =
    (!sessionUser && routeName !== "login") ||
    (sessionUser?.needProfile === true && routeName !== "profile-edit") ||
    (sessionUser !== null && routeName === "login") ||
    (sessionUser !== null && !canAccessAppRoute(sessionUser, routeName));

  if (redirectPending) return <LaunchScreen />;

  return (
    <>
      {children}
      {/* باگ notification-banner — بنر اعلان روی همهٔ صفحه‌های اپ با نشست معتبر */}
      <AppNotificationBanner
        runtime={platform}
        active={sessionUser !== null}
        role={sessionUser?.role ?? ""}
        config={config}
      />
    </>
  );
}

type LoginScreenProps = {
  config: UniversalAppConfig;
};

export function LoginScreen({ config }: LoginScreenProps) {
  const platform = usePlatform();
  const { t, L, lang, setLang } = useAppearance();
  const otpRef = useRef<HTMLInputElement>(null);
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [loading, setLoading] = useState<"otp" | "verify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleNotice, setGoogleNotice] = useState<string | null>(null);

  const mobileValid = useMemo(() => /^09\d{9}$/.test(mobile), [mobile]);
  const codeValid = code.length === 5;

  // ورود با گوگل — فقط در وب (در WebView بومی نیازمند مرورگر سیستم و دیپ‌لینک است).
  useEffect(() => {
    if (platform.kind !== "web") return;
    let alive = true;
    platform
      .request<{ data?: { enabled?: boolean } }>("/auth/google/status")
      .then((res) => {
        if (alive) setGoogleEnabled(res?.data?.enabled === true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [platform]);

  // پیام نتیجهٔ بازگشت از گوگل (?google=failed|state|missing)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const result = new URLSearchParams(window.location.search).get("google");
    if (!result) return;
    setGoogleNotice(
      result === "state"
        ? t("login_google_state")
        : t("login_google_failed"),
    );
    // پارامتر را پاک می‌کنیم تا رفرش بعدی پیام را تکرار نکند.
    const url = new URL(window.location.href);
    url.searchParams.delete("google");
    window.history.replaceState(null, "", url.toString());
  }, []);

  useEffect(() => {
    if (!codeSent) return;
    const timer = window.setTimeout(() => otpRef.current?.focus(), 120);
    return () => window.clearTimeout(timer);
  }, [codeSent]);

  // شمارش معکوس ۹۰ ثانیه‌ای ارسال مجدد کد (B2)
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((value) => (value > 0 ? value - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  async function requestOtp(event?: FormEvent) {
    event?.preventDefault();
    if (!mobileValid) {
      setError(t("login_mobile_invalid"));
      return;
    }

    setLoading("otp");
    setError(null);
    try {
      await platform.requestOtp(mobile);
      setCodeSent(true);
      setCode("");
      setResendCooldown(90);
    } catch (requestError) {
      setError(messageOf(requestError, t("error_generic")));
    } finally {
      setLoading(null);
    }
  }

  async function verifyOtp(event?: FormEvent) {
    event?.preventDefault();
    if (!codeValid) {
      setError(t("login_code_invalid"));
      return;
    }

    setLoading("verify");
    setError(null);
    try {
      const result = await platform.verifyOtp(mobile, code);
      if (result.needProfile) {
        // حساب تازه بدون پروفایل — اول پروفایل کامل می‌شود؛ returnTo ذخیره می‌ماند
        // و در پایان «تکمیل پروفایل» مصرف می‌شود.
        navigateApp("/profile/edit", config, { replace: true });
        return;
      }
      const returnTo = consumeReturnRoute(result.user, config);
      navigateApp(returnTo ?? defaultRouteForUser(result.user), config, { replace: true });
    } catch (verifyError) {
      setError(messageOf(verifyError, t("error_generic")));
    } finally {
      setLoading(null);
    }
  }

  function resetMobile() {
    setCodeSent(false);
    setCode("");
    setError(null);
    setResendCooldown(0);
  }

  return (
    <main
      id="main-content"
      data-universal-app="vodda"
      data-platform={platform.kind}
      style={{
        minHeight: "100dvh",
        display: "grid",
        justifyItems: "center",
        alignItems: "start",
        background: colors.sand50,
        color: colors.ink,
        fontFamily: typography.fontFamily,
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 440,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          padding: "max(28px, env(safe-area-inset-top)) 28px max(20px, env(safe-area-inset-bottom))",
        }}
      >
        <div className="vodda-enter" style={{ display: "grid", justifyItems: "center", marginTop: "8dvh" }}>
          <img
            src="/vodda-logo.svg"
            alt={L("وُدّا")}
            width={96}
            height={111}
            style={{ width: 96, height: "auto", display: "block" }}
          />
          <p
            className="vodda-display"
            style={{ margin: "10px 0 0", color: colors.ink, fontSize: 17.5, textAlign: "center", lineHeight: 1.7 }}
          >
            {t("login_subtitle")}
          </p>
        </div>

        {/* انتخاب زبان — کاربر خارجی پیش از ورود هم می‌تواند زبان را عوض کند */}
        <div
          role="group"
          aria-label={t("profile_language")}
          style={{
            display: "flex",
            justifyContent: "center",
            gap: 6,
            marginTop: 16,
            padding: 4,
            borderRadius: 999,
            border: `1px solid ${colors.sand200}`,
            background: colors.surface,
          }}
        >
          {(["fa", "en"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setLang(option)}
              aria-pressed={lang === option}
              style={{
                padding: "6px 18px",
                borderRadius: 999,
                border: 0,
                cursor: "pointer",
                fontFamily: typography.fontFamily,
                fontSize: 12.5,
                fontWeight: lang === option ? 800 : 600,
                color: lang === option ? colors.onOlive : colors.inkMuted,
                background: lang === option ? colors.olive600 : "transparent",
              }}
            >
              {option === "fa" ? t("lang_fa") : t("lang_en")}
            </button>
          ))}
        </div>

        <form
          onSubmit={codeSent ? verifyOtp : requestOtp}
          className="vodda-enter vodda-enter-delay-1"
          style={{ display: "grid", gap: 16, marginTop: 28 }}
        >
          <label style={{ display: "grid", gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: codeSent ? colors.inkFaint : colors.inkSecondary }}>
              {t("login_mobile_label")}
            </span>
            <div style={{ position: "relative" }}>
              <Icon
                name="phone"
                size={20}
                style={{
                  position: "absolute",
                  insetInlineStart: 16,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: codeSent ? colors.inkFaint : colors.olive600,
                }}
              />
              <input className="vodda-input"
                name="mobile"
                inputMode="numeric"
                autoComplete="tel"
                dir="ltr"
                value={localizedDigits(mobile, lang)}
                disabled={codeSent || loading !== null}
                placeholder={L("۰۹××× ××× ×××")}
                onChange={(event) => {
                  setMobile(normalizedMobile(event.target.value));
                  setError(null);
                }}
                style={{
                  width: "100%",
                  minHeight: 58,
                  padding: "12px 46px 12px 16px",
                  textAlign: "center",
                  border: "1px solid " + colors.sand200,
                  borderRadius: 18,
                  outline: "none",
                  color: codeSent ? colors.inkMuted : colors.ink,
                  background: codeSent ? colors.sand100 : colors.surface,
                  boxShadow: codeSent ? "none" : shadows.xs,
                  fontFamily: typography.fontFamily,
                  fontSize: 18,
                  fontWeight: 700,
                  letterSpacing: 2,
                }}
              />
            </div>
          </label>

          {!codeSent ? (
            <Button type="submit" fullWidth loading={loading === "otp"} disabled={!mobileValid} style={{ minHeight: 52 }}>
              {t("login_send_code")}
            </Button>
          ) : (
            <div style={{ display: "grid", gap: 20 }}>
              <p style={{ ...typography.bodySmall, margin: "0 0 -2px", color: colors.inkMuted, textAlign: "center" }}>
                {t("login_code_prompt", { mobile: localizedDigits(mobile, lang) })}
              </p>

              <div
                dir="ltr"
                role="group"
                aria-label={L("کد تأیید پنج رقمی")}
                onClick={() => otpRef.current?.focus()}
                style={{
                  position: "relative",
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 52px))",
                  justifyContent: "center",
                  gap: 8,
                  cursor: "text",
                }}
              >
                {Array.from({ length: 5 }, (_, index) => {
                  const digit = code[index] ?? "";
                  const focused = index === Math.min(code.length, 4) && loading === null;
                  return (
                    <span
                      key={index}
                      aria-hidden="true"
                      style={{
                        height: 56,
                        display: "grid",
                        placeItems: "center",
                        border: focused ? "1.8px solid " + colors.olive500 : "1px solid " + (digit ? colors.olive300 : colors.sand200),
                        borderRadius: 14,
                        color: colors.ink,
                        background: digit ? colors.olive50 : colors.surface,
                        boxShadow: shadows.xs,
                        fontSize: 22,
                        fontWeight: 800,
                      }}
                    >
                      {localizedDigits(digit, lang)}
                    </span>
                  );
                })}
                <input className="vodda-input"
                  ref={otpRef}
                  value={localizedDigits(code, lang)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={loading !== null}
                  maxLength={5}
                  onChange={(event) => {
                    setCode(normalizedOtp(event.target.value));
                    setError(null);
                  }}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    opacity: 0,
                    border: 0,
                    cursor: "text",
                  }}
                  aria-label={L("کد تأیید")}
                />
              </div>

              <Button type="submit" fullWidth loading={loading === "verify"} disabled={!codeValid} style={{ minHeight: 52 }}>
                {t("login_submit")}
              </Button>

              <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12 }}>
                <button
                  type="button"
                  disabled={loading !== null || resendCooldown > 0}
                  onClick={() => void requestOtp()}
                  style={{
                    padding: "12px 2px",
                    border: 0,
                    color: resendCooldown > 0 ? colors.inkFaint : colors.olive600,
                    background: "transparent",
                    fontFamily: typography.fontFamily,
                    fontWeight: 600,
                    cursor: loading !== null || resendCooldown > 0 ? "not-allowed" : "pointer",
                  }}
                >
                  {resendCooldown > 0
                    ? t("login_resend_in", {
                        time: localizedDigits(
                          `${String(Math.floor(resendCooldown / 60)).padStart(2, "0")}:${String(resendCooldown % 60).padStart(2, "0")}`,
                          lang,
                        ),
                      })
                    : t("login_resend")}
                </button>
                <span aria-hidden="true" style={{ width: 3, height: 3, borderRadius: "50%", background: colors.sand200 }} />
                <button
                  type="button"
                  disabled={loading !== null}
                  onClick={resetMobile}
                  style={{
                    padding: "12px 2px",
                    border: 0,
                    color: colors.inkMuted,
                    background: "transparent",
                    fontFamily: typography.fontFamily,
                    fontWeight: 600,
                    cursor: loading ? "not-allowed" : "pointer",
                  }}
                >
                  {t("login_change_number")}
                </button>
              </div>
            </div>
          )}

          {error ? (
            <div
              role="alert"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "12px 16px",
                borderRadius: 14,
                background: colors.clayBackground,
                color: colors.danger,
                ...typography.bodySmall,
              }}
            >
              <Icon name="shield" size={18} />
              <span>{L(error)}</span>
            </div>
          ) : null}

          {googleNotice ? (
            <div
              role="status"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "12px 16px",
                borderRadius: 14,
                background: colors.goldBackground,
                color: colors.goldDark,
                ...typography.bodySmall,
              }}
            >
              <Icon name="shield" size={18} />
              <span>{L(googleNotice)}</span>
            </div>
          ) : null}

          {/* ورود با گوگل — وقتی بک‌اند کلید OAuth داشته باشد نمایش داده می‌شود */}
          {platform.kind === "web" && googleEnabled ? (
            <div style={{ display: "grid", gap: 14, marginTop: 2 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }} aria-hidden="true">
                <span style={{ flex: 1, height: 1, background: colors.sand200 }} />
                <span style={{ fontSize: 12, fontWeight: 600, color: colors.inkFaint }}>{t("login_or")}</span>
                <span style={{ flex: 1, height: 1, background: colors.sand200 }} />
              </div>
              <a
                href={`/api/auth/google/start?next=${encodeURIComponent("/app/")}`}
                style={{
                  minHeight: 52,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 12,
                  borderRadius: 18,
                  border: `1px solid ${colors.sand200}`,
                  background: colors.surface,
                  color: colors.ink,
                  ...typography.label,
                  fontSize: 15,
                  boxShadow: shadows.xs,
                  textDecoration: "none",
                }}
              >
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
                  <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.4 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.9z" />
                  <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.4 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.4-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z" />
                </svg>
                <span>{t("login_google")}</span>
              </a>
            </div>
          ) : null}
        </form>

        {/* نوار اعتماد پایین صفحهٔ ورود (C7) */}
        <div
          className="vodda-enter vodda-enter-delay-2"
          style={{
            marginTop: "auto",
            paddingTop: 26,
            paddingBottom: 10,
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 8,
            borderTop: `1px solid ${colors.sand150}`,
          }}
        >
          {[
            { icon: "shield" as const, labelKey: "trust_secure_pay" as const },
            { icon: "award" as const, labelKey: "trust_teachers" as const },
            { icon: "headphones" as const, labelKey: "trust_support" as const },
          ].map((item) => (
            <div key={item.labelKey} style={{ display: "grid", justifyItems: "center", gap: 5, textAlign: "center" }}>
              <span
                aria-hidden="true"
                style={{
                  width: 34,
                  height: 34,
                  display: "grid",
                  placeItems: "center",
                  borderRadius: 12,
                  background: colors.olive50,
                  color: colors.olive600,
                }}
              >
                <Icon name={item.icon} size={17} />
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: colors.inkMuted }}>{t(item.labelKey)}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
