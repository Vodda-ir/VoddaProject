import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  getCurrentPersianDate,
  getCurrentPersianDateTime,
  ROLE_LABELS,
  STAGE_SHORT_LABELS,
  STAGE_TITLES,
  toEnglishDigits,
  toPersianDigits,
} from '../src/shared/persian.ts';
import type { AuthUser, CustomsStatus, UserRole } from '../src/types.ts';
import {
  db,
  extractChassisCode,
  filterOrdersByPersianDateRange,
  findOrderByChassisCode,
  getAdminStats,
  getOrderById,
  getReportSummary,
  getSettings,
  listAuditActivities,
  listNotifications,
  listOrders,
  listShipments,
  listTickets,
  listUsersPublic,
  newId,
  resolveSafeUploadPath,
  SEED_IMAGE_PATHS,
  seedInitialData,
  syncUserOrderCount,
  UPLOADS_DIR,
  withTransaction,
} from './db.ts';
import {
  createRateLimiter,
  escapeCsvCell,
  generateInviteCode,
  generateSessionToken,
  hashInviteCode,
  hashPassword,
  isSameOriginOrCustomHeader,
  parseCookies,
  safeEqualStrings,
  verifyPassword,
} from './security.ts';
import {
  cleanCatalogParam,
  cleanVinParam,
  decodeVinOnline,
  fetchVehicleMakes,
  fetchVehicleModels,
  fetchVehiclePhotos,
  fetchVehicleSpecsById,
  fetchVehicleTrims,
  fetchVehicleYears,
  isValidVehicleId,
  isValidYear,
  sanitizeVehicleSpecs,
} from './vehicleCatalog.ts';

interface AuthUserRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  role_label: string;
  password_hash: string | null;
  bale_connected: number;
  avatar_url: string | null;
}

interface AuthedRequest extends Request {
  authUser?: AuthUserRow;
  authToken?: string;
  chassisOrder?: {
    id: string;
    vehicleModel: string;
    chassisCode: string;
    customerEmail: string;
  } | null;
}

const SESSION_COOKIE_NAME = 'import_session';
const STAFF_ROLES: UserRole[] = ['admin', 'sales', 'dubai_agent', 'transport_operator'];
const ADMIN_ROLES_SET = new Set<UserRole>(STAFF_ROLES);

const ALLOWED_DOC_MIMES = new Map<string, string>([
  ['application/pdf', 'pdf'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
]);

function isSafeImageRef(value: string): boolean {
  if (!value) return true;
  if (value.startsWith('/src/assets/images/') && !value.includes('..')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= 500_000) {
    return true;
  }
  if (value.startsWith('https://') && value.length <= 600) {
    try {
      const parsed = new URL(value);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'thumb.wikimedia.org' || parsed.hostname === 'upload.wikimedia.org')
      ) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

function toPublicAuthUser(row: AuthUserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    roleLabel: row.role_label,
    baleConnected: Boolean(row.bale_connected),
    avatarUrl: row.avatar_url ?? undefined,
  };
}

function createSession(userId: string, scopeOrderId: string | null = null): string {
  const token = generateSessionToken();
  const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  db.prepare(
    'INSERT INTO sessions (token, user_id, scope_order_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(token, userId, scopeOrderId, expiresAt, new Date().toISOString());
  return token;
}

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 1000 * 60 * 60 * 24 * 7,
    path: '/',
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

function formatFileSizePersian(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = (bytes / (1024 * 1024)).toFixed(1);
    return `${toPersianDigits(mb)} مگابایت`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${toPersianDigits(kb)} کیلوبایت`;
}

function extractDayLabel(persianDate: string): string {
  const parts = persianDate.split('/');
  const day = parts[2] ?? '۱۶';
  return day.replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token = '';
  let authenticatedViaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }

  if (!token) {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      authenticatedViaCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'احراز هویت الزامی است.' });
    return;
  }

  // CSRF check for cookie-authenticated state-changing requests
  const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  if (authenticatedViaCookie && mutatingMethods.has(req.method.toUpperCase())) {
    if (!isSameOriginOrCustomHeader(req)) {
      res.status(403).json({ error: 'درخواست نامعتبر (بررسی امنیتی مبدا ناموفق).' });
      return;
    }
  }

  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.role_label, u.password_hash, u.bale_connected, u.avatar_url, s.expires_at, s.scope_order_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as (AuthUserRow & { expires_at: number; scope_order_id: string | null }) | undefined;

  if (!row || row.expires_at < Date.now()) {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    res.status(401).json({ error: 'نشست کاربری منقضی شده است.' });
    return;
  }

  req.authUser = row;
  req.authToken = token;
  if (row.scope_order_id) {
    const scoped = db
      .prepare('SELECT id, vehicle_model, vin, chassis_code, customer_email FROM orders WHERE id = ?')
      .get(row.scope_order_id) as
      | { id: string; vehicle_model: string; vin: string; chassis_code: string | null; customer_email: string }
      | undefined;
    req.chassisOrder = scoped
      ? {
          id: scoped.id,
          vehicleModel: scoped.vehicle_model,
          chassisCode: scoped.chassis_code ?? extractChassisCode(scoped.vin),
          customerEmail: scoped.customer_email,
        }
      : null;
  } else {
    req.chassisOrder = null;
  }
  next();
}

function requireRoles(...roles: UserRole[]) {
  const allowed = new Set(roles);
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !allowed.has(req.authUser.role)) {
      res.status(403).json({ error: 'سطح دسترسی شما برای انجام این عملیات کافی نیست.' });
      return;
    }
    next();
  };
}

function isStaffUser(user: AuthUserRow): boolean {
  return ADMIN_ROLES_SET.has(user.role);
}

/** در نشستِ ۶-رقم-شاسی، هویت فردی مالک حذف می‌شود — سامانه فقط شاسی را می‌شناسد */
function maskOrderIdentity<T extends { customerName: string; customerEmail: string; customerAvatarUrl?: string }>(
  order: T,
): T {
  return { ...order, customerName: '', customerEmail: '', customerAvatarUrl: undefined };
}

const authRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxAttempts: 20,
  message: 'تعداد تلاش‌ها بیش از حد مجاز است. لطفاً چند دقیقه دیگر مجدداً تلاش کنید.',
});

export function createApiRouter(): express.Router {
  const router = express.Router();

  // Health check
  router.get('/health', (_req, res) => {
    const orderCount = (db.prepare('SELECT COUNT(*) AS cnt FROM orders').get() as { cnt: number }).cnt;
    res.json({ ok: true, database: 'sqlite', ordersCount: orderCount });
  });

  // Auth status (non-secret metadata only)
  router.get('/auth/status', (_req, res) => {
    const adminRow = db
      .prepare('SELECT password_hash FROM users WHERE role = ? LIMIT 1')
      .get('admin') as { password_hash: string | null } | undefined;
    const hasEnvAdminCode = Boolean(process.env.ADMIN_ACCESS_CODE?.trim());
    res.json({
      adminClaimed: Boolean(adminRow?.password_hash),
      hasEnvAdminCode,
    });
  });

  // ورود مشتری فقط با ۶ رقم شمارهٔ شاسی — هیچ اسم، ایمیل یا رمزی لازم نیست
  router.post('/auth/chassis', authRateLimiter, (req, res) => {
    const raw = typeof req.body?.chassis === 'string' ? req.body.chassis : '';
    const digits = toEnglishDigits(raw).replace(/\D+/g, '');

    if (digits.length !== 6) {
      res.status(400).json({ error: 'دقیقاً ۶ رقم شمارهٔ شاسی خودرو را وارد کنید.' });
      return;
    }

    const order = findOrderByChassisCode(digits);
    if (!order) {
      res.status(404).json({
        error:
          'ماشینی با این ۶ رقم شاسی در سامانه ثبت نشده است — این خودرو هنوز به دست ما نرسیده یا در دبی بارگیری نشده است.',
      });
      return;
    }

    // نشست روی حساب مشتریِ همان سفارش سوار می‌شود، اما فقط به همین خودرو اسکوپ می‌شود
    let user = db
      .prepare(
        `SELECT id, name, email, phone, role, role_label, password_hash, bale_connected, avatar_url
         FROM users WHERE lower(email) = lower(?) AND role = 'customer' LIMIT 1`
      )
      .get(order.customerEmail) as AuthUserRow | undefined;

    if (!user) {
      const id = `chassis-${digits}-${newId('usr').slice(0, 8)}`;
      db.prepare(
        `INSERT INTO users (id, name, subtitle, email, phone, role, role_label, password_hash, invite_token_hash, bale_connected, orders_count, avatar_url, created_at)
         VALUES (?, ?, '', ?, '', 'customer', 'مشتری', NULL, NULL, 1, 1, NULL, ?)`
      ).run(id, order.vehicleModel, order.customerEmail.toLowerCase(), getCurrentPersianDate());
      user = db
        .prepare(
          'SELECT id, name, email, phone, role, role_label, password_hash, bale_connected, avatar_url FROM users WHERE id = ?'
        )
        .get(id) as unknown as AuthUserRow;
    }

    const token = createSession(user.id, order.id);
    setSessionCookie(res, token);
    res.json({
      token,
      user: {
        ...toPublicAuthUser(user),
        name: order.vehicleModel,
        email: '',
        phone: '',
        avatarUrl: undefined,
      },
      chassisScope: {
        orderId: order.id,
        chassisCode: digits,
        vehicleModel: order.vehicleModel,
      },
    });
  });

  // Standard Login with scrypt verification
  router.post('/auth/login', authRateLimiter, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const portal =
      req.body?.portal === 'customer' || req.body?.portal === 'admin'
        ? (req.body.portal as 'customer' | 'admin')
        : null;

    if (!email || !password) {
      res.status(400).json({ error: 'ایمیل و رمز عبور الزامی است.' });
      return;
    }

    // ورود مشتریان فقط با ۶ رقم شمارهٔ شاسی است — رمز عبور فقط برای تیم عملیات
    if (portal === 'customer') {
      res.status(403).json({
        error:
          'ورود مشتریان فقط با ۶ رقم شمارهٔ شاسی انجام می‌شود. لطفاً از صفحهٔ ورود مشتری، شش رقم شاسی خودرو را وارد کنید.',
      });
      return;
    }

    const user = db
      .prepare('SELECT id, name, email, phone, role, role_label, password_hash, bale_connected, avatar_url FROM users WHERE lower(email) = ?')
      .get(email) as AuthUserRow | undefined;

    if (!user) {
      res.status(401).json({ error: 'ایمیل یا رمز عبور نادرست است.' });
      return;
    }

    const envCode = process.env.ADMIN_ACCESS_CODE?.trim();
    if (isStaffUser(user) && envCode) {
      if (!safeEqualStrings(password, envCode)) {
        res.status(401).json({ error: 'کد دسترسی مدیر نادرست است.' });
        return;
      }
    } else if (!verifyPassword(password, user.password_hash)) {
      if (user.role === 'admin' && !user.password_hash) {
        res.status(403).json({
          error: 'رمز مدیر هنوز تنظیم نشده است. لطفاً از بخش تنظیم اولیه رمز مدیر در ورودی مدیریت اقدام کنید.',
          needsAdminClaim: true,
        });
        return;
      }
      if (!user.password_hash) {
        res.status(403).json({
          error: 'حساب شما هنوز فعال‌سازی نشده است. لطفاً با کد دعوت، رمز عبور خود را تنظیم کنید.',
        });
        return;
      }
      res.status(401).json({ error: 'ایمیل یا رمز عبور نادرست است.' });
      return;
    }

    if (portal === 'admin' && !isStaffUser(user)) {
      res.status(403).json({
        error: 'این حساب کاربری مشتری است و دسترسی مدیریتی ندارد. لطفاً از درگاه ورود مشتری وارد شوید.',
      });
      return;
    }

    const token = createSession(user.id);
    setSessionCookie(res, token);
    res.json({
      token,
      user: toPublicAuthUser(user),
    });
  });

  // First-run admin password claim OR env passcode verification
  router.post('/auth/admin-claim', authRateLimiter, (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6) {
      res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
      return;
    }

    const admin = db
      .prepare('SELECT id, name, email, phone, role, role_label, password_hash, bale_connected, avatar_url FROM users WHERE role = ? LIMIT 1')
      .get('admin') as AuthUserRow | undefined;

    if (!admin) {
      res.status(404).json({ error: 'حساب مدیر در سامانه یافت نشد.' });
      return;
    }

    const envCode = process.env.ADMIN_ACCESS_CODE?.trim();
    if (envCode) {
      if (!safeEqualStrings(password, envCode)) {
        res.status(401).json({ error: 'کد دسترسی مدیر نادرست است.' });
        return;
      }
    } else if (!admin.password_hash) {
      const hash = hashPassword(password);
      const result = db
        .prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash IS NULL')
        .run(hash, admin.id);
      if (result.changes === 0) {
        res.status(409).json({ error: 'رمز مدیر قبلاً تنظیم شده است. لطفاً وارد شوید.' });
        return;
      }
    } else {
      if (!verifyPassword(password, admin.password_hash)) {
        res.status(401).json({ error: 'رمز عبور مدیر نادرست است.' });
        return;
      }
    }

    const token = createSession(admin.id);
    setSessionCookie(res, token);
    res.json({
      token,
      user: toPublicAuthUser(admin),
    });
  });

  // Activate invited account using one-time invite code
  router.post('/auth/accept-invite', authRateLimiter, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const inviteCode = typeof req.body?.inviteCode === 'string' ? req.body.inviteCode.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const portal =
      req.body?.portal === 'customer' || req.body?.portal === 'admin'
        ? (req.body.portal as 'customer' | 'admin')
        : null;

    if (!email || !inviteCode || newPassword.length < 6) {
      res.status(400).json({ error: 'ایمیل، کد دعوت و رمز عبور حداقل ۶ کاراکتری الزامی است.' });
      return;
    }

    const user = db
      .prepare('SELECT id, name, email, phone, role, role_label, password_hash, invite_token_hash, bale_connected, avatar_url FROM users WHERE lower(email) = ?')
      .get(email) as (AuthUserRow & { invite_token_hash: string | null }) | undefined;

    if (!user || !user.invite_token_hash) {
      res.status(400).json({ error: 'کد دعوت معتبر یافت نشد.' });
      return;
    }

    if (!safeEqualStrings(hashInviteCode(inviteCode), user.invite_token_hash)) {
      res.status(401).json({ error: 'کد دعوت واردشده نادرست است.' });
      return;
    }

    if (portal === 'customer' && isStaffUser(user)) {
      res.status(403).json({
        error: 'این کد دعوت ویژه تیم مدیریت است. لطفاً از بخش ورود مدیریت حساب خود را فعال کنید.',
      });
      return;
    }

    if (portal === 'admin' && !isStaffUser(user)) {
      res.status(403).json({
        error: 'این کد دعوت ویژه مشتریان است. لطفاً از صفحه ورود مشتری اقدام کنید.',
      });
      return;
    }

    const passHash = hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ?, invite_token_hash = NULL WHERE id = ?').run(passHash, user.id);

    const token = createSession(user.id);
    setSessionCookie(res, token);
    res.json({
      token,
      user: toPublicAuthUser(user),
    });
  });

  // Customer Registration
  router.post('/auth/register', authRateLimiter, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || !email || password.length < 6) {
      res.status(400).json({ error: 'نام، ایمیل معتبر و رمز عبور حداقل ۶ کاراکتری الزامی است.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'این ایمیل قبلاً ثبت شده است.' });
      return;
    }

    const id = newId('usr');
    const hash = hashPassword(password);
    const today = getCurrentPersianDate();

    db.prepare(
      `INSERT INTO users (id, name, subtitle, email, phone, role, role_label, password_hash, invite_token_hash, bale_connected, orders_count, created_at)
       VALUES (?, ?, ?, ?, ?, 'customer', 'مشتری', ?, NULL, 1, 0, ?)`
    ).run(id, name, `${email} • ۰ سفارش`, email, phone, hash, today);

    const token = createSession(id);
    setSessionCookie(res, token);
    res.status(201).json({
      token,
      user: {
        id,
        name,
        email,
        phone,
        role: 'customer',
        roleLabel: 'مشتری',
        baleConnected: true,
      },
    });
  });

  // Forgot password request (persists to DB without leaking account existence)
  router.post('/auth/forgot-password', authRateLimiter, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'لطفاً یک ایمیل معتبر وارد کنید.' });
      return;
    }

    const today = getCurrentPersianDate();
    const resetId = newId('rst');
    db.prepare('INSERT INTO password_reset_requests (id, email, status, created_at) VALUES (?, ?, ?, ?)').run(
      resetId,
      email,
      'pending',
      today
    );

    const userExists = db.prepare('SELECT id, name FROM users WHERE lower(email) = ?').get(email) as
      | { id: string; name: string }
      | undefined;

    if (userExists) {
      const inviteCode = generateInviteCode();
      db.prepare('UPDATE users SET invite_token_hash = ? WHERE id = ?').run(
        hashInviteCode(inviteCode),
        userExists.id
      );
      db.prepare(
        `INSERT INTO tickets (id, user_email, subject, category, description, response, status, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, 'pending', ?)`
      ).run(
        newId('tkt'),
        email,
        'درخواست بازیابی رمز عبور',
        'امنیت و حساب کاربری',
        `درخواست بازیابی رمز عبور برای کاربر ${userExists.name} (${email}) ثبت شد.`,
        today
      );
    }

    res.json({
      ok: true,
      message: 'در صورت ثبت بودن این ایمیل در سامانه، درخواست بازیابی رمز ثبت و پیگیری خواهد شد.',
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const scoped = req.chassisOrder ?? null;
    if (scoped) {
      res.json({
        user: {
          ...toPublicAuthUser(req.authUser!),
          name: scoped.vehicleModel,
          email: '',
          phone: '',
          avatarUrl: undefined,
        },
        chassisScope: {
          orderId: scoped.id,
          chassisCode: scoped.chassisCode,
          vehicleModel: scoped.vehicleModel,
        },
      });
      return;
    }
    res.json({
      user: toPublicAuthUser(req.authUser!),
    });
  });

  router.post('/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' });
      return;
    }
    const hash = hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.authUser!.id);
    res.json({ ok: true });
  });

  router.post('/auth/logout', (req: AuthedRequest, res) => {
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookies = parseCookies(req.headers.cookie);
    const token = bearer || cookies[SESSION_COOKIE_NAME] || '';
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // ============================================================================
  // Customer & Shared Authenticated Endpoints
  // ============================================================================

  router.get('/orders', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const scope = req.chassisOrder ?? null;
    const allOrders = isStaffUser(u)
      ? listOrders()
      : scope
        ? listOrders(u.email).filter((o) => o.id === scope.id)
        : listOrders(u.email);
    const visible = scope ? allOrders.map(maskOrderIdentity) : allOrders;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const stageParam = typeof req.query.stage === 'string' ? req.query.stage : 'all';

    const filtered = visible.filter((o) => {
      if (stageParam !== 'all') {
        const st = Number(stageParam);
        if (!Number.isNaN(st) && o.currentStage !== st) return false;
      }
      if (search) {
        return (
          o.id.toLowerCase().includes(search) ||
          o.vin.toLowerCase().includes(search) ||
          o.vehicleModel.toLowerCase().includes(search) ||
          o.customerName.toLowerCase().includes(search)
        );
      }
      return true;
    });

    res.json({ orders: filtered });
  });

  router.get('/orders/lookup', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const scope = req.chassisOrder ?? null;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const base = isStaffUser(u)
      ? listOrders()
      : scope
        ? listOrders(u.email).filter((o) => o.id === scope.id)
        : listOrders(u.email);
    if (!q) {
      res.json({ order: base[0] ? (scope ? maskOrderIdentity(base[0]) : base[0]) : null });
      return;
    }
    const found = base.find(
      (o) =>
        o.id.toLowerCase() === q ||
        o.vin.toLowerCase() === q ||
        o.id.toLowerCase().includes(q) ||
        o.vin.toLowerCase().includes(q) ||
        o.vehicleModel.toLowerCase().includes(q)
    );
    if (!found) {
      res.status(404).json({ error: 'سفارشی با این کد یا شماره شاسی یافت نشد.' });
      return;
    }
    res.json({ order: scope ? maskOrderIdentity(found) : found });
  });

  router.get('/orders/:id', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const scope = req.chassisOrder ?? null;
    const order = getOrderById(String(req.params.id));
    if (!order) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }
    if (!isStaffUser(u) && scope && order.id !== scope.id) {
      res.status(403).json({ error: 'شما مجاز به مشاهده این سفارش نیستید.' });
      return;
    }
    if (!isStaffUser(u) && !scope && order.customerEmail.toLowerCase() !== u.email.toLowerCase()) {
      res.status(403).json({ error: 'شما مجاز به مشاهده این سفارش نیستید.' });
      return;
    }
    res.json({ order: scope ? maskOrderIdentity(order) : order });
  });

  // Real authenticated file download endpoint with ownership check & path confinement
  router.get('/orders/:id/documents/:docId/download', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const scope = req.chassisOrder ?? null;
    const orderId = String(req.params.id);
    const docId = String(req.params.docId);

    const order = getOrderById(orderId);
    if (!order) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }
    if (!isStaffUser(u) && scope && order.id !== scope.id) {
      res.status(403).json({ error: 'شما مجاز به دریافت مدارک این سفارش نیستید.' });
      return;
    }
    if (!isStaffUser(u) && !scope && order.customerEmail.toLowerCase() !== u.email.toLowerCase()) {
      res.status(403).json({ error: 'شما مجاز به دریافت مدارک این سفارش نیستید.' });
      return;
    }

    const docRow = db
      .prepare('SELECT id, title, type, uploaded_at, file_size, file_path, mime_type FROM order_documents WHERE id = ? AND order_id = ?')
      .get(docId, orderId) as
      | {
          id: string;
          title: string;
          type: string;
          uploaded_at: string;
          file_size: string;
          file_path: string | null;
          mime_type: string | null;
        }
      | undefined;

    if (!docRow) {
      res.status(404).json({ error: 'مدرک درخواستی یافت نشد.' });
      return;
    }

    if (docRow.file_path) {
      const safePath = resolveSafeUploadPath(docRow.file_path);
      if (safePath && fs.existsSync(safePath)) {
        const mime = docRow.mime_type || 'application/octet-stream';
        const ext = ALLOWED_DOC_MIMES.get(mime) ?? 'bin';
        const safeFilename = encodeURIComponent(`${order.id}-${docRow.title}.${ext}`);
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Disposition', `attachment; filename="document.${ext}"; filename*=UTF-8''${safeFilename}`);
        fs.createReadStream(safePath).pipe(res);
        return;
      }
    }

    // Fallback for initial seeded documents (server-generated official record text)
    const content = [
      'سامانه هوشمند رهگیری واردات خودرو',
      '====================================',
      `عنوان مدرک: ${docRow.title}`,
      `نوع فایل: ${docRow.type}`,
      `کد سفارش: ${order.id}`,
      scope ? `خریدار تأییدشده: ${scope.chassisCode} (۶ رقم شاسی)` : `نام مشتری: ${order.customerName}`,
      `خودرو: ${order.vehicleModel} (${order.vehicleColor})`,
      `شماره شاسی (VIN): ${order.vin}`,
      `کد ۶ رقمی شاسی: ${order.chassisCode ?? extractChassisCode(order.vin)}`,
      `شماره بارنامه: ${order.billOfLading}`,
      `کد رهگیری گمرکی: ${order.customsCode}`,
      `مرحله فعلی: ${toPersianDigits(order.currentStage)} از ۶ — ${STAGE_TITLES[order.currentStage]}`,
      `تاریخ بارگذاری: ${docRow.uploaded_at}`,
    ].join('\n');

    const safeTextFilename = encodeURIComponent(`${order.id}-${docRow.title}.txt`);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="document.txt"; filename*=UTF-8''${safeTextFilename}`);
    res.send('\uFEFF' + content);
  });

  router.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const scope = req.chassisOrder ?? null;
    const notifications = isStaffUser(u) ? listNotifications() : listNotifications(u.email);
    const visible = scope
      ? notifications.filter((n) => !n.orderId || n.orderId === scope.id)
      : notifications;
    res.json({ notifications: visible });
  });

  router.patch('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const notifId = String(req.params.id);
    if (isStaffUser(u)) {
      db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(notifId);
    } else {
      db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND (lower(user_email) = lower(?) OR user_email = ?)').run(
        notifId,
        u.email,
        'all'
      );
    }
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    if (isStaffUser(u)) {
      db.prepare('UPDATE notifications SET read = 1').run();
    } else {
      db.prepare('UPDATE notifications SET read = 1 WHERE lower(user_email) = lower(?) OR user_email = ?').run(
        u.email,
        'all'
      );
    }
    res.json({ ok: true });
  });

  router.get('/tickets', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const tickets = isStaffUser(u) ? listTickets() : listTickets(u.email);
    res.json({ tickets });
  });

  router.post('/tickets', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'عمومی';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (!subject || !description) {
      res.status(400).json({ error: 'موضوع و توضیحات تیکت الزامی است.' });
      return;
    }

    const id = newId('tkt');
    const createdAt = getCurrentPersianDate();
    db.prepare(
      `INSERT INTO tickets (id, user_email, subject, category, description, response, status, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, 'pending', ?)`
    ).run(id, u.email, subject, category, description, createdAt);

    res.status(201).json({
      ticket: {
        id,
        subject,
        category,
        description,
        status: 'pending',
        createdAt,
      },
    });
  });

  router.get('/profile/summary', requireAuth, (req: AuthedRequest, res) => {
    res.json({ baleConnected: Boolean(req.authUser!.bale_connected) });
  });

  router.patch('/profile/bale', requireAuth, (req: AuthedRequest, res) => {
    const u = req.authUser!;
    const next = u.bale_connected ? 0 : 1;
    db.prepare('UPDATE users SET bale_connected = ? WHERE id = ?').run(next, u.id);
    res.json({ baleConnected: Boolean(next) });
  });

  router.patch('/profile/avatar', requireAuth, (req: AuthedRequest, res) => {
    const avatarUrl = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : '';
    if (!isSafeImageRef(avatarUrl)) {
      res.status(400).json({ error: 'فرمت یا اندازه تصویر پروفایل معتبر نیست.' });
      return;
    }
    const nextValue = avatarUrl || null;
    db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(nextValue, req.authUser!.id);
    res.json({ avatarUrl: nextValue ?? undefined });
  });

  // ============================================================================
  // Live Online Automotive Catalog & VIN Decoder Proxy Endpoints
  // ============================================================================

  router.get('/vehicles/years', requireAuth, async (_req, res) => {
    try {
      const years = await fetchVehicleYears();
      res.json({ years });
    } catch {
      res.status(502).json({ error: 'خطا در دریافت لیست سال‌های ساخت از سرویس خودرو.' });
    }
  });

  router.get('/vehicles/makes', requireAuth, async (req, res) => {
    const year = typeof req.query.year === 'string' ? req.query.year.trim() : '';
    if (!isValidYear(year)) {
      res.status(400).json({ error: 'سال ساخت خودرو نامعتبر است.' });
      return;
    }
    try {
      const makes = await fetchVehicleMakes(year);
      res.json({ makes });
    } catch {
      res.status(502).json({ error: 'خطا در دریافت فهرست برندهای خودرو.' });
    }
  });

  router.get('/vehicles/models', requireAuth, async (req, res) => {
    const year = typeof req.query.year === 'string' ? req.query.year.trim() : '';
    const make = cleanCatalogParam(req.query.make);
    if (!isValidYear(year) || !make) {
      res.status(400).json({ error: 'سال ساخت و نام برند خودرو الزامی و معتبر است.' });
      return;
    }
    try {
      const models = await fetchVehicleModels(year, make);
      res.json({ models });
    } catch {
      res.status(502).json({ error: 'خطا در دریافت مدل‌های خودرو از سرویس آنلاین.' });
    }
  });

  router.get('/vehicles/trims', requireAuth, async (req, res) => {
    const year = typeof req.query.year === 'string' ? req.query.year.trim() : '';
    const make = cleanCatalogParam(req.query.make);
    const model = cleanCatalogParam(req.query.model);
    if (!isValidYear(year) || !make || !model) {
      res.status(400).json({ error: 'سال ساخت، برند و مدل خودرو برای دریافت تیپ‌ها الزامی است.' });
      return;
    }
    try {
      const trims = await fetchVehicleTrims(year, make, model);
      res.json({ trims });
    } catch {
      res.status(502).json({ error: 'خطا در دریافت تیپ‌ها و نسخه‌های پیشرانه.' });
    }
  });

  router.get('/vehicles/specs/:id', requireAuth, async (req, res) => {
    const id = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidVehicleId(id)) {
      res.status(400).json({ error: 'شناسه فنی خودرو نامعتبر است.' });
      return;
    }
    try {
      const specs = await fetchVehicleSpecsById(id);
      res.json({ specs });
    } catch {
      res.status(502).json({ error: 'خطا در دریافت مشخصات فنی کامل خودرو.' });
    }
  });

  router.get('/vehicles/decode-vin/:vin', requireAuth, async (req, res) => {
    const vin = cleanVinParam(req.params.vin);
    if (!vin) {
      res.status(400).json({ error: 'شماره شاسی (VIN) باید بین ۱۱ تا ۱۷ کاراکتر معتبر باشد.' });
      return;
    }
    try {
      const result = await decodeVinOnline(vin);
      res.json(result);
    } catch (err) {
      res.status(404).json({
        error:
          err instanceof Error
            ? err.message
            : 'امکان استعلام آنلاین این شماره شاسی (VIN) وجود ندارد.',
      });
    }
  });

  router.get('/vehicles/photos', requireAuth, async (req, res) => {
    const make = typeof req.query.make === 'string' ? req.query.make.trim() : undefined;
    const model = typeof req.query.model === 'string' ? req.query.model.trim() : undefined;
    const year = typeof req.query.year === 'string' ? req.query.year.trim() : undefined;
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;

    if (!query && !make) {
      res.status(400).json({ error: 'نام برند یا عبارت جستجوی خودرو الزامی است.' });
      return;
    }
    try {
      const photos = await fetchVehiclePhotos({ make, model, year, query });
      res.json({ photos });
    } catch {
      res.status(502).json({ error: 'خطا در دریافت تصاویر آنلاین خودرو.' });
    }
  });

  // ============================================================================
  // Admin Operations Endpoints (Granular RBAC Enforced)
  // ============================================================================

  router.get('/admin/dashboard', requireAuth, requireRoles(...STAFF_ROLES), (_req, res) => {
    res.json({
      orders: listOrders(),
      activities: listAuditActivities(),
      shipments: listShipments(),
      stats: getAdminStats(),
    });
  });

  router.get('/admin/stats', requireAuth, requireRoles(...STAFF_ROLES), (_req, res) => {
    res.json({ stats: getAdminStats() });
  });

  router.post('/admin/orders', requireAuth, requireRoles('admin', 'sales'), (req: AuthedRequest, res) => {
    const customerName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : '';
    const customerEmail = typeof req.body?.customerEmail === 'string' ? req.body.customerEmail.trim().toLowerCase() : '';
    const vehicleModelRaw = typeof req.body?.vehicleModel === 'string' ? req.body.vehicleModel.trim() : '';
    const vin = typeof req.body?.vin === 'string' ? req.body.vin.trim() : '';
    const invoiceAmount = typeof req.body?.invoiceAmount === 'string' ? req.body.invoiceAmount.trim() : '۳۲۰,۰۰۰ درهم';
    const orderCodeRaw = typeof req.body?.orderCode === 'string' ? req.body.orderCode.trim() : '';
    const requestedImage = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    const imageUrl =
      requestedImage && isSafeImageRef(requestedImage)
        ? requestedImage
        : SEED_IMAGE_PATHS.LAND_CRUISER;
    const sanitizedSpecs = sanitizeVehicleSpecs(req.body?.vehicleSpecs);
    const vehicleSpecsJson = sanitizedSpecs ? JSON.stringify(sanitizedSpecs) : null;

    if (!customerName || !customerEmail || !vehicleModelRaw || !vin) {
      res.status(400).json({ error: 'اطلاعات مشتری، مدل خودرو و شماره شاسی الزامی است.' });
      return;
    }

    const [modelPart, colorPart] = String(vehicleModelRaw).split('—').map((s: string) => s.trim());
    const vehicleModel = modelPart || vehicleModelRaw;
    const vehicleColor = colorPart?.replace('رنگ ', '') || 'سفید';
    const orderId = orderCodeRaw || `ORD-1403-${String(100 + listOrders().length).padStart(4, '0')}`;

    const existing = getOrderById(orderId);
    if (existing) {
      res.status(409).json({ error: 'کد سفارش تکراری است.' });
      return;
    }

    const today = getCurrentPersianDate();
    const nowTime = getCurrentPersianDateTime();
    const dayLabel = extractDayLabel(today);
    const customsCode = `1403-GM-${Math.floor(88500 + Math.random() * 900)}`;
    const billOfLading = `MSCU${Math.floor(1235000 + Math.random() * 9000)}`;
    const actorLabel = req.authUser?.role_label || 'کارشناس فروش تهران';

    withTransaction(() => {
      db.prepare(
        `INSERT INTO orders (id, vehicle_model, vehicle_color, vin, chassis_code, customer_name, customer_email, origin, destination, current_stage, customs_status, customs_code, bill_of_lading, invoice_amount, created_at, updated_at, day_of_azar, image_url, vehicle_specs_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'دبی', 'ثبت سفارش', 1, 'yellow', ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        orderId,
        vehicleModel,
        vehicleColor,
        vin,
        extractChassisCode(vin),
        customerName,
        customerEmail,
        customsCode,
        billOfLading,
        invoiceAmount,
        today,
        today,
        dayLabel,
        imageUrl,
        vehicleSpecsJson
      );

      db.prepare(
        `INSERT INTO stage_logs (order_id, stage, title, actor, date, note)
         VALUES (?, 1, '۱. ثبت و تأیید سفارش (مرحله جاری)', ?, ?, 'دعوت‌نامه ردیابی برای مشتری ارسال شد')`
      ).run(orderId, actorLabel, today);

      db.prepare(
        `INSERT INTO order_documents (id, order_id, title, type, uploaded_at, file_size, file_path, mime_type)
         VALUES (?, ?, 'پیش‌فاکتور رسمی ثبت سفارش', 'PDF', ?, '۹۵۰ کیلوبایت', NULL, 'application/pdf')`
      ).run(newId('doc'), orderId, today);

      db.prepare(
        `INSERT INTO order_payments (id, order_id, title, amount, date, status)
         VALUES (?, ?, 'مبلغ پیش‌فاکتور اولیه', ?, ?, 'pending')`
      ).run(newId('pay'), orderId, invoiceAmount, today);

      db.prepare(
        `INSERT INTO notifications (id, user_email, channel, title, message, order_id, timestamp, read)
         VALUES (?, ?, 'email', ?, ?, ?, ?, 0)`
      ).run(
        newId('notif'),
        customerEmail,
        `ثبت سفارش جدید ${orderId}`,
        `سفارش ${vehicleModel} با شماره شاسی ${vin} برای شما ثبت و دعوت‌نامه ارسال شد.`,
        orderId,
        nowTime
      );

      db.prepare(
        `INSERT INTO audit_activities (id, order_id, title, subtitle, date, tone)
         VALUES (?, ?, ?, ?, ?, 'primary')`
      ).run(newId('act'), orderId, `${orderId} — ثبت سفارش جدید`, `${vehicleModel} • ${customerName}`, today);

      syncUserOrderCount(customerEmail);
    });

    res.status(201).json({ order: getOrderById(orderId) });
  });

  router.patch('/admin/orders/:id', requireAuth, requireRoles('admin', 'sales'), (req, res) => {
    const orderId = String(req.params.id);
    const existing = getOrderById(orderId);
    if (!existing) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }

    const customerName = typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : existing.customerName;
    const customerEmail = typeof req.body?.customerEmail === 'string' ? req.body.customerEmail.trim().toLowerCase() : existing.customerEmail;
    const vehicleModelRaw = typeof req.body?.vehicleModel === 'string' ? req.body.vehicleModel.trim() : existing.vehicleModel;
    const vin = typeof req.body?.vin === 'string' ? req.body.vin.trim() : existing.vin;
    const invoiceAmount = typeof req.body?.invoiceAmount === 'string' ? req.body.invoiceAmount.trim() : existing.invoiceAmount;
    const requestedImage = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : undefined;
    const nextImageUrl =
      requestedImage !== undefined && isSafeImageRef(requestedImage)
        ? requestedImage || null
        : existing.imageUrl ?? null;
    const hasSpecsField = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'vehicleSpecs');
    const sanitizedSpecs = hasSpecsField ? sanitizeVehicleSpecs(req.body?.vehicleSpecs) : existing.vehicleSpecs ?? null;
    const vehicleSpecsJson = sanitizedSpecs ? JSON.stringify(sanitizedSpecs) : null;

    const [modelPart, colorPart] = String(vehicleModelRaw).split('—').map((s: string) => s.trim());
    const vehicleModel = modelPart || existing.vehicleModel;
    const vehicleColor = colorPart ? colorPart.replace('رنگ ', '') : existing.vehicleColor;
    const today = getCurrentPersianDate();

    withTransaction(() => {
      db.prepare(
        `UPDATE orders
         SET customer_name = ?, customer_email = ?, vehicle_model = ?, vehicle_color = ?, vin = ?, invoice_amount = ?, image_url = ?, vehicle_specs_json = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        customerName,
        customerEmail,
        vehicleModel,
        vehicleColor,
        vin,
        invoiceAmount,
        nextImageUrl,
        vehicleSpecsJson,
        today,
        orderId
      );

      syncUserOrderCount(existing.customerEmail);
      if (customerEmail !== existing.customerEmail) {
        syncUserOrderCount(customerEmail);
      }
    });

    res.json({ order: getOrderById(orderId) });
  });

  router.delete('/admin/orders/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const orderId = String(req.params.id);
    const existing = getOrderById(orderId);
    if (!existing) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }

    const today = getCurrentPersianDate();
    withTransaction(() => {
      // Remove any physical uploaded document files safely
      const docRows = db
        .prepare('SELECT file_path FROM order_documents WHERE order_id = ?')
        .all(orderId) as unknown as Array<{ file_path: string | null }>;
      for (const d of docRows) {
        if (d.file_path) {
          const safePath = resolveSafeUploadPath(d.file_path);
          if (safePath && fs.existsSync(safePath)) {
            fs.unlinkSync(safePath);
          }
        }
      }

      db.prepare('DELETE FROM shipments WHERE order_id = ?').run(orderId);
      db.prepare('DELETE FROM notifications WHERE order_id = ?').run(orderId);
      db.prepare('DELETE FROM order_documents WHERE order_id = ?').run(orderId);
      db.prepare('DELETE FROM order_payments WHERE order_id = ?').run(orderId);
      db.prepare('DELETE FROM stage_logs WHERE order_id = ?').run(orderId);
      db.prepare('DELETE FROM orders WHERE id = ?').run(orderId);
      db.prepare(
        `INSERT INTO audit_activities (id, order_id, title, subtitle, date, tone)
         VALUES (?, ?, ?, ?, ?, 'warning')`
      ).run(newId('act'), orderId, `${orderId} — حذف سفارش`, `${existing.vehicleModel} • توسط ${req.authUser?.name}`, today);
      syncUserOrderCount(existing.customerEmail);
    });

    res.json({ ok: true });
  });

  router.post('/admin/orders/:id/stage', requireAuth, requireRoles(...STAFF_ROLES), (req: AuthedRequest, res) => {
    const orderId = String(req.params.id);
    const existing = getOrderById(orderId);
    if (!existing) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }

    const newStage = Number(req.body?.stage);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

    if (!Number.isInteger(newStage) || newStage < 1 || newStage > 6) {
      res.status(400).json({ error: 'شماره مرحله باید بین ۱ تا ۶ باشد.' });
      return;
    }

    const actorRole = req.authUser!.role;
    if (actorRole === 'dubai_agent' && newStage > 3) {
      res.status(403).json({ error: 'نماینده دبی تنها مجاز به ثبت مراحل ۱ تا ۳ است.' });
      return;
    }
    if (actorRole === 'transport_operator' && newStage < 3) {
      res.status(403).json({ error: 'اپراتور حمل‌ونقل تنها مجاز به ثبت مراحل ۳ تا ۶ است.' });
      return;
    }

    const today = getCurrentPersianDate();
    const nowTime = getCurrentPersianDateTime();
    const stageName = STAGE_TITLES[newStage];
    const destLabel = STAGE_SHORT_LABELS[newStage];
    const nextCustoms: CustomsStatus = newStage >= 5 ? 'green' : existing.customsStatus;

    withTransaction(() => {
      db.prepare(
        `UPDATE orders SET current_stage = ?, destination = ?, updated_at = ?, customs_status = ? WHERE id = ?`
      ).run(newStage, destLabel, today, nextCustoms, orderId);

      db.prepare('DELETE FROM stage_logs WHERE order_id = ? AND stage >= ?').run(orderId, newStage);
      db.prepare(`UPDATE stage_logs SET title = REPLACE(title, ' (مرحله جاری)', '') WHERE order_id = ?`).run(orderId);
      db.prepare(
        `INSERT INTO stage_logs (order_id, stage, title, actor, date, note) VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        orderId,
        newStage,
        `${toPersianDigits(newStage)}. ${stageName}${newStage < 6 ? ' (مرحله جاری)' : ''}`,
        req.authUser?.role_label || 'ثبت توسط مدیر سامانه',
        today,
        note || null
      );

      const settings = getSettings();
      const notifMsg = settings.customsTemplate
        .replace('{order_code}', orderId)
        .replace('{stage_name}', stageName);

      db.prepare(
        `INSERT INTO notifications (id, user_email, channel, title, message, order_id, timestamp, read)
         VALUES (?, ?, 'bale', ?, ?, ?, ?, 0)`
      ).run(
        newId('notif'),
        existing.customerEmail,
        `تغییر وضعیت به ${stageName}`,
        note ? `${notifMsg} — ${note}` : notifMsg,
        orderId,
        nowTime
      );

      const tone = newStage === 6 ? 'success' : newStage === 4 ? 'warning' : 'primary';
      db.prepare(
        `INSERT INTO audit_activities (id, order_id, title, subtitle, date, tone)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        newId('act'),
        orderId,
        `${orderId} — ${stageName}`,
        `${existing.vehicleModel} • توسط ${req.authUser?.role_label}`,
        today,
        tone
      );
    });

    res.json({ order: getOrderById(orderId) });
  });

  router.post('/admin/orders/:id/revert-stage', requireAuth, requireRoles('admin'), (req, res) => {
    const orderId = String(req.params.id);
    const existing = getOrderById(orderId);
    if (!existing) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }
    if (existing.currentStage <= 1) {
      res.status(400).json({ error: 'سفارش در اولین مرحله است.' });
      return;
    }
    const prevStage = existing.currentStage - 1;
    const today = getCurrentPersianDate();
    const stageName = STAGE_TITLES[prevStage];
    const destLabel = STAGE_SHORT_LABELS[prevStage];

    withTransaction(() => {
      db.prepare(
        `UPDATE orders SET current_stage = ?, destination = ?, updated_at = ? WHERE id = ?`
      ).run(prevStage, destLabel, today, orderId);

      db.prepare('DELETE FROM stage_logs WHERE order_id = ? AND stage > ?').run(orderId, prevStage);
      db.prepare(
        `UPDATE stage_logs SET title = ?, note = 'بازگشت مرحله به دستور مدیر ارشد', date = ? WHERE order_id = ? AND stage = ?`
      ).run(`${toPersianDigits(prevStage)}. ${stageName} (مرحله جاری)`, today, orderId, prevStage);

      db.prepare(
        `INSERT INTO audit_activities (id, order_id, title, subtitle, date, tone)
         VALUES (?, ?, ?, ?, ?, 'warning')`
      ).run(newId('act'), orderId, `${orderId} — بازگشت به ${stageName}`, `${existing.vehicleModel} • دستور مدیر ارشد`, today);
    });

    res.json({ order: getOrderById(orderId) });
  });

  router.patch('/admin/orders/:id/customs', requireAuth, requireRoles('admin', 'sales', 'transport_operator'), (req, res) => {
    const orderId = String(req.params.id);
    const status = req.body?.customsStatus;
    if (status !== 'green' && status !== 'yellow' && status !== 'red') {
      res.status(400).json({ error: 'وضعیت گمرکی نامعتبر است.' });
      return;
    }
    const today = getCurrentPersianDate();
    const customsCode = typeof req.body?.customsCode === 'string' ? req.body.customsCode.trim() : null;
    if (customsCode) {
      db.prepare(`UPDATE orders SET customs_status = ?, customs_code = ?, updated_at = ? WHERE id = ?`).run(
        status,
        customsCode,
        today,
        orderId
      );
    } else {
      db.prepare(`UPDATE orders SET customs_status = ?, updated_at = ? WHERE id = ?`).run(
        status,
        today,
        orderId
      );
    }
    res.json({ order: getOrderById(orderId) });
  });

  // Upload real document binary (PDF/JPG/PNG base64) or metadata entry
  router.post('/admin/orders/:id/documents', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
    const orderId = String(req.params.id);
    const existing = getOrderById(orderId);
    if (!existing) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const requestedType = typeof req.body?.type === 'string' ? req.body.type.trim().toUpperCase() : 'PDF';
    const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64 : '';
    const mimeTypeRaw = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';

    if (!title) {
      res.status(400).json({ error: 'عنوان مدرک الزامی است.' });
      return;
    }

    const docId = newId('doc');
    const today = getCurrentPersianDate();
    let storedFileName: string | null = null;
    let storedMime = mimeTypeRaw || (requestedType === 'JPG' ? 'image/jpeg' : 'application/pdf');
    let computedFileSize = typeof req.body?.fileSize === 'string' ? req.body.fileSize.trim() : '۱.۲ مگابایت';
    let docTypeLabel = requestedType;

    if (fileBase64) {
      const ext = ALLOWED_DOC_MIMES.get(storedMime);
      if (!ext) {
        res.status(400).json({ error: 'فقط فایل‌های PDF، JPG و PNG مجاز هستند.' });
        return;
      }

      const rawBase64 = fileBase64.includes(',') ? fileBase64.split(',').pop() ?? '' : fileBase64;
      const buf = Buffer.from(rawBase64, 'base64');
      if (buf.length === 0 || buf.length > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'حجم فایل باید بین ۱ بایت تا ۵ مگابایت باشد.' });
        return;
      }

      const candidateName = `${docId}.${ext}`;
      const targetPath = resolveSafeUploadPath(candidateName);
      if (!targetPath) {
        res.status(400).json({ error: 'مسیر ذخیره فایل نامعتبر است.' });
        return;
      }
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(targetPath, buf);
      storedFileName = candidateName;
      computedFileSize = formatFileSizePersian(buf.length);
      docTypeLabel = ext.toUpperCase();
    }

    db.prepare(
      `INSERT INTO order_documents (id, order_id, title, type, uploaded_at, file_size, file_path, mime_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(docId, orderId, title, docTypeLabel, today, computedFileSize, storedFileName, storedMime);

    res.status(201).json({ order: getOrderById(orderId) });
  });

  router.delete('/admin/orders/:id/documents/:docId', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
    const orderId = String(req.params.id);
    const docId = String(req.params.docId);
    const row = db
      .prepare('SELECT file_path FROM order_documents WHERE id = ? AND order_id = ?')
      .get(docId, orderId) as { file_path: string | null } | undefined;

    if (!row) {
      res.status(404).json({ error: 'مدرک یافت نشد.' });
      return;
    }

    if (row.file_path) {
      const safePath = resolveSafeUploadPath(row.file_path);
      if (safePath && fs.existsSync(safePath)) {
        fs.unlinkSync(safePath);
      }
    }

    db.prepare('DELETE FROM order_documents WHERE id = ? AND order_id = ?').run(docId, orderId);
    res.json({ order: getOrderById(orderId) });
  });

  router.patch('/admin/orders/:id/payments/:paymentId', requireAuth, requireRoles('admin', 'sales'), (req, res) => {
    const orderId = String(req.params.id);
    const paymentId = String(req.params.paymentId);
    const payRow = db
      .prepare('SELECT status FROM order_payments WHERE id = ? AND order_id = ?')
      .get(paymentId, orderId) as { status: 'paid' | 'pending' } | undefined;
    if (!payRow) {
      res.status(404).json({ error: 'آیتم پرداخت یافت نشد.' });
      return;
    }
    const nextStatus = payRow.status === 'paid' ? 'pending' : 'paid';
    db.prepare('UPDATE order_payments SET status = ? WHERE id = ? AND order_id = ?').run(
      nextStatus,
      paymentId,
      orderId
    );
    res.json({ order: getOrderById(orderId) });
  });

  // Shipments
  router.get('/admin/shipments', requireAuth, requireRoles(...STAFF_ROLES), (_req, res) => {
    res.json({ shipments: listShipments() });
  });

  router.post(
    '/admin/shipments',
    requireAuth,
    requireRoles('admin', 'dubai_agent', 'transport_operator'),
    (req, res) => {
      const trackingCode = typeof req.body?.trackingCode === 'string' ? req.body.trackingCode.trim() : '';
      const type = req.body?.type === 'domestic' ? 'domestic' : 'sea';
      const route = typeof req.body?.route === 'string' ? req.body.route.trim() : '';
      const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
      const status =
        req.body?.status === 'in_transit' || req.body?.status === 'delivered'
          ? req.body.status
          : 'customs';

      if (!trackingCode || !orderId) {
        res.status(400).json({ error: 'شماره بارنامه و کد سفارش الزامی است.' });
        return;
      }

      if (!getOrderById(orderId)) {
        res.status(404).json({ error: 'سفارش متصل با این کد یافت نشد.' });
        return;
      }

      const id = newId('shp');
      const date = getCurrentPersianDate();
      db.prepare(
        `INSERT INTO shipments (id, tracking_code, type, route, order_id, status, date) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, trackingCode, type, route, orderId, status, date);

      res.status(201).json({
        shipment: { id, trackingCode, type, route, orderId, status, date },
      });
    }
  );

  router.patch(
    '/admin/shipments/:id/cycle',
    requireAuth,
    requireRoles('admin', 'dubai_agent', 'transport_operator'),
    (req, res) => {
      const id = String(req.params.id);
      const row = db.prepare('SELECT status FROM shipments WHERE id = ?').get(id) as
        | { status: 'customs' | 'in_transit' | 'delivered' }
        | undefined;
      if (!row) {
        res.status(404).json({ error: 'محموله یافت نشد.' });
        return;
      }
      const nextMap: Record<'customs' | 'in_transit' | 'delivered', 'customs' | 'in_transit' | 'delivered'> = {
        customs: 'in_transit',
        in_transit: 'delivered',
        delivered: 'customs',
      };
      const nextStatus = nextMap[row.status];
      db.prepare('UPDATE shipments SET status = ? WHERE id = ?').run(nextStatus, id);
      res.json({ status: nextStatus, shipments: listShipments() });
    }
  );

  router.delete(
    '/admin/shipments/:id',
    requireAuth,
    requireRoles('admin', 'transport_operator'),
    (req, res) => {
      const id = String(req.params.id);
      const result = db.prepare('DELETE FROM shipments WHERE id = ?').run(id);
      if (result.changes === 0) {
        res.status(404).json({ error: 'محموله یافت نشد.' });
        return;
      }
      res.json({ shipments: listShipments() });
    }
  );

  // Users (view allowed for admin & sales; mutate allowed for admin only)
  router.get('/admin/users', requireAuth, requireRoles('admin', 'sales'), (_req, res) => {
    res.json({ users: listUsersPublic() });
  });

  router.post('/admin/users', requireAuth, requireRoles('admin'), (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '۰۹۱۲۰۰۰۰۰۰۰';
    const role = typeof req.body?.role === 'string' ? (req.body.role as UserRole) : 'customer';
    const roleLabel =
      typeof req.body?.roleLabel === 'string' && req.body.roleLabel.trim()
        ? req.body.roleLabel.trim()
        : ROLE_LABELS[role] ?? 'مشتری';
    const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : `${email} • ${roleLabel}`;
    const initialPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedAvatar = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() : '';
    const avatarUrl = requestedAvatar && isSafeImageRef(requestedAvatar) ? requestedAvatar : null;

    if (!name || !email) {
      res.status(400).json({ error: 'نام و ایمیل کاربر الزامی است.' });
      return;
    }
    if (initialPassword && initialPassword.length < 6) {
      res.status(400).json({ error: 'رمز عبور اولیه در صورت ورود باید حداقل ۶ کاراکتر باشد.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'کاربری با این ایمیل از قبل وجود دارد.' });
      return;
    }

    const id = newId('usr');
    const today = getCurrentPersianDate();
    let inviteCode: string | null = null;
    let passwordHash: string | null = null;
    let inviteTokenHash: string | null = null;

    if (initialPassword) {
      passwordHash = hashPassword(initialPassword);
    } else {
      inviteCode = generateInviteCode();
      inviteTokenHash = hashInviteCode(inviteCode);
    }

    db.prepare(
      `INSERT INTO users (id, name, subtitle, email, phone, role, role_label, password_hash, invite_token_hash, bale_connected, orders_count, avatar_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
    ).run(id, name, subtitle, email, phone, role, roleLabel, passwordHash, inviteTokenHash, avatarUrl, today);

    res.status(201).json({ users: listUsersPublic(), inviteCode });
  });

  router.patch('/admin/users/:id/role', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    const role = req.body?.role as UserRole;
    const roleLabel =
      typeof req.body?.roleLabel === 'string' && req.body.roleLabel.trim()
        ? req.body.roleLabel.trim()
        : ROLE_LABELS[role];
    const allowed: UserRole[] = ['customer', 'admin', 'sales', 'dubai_agent', 'transport_operator'];
    if (!allowed.includes(role) || !roleLabel) {
      res.status(400).json({ error: 'نقش انتخاب‌شده معتبر نیست.' });
      return;
    }
    if (id === req.authUser?.id && role !== 'admin') {
      res.status(400).json({ error: 'امکان تنزل نقش حساب مدیر جاری وجود ندارد.' });
      return;
    }
    db.prepare('UPDATE users SET role = ?, role_label = ? WHERE id = ?').run(role, roleLabel, id);
    res.json({ users: listUsersPublic() });
  });

  router.delete('/admin/users/:id', requireAuth, requireRoles('admin'), (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    if (id === req.authUser?.id) {
      res.status(400).json({ error: 'امکان حذف حساب کاربری فعلی وجود ندارد.' });
      return;
    }
    const result = db.prepare('DELETE FROM users WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'کاربر یافت نشد.' });
      return;
    }
    res.json({ users: listUsersPublic() });
  });

  // Reports summary & Export (date range filtered, formula-safe CSV)
  router.get('/admin/reports', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
    const fromDate = typeof req.query.from === 'string' ? req.query.from.trim() : undefined;
    const toDate = typeof req.query.to === 'string' ? req.query.to.trim() : undefined;
    res.json({ report: getReportSummary(fromDate, toDate) });
  });

  router.get('/admin/reports/export', requireAuth, requireRoles(...STAFF_ROLES), (req, res) => {
    const fromDate = typeof req.query.from === 'string' ? req.query.from.trim() : undefined;
    const toDate = typeof req.query.to === 'string' ? req.query.to.trim() : undefined;
    const filteredOrders = filterOrdersByPersianDateRange(listOrders(), fromDate, toDate);
    const header = ['کد سفارش', 'مشتری', 'خودرو', 'شماره شاسی', 'مرحله فعلی', 'بارنامه', 'کد گمرکی', 'به‌روزرسانی'];
    const rows = filteredOrders.map((o) => [
      o.id,
      o.customerName,
      `${o.vehicleModel} (${o.vehicleColor})`,
      o.vin,
      STAGE_SHORT_LABELS[o.currentStage] ?? String(o.currentStage),
      o.billOfLading,
      o.customsCode,
      o.updatedAt,
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="vehicle-import-report.csv"');
    res.send(csv);
  });

  // Settings (read for staff, write for admin only)
  router.get('/admin/settings', requireAuth, requireRoles(...STAFF_ROLES), (_req, res) => {
    res.json({ settings: getSettings() });
  });

  router.put('/admin/settings', requireAuth, requireRoles('admin'), (req, res) => {
    const current = getSettings();
    const customsTemplate =
      typeof req.body?.customsTemplate === 'string' ? req.body.customsTemplate : current.customsTemplate;
    const baleTemplate =
      typeof req.body?.baleTemplate === 'string' ? req.body.baleTemplate : current.baleTemplate;
    const smsTemplate =
      typeof req.body?.smsTemplate === 'string' ? req.body.smsTemplate : current.smsTemplate;
    const eplAutoSync =
      typeof req.body?.eplAutoSync === 'boolean' ? (req.body.eplAutoSync ? 1 : 0) : current.eplAutoSync ? 1 : 0;

    db.prepare(
      `UPDATE settings SET customs_template = ?, bale_template = ?, sms_template = ?, epl_auto_sync = ? WHERE id = 1`
    ).run(customsTemplate, baleTemplate, smsTemplate, eplAutoSync);

    res.json({ settings: getSettings() });
  });

  // Support ticket reply
  router.post('/admin/tickets/:id/reply', requireAuth, requireRoles('admin', 'sales'), (req, res) => {
    const id = String(req.params.id);
    const responseText = typeof req.body?.response === 'string' ? req.body.response.trim() : '';
    if (!responseText) {
      res.status(400).json({ error: 'متن پاسخ کارشناس الزامی است.' });
      return;
    }
    db.prepare(`UPDATE tickets SET response = ?, status = 'answered' WHERE id = ?`).run(
      `پاسخ کارشناس: ${responseText}`,
      id
    );
    res.json({ tickets: listTickets() });
  });

  // Reset Demo Data (Admin Only)
  router.post('/admin/reset-demo', requireAuth, requireRoles('admin'), (_req, res) => {
    seedInitialData(true);
    res.json({
      orders: listOrders(),
      notifications: listNotifications(),
      tickets: listTickets(),
      shipments: listShipments(),
      users: listUsersPublic(),
      settings: getSettings(),
      activities: listAuditActivities(),
      stats: getAdminStats(),
    });
  });

  return router;
}
