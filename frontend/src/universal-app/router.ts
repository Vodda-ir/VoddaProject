import { useSyncExternalStore } from "react";
import type { UniversalAppConfig } from "./config";
import { defaultUniversalAppConfig } from "./config";

export type AppRouteName =
  | "home"
  | "login"
  | "search"
  | "start"
  | "category"
  | "service"
  | "teacher"
  | "book"
  | "sessions"
  | "session"
  | "wallet"
  | "profile"
  | "profile-edit"
  | "dispatch"
  | "free-services"
  | "call-hub"
  | "ceremony-new"
  | "ceremony-calls"
  | "ceremony-call"
  | "ceremony-booking"
  | "presence"
  | "presence-provider"
  | "challenges"
  | "challenge"
  | "course"
  | "placement"
  | "learning"
  | "courses"
  | "resources"
  | "teacher-courses"
  | "teacher-home"
  | "teacher-register"
  | "teacher-requests"
  | "teacher-sessions"
  | "teacher-services"
  | "teacher-work-times"
  | "teacher-wallet"
  | "teacher-withdraw"
  | "teacher-profile"
  | "teacher-reviews"
  | "teacher-dispatch"
  | "teacher-ceremony"
  | "teacher-presence"
  | "admin-home"
  | "not-found";

export type AppRoute = {
  name: AppRouteName;
  pathname: string;
  params: Record<string, string>;
};

export const appRoutePaths = {
  home: "/",
  login: "/login",
  search: "/search",
  start: "/start",
  category: "/category",
  sessions: "/sessions",
  wallet: "/wallet",
  profile: "/profile",
  "profile-edit": "/profile/edit",
  dispatch: "/dispatch",
  "free-services": "/free-services",
  "call-hub": "/call",
  "ceremony-new": "/ceremony/new",
  "ceremony-calls": "/ceremony/calls",
  "challenges": "/challenges",
  placement: "/placement",
  learning: "/learning",
  courses: "/courses",
  resources: "/resources",
  presence: "/presence",
  "teacher-home": "/t",
  "teacher-register": "/t/register",
  "teacher-requests": "/t/requests",
  "teacher-sessions": "/t/sessions",
  "teacher-services": "/t/services",
  "teacher-work-times": "/t/work-times",
  "teacher-wallet": "/t/wallet",
  "teacher-withdraw": "/t/withdraw",
  "teacher-profile": "/t/profile",
  "teacher-reviews": "/t/reviews",
  "teacher-dispatch": "/t/dispatch",
  "teacher-ceremony": "/t/ceremony",
  "teacher-presence": "/t/presence",
  "teacher-courses": "/t/courses",
  "admin-home": "/a",
} as const;

export type StaticAppRouteName = keyof typeof appRoutePaths;
export type DynamicAppRouteName =
  | "teacher"
  | "book"
  | "service"
  | "session"
  | "ceremony-call"
  | "ceremony-booking"
  | "presence-provider"
  | "challenge"
  | "course";

/** مسیرهای داینامیک: الگوی matching + پیشوند ساخت URL از نام مسیر. */
const dynamicRoutes: Record<DynamicAppRouteName, { pattern: RegExp; prefix: string }> = {
  teacher: { pattern: /^\/teacher\/(?<id>[^/]+)$/, prefix: "/teacher" },
  book: { pattern: /^\/book\/(?<id>[^/]+)$/, prefix: "/book" },
  service: { pattern: /^\/service\/(?<id>[^/]+)$/, prefix: "/service" },
  session: { pattern: /^\/session\/(?<id>[^/]+)$/, prefix: "/session" },
  "ceremony-call": { pattern: /^\/ceremony\/calls\/(?<id>[^/]+)$/, prefix: "/ceremony/calls" },
  "ceremony-booking": { pattern: /^\/ceremony\/bookings\/(?<id>[^/]+)$/, prefix: "/ceremony/bookings" },
  "presence-provider": { pattern: /^\/presence\/(?<id>[^/]+)$/, prefix: "/presence" },
  challenge: { pattern: /^\/challenge\/(?<id>[^/]+)$/, prefix: "/challenge" },
  course: { pattern: /^\/course\/(?<id>[^/]+)$/, prefix: "/course" },
};

function isDynamicAppRouteName(name: AppRouteName): name is DynamicAppRouteName {
  return Object.prototype.hasOwnProperty.call(dynamicRoutes, name);
}

const listeners = new Set<() => void>();
let listening = false;

function emitRouteChange() {
  listeners.forEach((listener) => listener());
}

function ensureBrowserListeners() {
  if (typeof window === "undefined" || listening) return;
  window.addEventListener("popstate", emitRouteChange);
  listening = true;
}

function subscribe(listener: () => void) {
  ensureBrowserListeners();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function currentPathname() {
  return typeof window === "undefined" ? "/" : window.location.pathname;
}

function stripBasePath(pathname: string, config: UniversalAppConfig) {
  const basePath = config.basePath;
  if (!basePath) return pathname || "/";
  if (pathname === basePath) return "/";
  if (pathname.startsWith(`${basePath}/`)) return pathname.slice(basePath.length) || "/";
  return pathname;
}

function segmentMatch(pathname: string, pattern: RegExp, name: AppRouteName): AppRoute | null {
  const match = pathname.match(pattern);
  if (!match) return null;
  return { name, pathname, params: match.groups ?? {} };
}

export function resolveAppRoute(
  pathname: string,
  config: UniversalAppConfig = defaultUniversalAppConfig,
): AppRoute {
  const path = stripBasePath(pathname, config).replace(/\/+$/, "") || "/";
  const staticRoutes = Object.entries(appRoutePaths).reduce<Record<string, StaticAppRouteName>>(
    (routes, [name, routePath]) => {
      routes[routePath] = name as StaticAppRouteName;
      return routes;
    },
    {},
  );
  const staticName = staticRoutes[path];
  if (staticName) return { name: staticName, pathname: path, params: {} };
  for (const name of Object.keys(dynamicRoutes) as DynamicAppRouteName[]) {
    const matched = segmentMatch(path, dynamicRoutes[name].pattern, name);
    if (matched) return matched;
  }
  return { name: "not-found", pathname: path, params: {} };
}

export function appPath(name: StaticAppRouteName): string;
export function appPath(name: DynamicAppRouteName, params: { id: string }): string;
export function appPath(name: StaticAppRouteName | DynamicAppRouteName, params?: { id: string }) {
  if (isDynamicAppRouteName(name)) {
    const id = params?.id?.trim();
    if (!id) throw new Error(`Missing route parameter \"id\" for ${name}`);
    return `${dynamicRoutes[name].prefix}/${encodeURIComponent(id)}`;
  }
  return appRoutePaths[name];
}

export function appUrl(
  path: string,
  config: UniversalAppConfig = defaultUniversalAppConfig,
) {
  const normalizedPath = path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;
  return `${config.basePath}${normalizedPath}` || "/";
}

export function appRouteUrl(
  name: StaticAppRouteName,
  config?: UniversalAppConfig,
): string;
export function appRouteUrl(
  name: DynamicAppRouteName,
  params: { id: string },
  config?: UniversalAppConfig,
): string;
export function appRouteUrl(
  name: StaticAppRouteName | DynamicAppRouteName,
  paramsOrConfig?: { id: string } | UniversalAppConfig,
  maybeConfig: UniversalAppConfig = defaultUniversalAppConfig,
) {
  if (isDynamicAppRouteName(name)) {
    return appUrl(appPath(name, paramsOrConfig as { id: string }), maybeConfig);
  }
  return appUrl(appPath(name), (paramsOrConfig as UniversalAppConfig | undefined) ?? defaultUniversalAppConfig);
}

export function navigateApp(
  path: string,
  config: UniversalAppConfig = defaultUniversalAppConfig,
  options: { replace?: boolean } = {},
) {
  if (typeof window === "undefined") return;
  const url = appUrl(path, config);
  if (options.replace) window.history.replaceState({}, "", url);
  else window.history.pushState({}, "", url);
  emitRouteChange();
}

/* ── مسیر بازگشت (returnTo) ──
 * قیف ثبت‌نام استاد (و هر لینک عمیق دیگری) پیش از این مقصد کاربرِ مهمان را به
 * ورود می‌فرستاد و بعد از OTP مسیر مقصد گم می‌شد — متقاضی در خانهٔ اپ رها
 * می‌شد و فرم ثبت‌نام هرگز دیده نمی‌شد. مقصد قبل از پرتاب به ورود در
 * sessionStorage ذخیره و پس از ورود موفق (یا تکمیل پروفایل) مصرف می‌شود. */
const RETURN_ROUTE_STORAGE_KEY = "vodda-app-return-to";

/** مسیر درون‌اپ فعلی (پس از برداشتن basePath) — برای ذخیرهٔ returnTo. */
export function currentAppRoutePath(
  config: UniversalAppConfig = defaultUniversalAppConfig,
): string {
  if (typeof window === "undefined") return "/";
  return stripBasePath(window.location.pathname, config).replace(/\/+$/, "") || "/";
}

/** مقصد کاربر را برای بازگشتِ پس از ورود ذخیره می‌کند (idempotent — آخرین مقصد). */
export function setReturnRoute(path: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(RETURN_ROUTE_STORAGE_KEY, path);
  } catch {
    /* حالت ناشناس/حافظهٔ محدود — بدون returnTo ادامه می‌دهیم */
  }
}

/** ذخیره‌شده را می‌خواند و پاک می‌کند؛ نبود یا مسیر ورود = null. */
export function popReturnRoute(): string | null {
  if (typeof window === "undefined") return null;
  let value: string | null = null;
  try {
    value = window.sessionStorage.getItem(RETURN_ROUTE_STORAGE_KEY);
    if (value) window.sessionStorage.removeItem(RETURN_ROUTE_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!value || !value.startsWith("/") || value === "/login") return null;
  return value;
}

export function navigateAppRoute(
  name: StaticAppRouteName,
  config?: UniversalAppConfig,
  options?: { replace?: boolean },
): void;
export function navigateAppRoute(
  name: DynamicAppRouteName,
  params: { id: string },
  config?: UniversalAppConfig,
  options?: { replace?: boolean },
): void;
export function navigateAppRoute(
  name: StaticAppRouteName | DynamicAppRouteName,
  paramsOrConfig?: { id: string } | UniversalAppConfig,
  configOrOptions?: UniversalAppConfig | { replace?: boolean },
  maybeOptions: { replace?: boolean } = {},
) {
  if (isDynamicAppRouteName(name)) {
    navigateApp(
      appPath(name, paramsOrConfig as { id: string }),
      (configOrOptions as UniversalAppConfig | undefined) ?? defaultUniversalAppConfig,
      maybeOptions,
    );
    return;
  }
  navigateApp(
    appPath(name),
    (paramsOrConfig as UniversalAppConfig | undefined) ?? defaultUniversalAppConfig,
    (configOrOptions as { replace?: boolean } | undefined) ?? {},
  );
}

export function useAppRoute(config: UniversalAppConfig = defaultUniversalAppConfig) {
  const pathname = useSyncExternalStore(subscribe, currentPathname, () => "/");
  return resolveAppRoute(pathname, config);
}
