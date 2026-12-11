import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  getCurrentPersianDate,
  normalizePersianDateForCompare,
  toPersianDigits,
} from '../src/shared/persian.ts';
import type {
  AdminDashboardStats,
  AppNotification,
  AuditActivity,
  OrderDocument,
  OrderPayment,
  ReportSummary,
  ShipmentItem,
  StageLog,
  SupportTicket,
  SystemSettings,
  SystemUser,
  VehicleOrder,
  VehicleTechnicalSpecs,
} from '../src/types.ts';

const DATA_DIR = path.resolve(process.env.DATA_DIR || process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.resolve(DATA_DIR, 'import_tracker.sqlite');
export const db = new DatabaseSync(DB_PATH);

export const SEED_IMAGE_PATHS = {
  HERO_CAR: '/src/assets/images/hero_car_top_1796631116197.jpg',
  LAND_CRUISER: '/src/assets/images/land_cruiser_studio_1796631116517.jpg',
  LEXUS_LX600: '/src/assets/images/lexus_lx600_studio_1796631118054.jpg',
  MERCEDES_GLE: '/src/assets/images/mercedes_gle_studio_1796637129555.jpg',
  PORSCHE_CAYENNE: '/src/assets/images/porsche_cayenne_studio_1796637130625.jpg',
  AVATAR_ALI: '/src/assets/images/avatar_ali_client_1796637130654.jpg',
  AVATAR_SARA: '/src/assets/images/avatar_sara_client_1796637131375.jpg',
  AVATAR_ADMIN: '/src/assets/images/avatar_admin_director_1796637131918.jpg',
  AVATAR_DUBAI: '/src/assets/images/avatar_dubai_agent_1796637131969.jpg',
};

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    email TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL,
    role_label TEXT NOT NULL,
    password_hash TEXT,
    invite_token_hash TEXT,
    bale_connected INTEGER NOT NULL DEFAULT 1,
    orders_count INTEGER NOT NULL DEFAULT 0,
    avatar_url TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scope_order_id TEXT,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    vehicle_model TEXT NOT NULL,
    vehicle_color TEXT NOT NULL,
    vin TEXT NOT NULL,
    chassis_code TEXT,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    origin TEXT NOT NULL,
    destination TEXT NOT NULL,
    current_stage INTEGER NOT NULL,
    customs_status TEXT NOT NULL,
    customs_code TEXT NOT NULL,
    bill_of_lading TEXT NOT NULL,
    invoice_amount TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    day_of_azar TEXT NOT NULL,
    image_url TEXT,
    vehicle_specs_json TEXT
  );

  CREATE TABLE IF NOT EXISTS stage_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    stage INTEGER NOT NULL,
    title TEXT NOT NULL,
    actor TEXT NOT NULL,
    date TEXT NOT NULL,
    note TEXT
  );

  CREATE TABLE IF NOT EXISTS order_documents (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    type TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    file_size TEXT NOT NULL,
    file_path TEXT,
    mime_type TEXT
  );

  CREATE TABLE IF NOT EXISTS order_payments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    amount TEXT NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shipments (
    id TEXT PRIMARY KEY,
    tracking_code TEXT NOT NULL,
    type TEXT NOT NULL,
    route TEXT NOT NULL,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    date TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    channel TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    order_id TEXT REFERENCES orders(id) ON DELETE CASCADE,
    timestamp TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    subject TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    response TEXT,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_reset_requests (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    customs_template TEXT NOT NULL,
    bale_template TEXT NOT NULL,
    sms_template TEXT NOT NULL,
    epl_auto_sync INTEGER NOT NULL DEFAULT 1,
    bale_bot_connected INTEGER NOT NULL DEFAULT 1,
    sms_count_sent INTEGER NOT NULL DEFAULT 1240
  );

  CREATE TABLE IF NOT EXISTS audit_activities (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    date TEXT NOT NULL,
    tone TEXT NOT NULL
  );
`);

function migrateSchemaColumns(): void {
  const userCols = db.prepare(`PRAGMA table_info(users)`).all() as unknown as { name: string }[];
  const userColNames = new Set(userCols.map((c) => c.name));
  if (!userColNames.has('invite_token_hash')) {
    db.exec(`ALTER TABLE users ADD COLUMN invite_token_hash TEXT;`);
  }
  if (!userColNames.has('bale_connected')) {
    db.exec(`ALTER TABLE users ADD COLUMN bale_connected INTEGER NOT NULL DEFAULT 1;`);
  }
  if (!userColNames.has('avatar_url')) {
    db.exec(`ALTER TABLE users ADD COLUMN avatar_url TEXT;`);
  }

  const docCols = db.prepare(`PRAGMA table_info(order_documents)`).all() as unknown as { name: string }[];
  const docColNames = new Set(docCols.map((c) => c.name));
  if (!docColNames.has('file_path')) {
    db.exec(`ALTER TABLE order_documents ADD COLUMN file_path TEXT;`);
  }
  if (!docColNames.has('mime_type')) {
    db.exec(`ALTER TABLE order_documents ADD COLUMN mime_type TEXT;`);
  }

  const orderCols = db.prepare(`PRAGMA table_info(orders)`).all() as unknown as { name: string }[];
  const orderColNames = new Set(orderCols.map((c) => c.name));
  if (!orderColNames.has('vehicle_specs_json')) {
    db.exec(`ALTER TABLE orders ADD COLUMN vehicle_specs_json TEXT;`);
  }
  if (!orderColNames.has('chassis_code')) {
    db.exec(`ALTER TABLE orders ADD COLUMN chassis_code TEXT;`);
  }

  const sessionCols = db.prepare(`PRAGMA table_info(sessions)`).all() as unknown as { name: string }[];
  const sessionColNames = new Set(sessionCols.map((c) => c.name));
  if (!sessionColNames.has('scope_order_id')) {
    db.exec(`ALTER TABLE sessions ADD COLUMN scope_order_id TEXT;`);
  }
}

/**
 * کد ۶ رقمی شاسی: شش رقمِ آخرِ توالی ارقام داخل شمارهٔ شاسی (VIN).
 * اگر خودرو کمتر از ۶ رقم در VIN داشته باشد، ۶ کاراکتر آخرِ الفبایی‌عددی ملاک است.
 */
export function extractChassisCode(vin: string): string {
  const digitsOnly = vin.replace(/\D+/g, '');
  if (digitsOnly.length >= 6) {
    return digitsOnly.slice(-6);
  }
  return vin
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(-6);
}

export function backfillChassisCodes(): void {
  const rows = db
    .prepare('SELECT id, vin FROM orders WHERE chassis_code IS NULL')
    .all() as unknown as Array<{ id: string; vin: string }>;
  const update = db.prepare('UPDATE orders SET chassis_code = ? WHERE id = ?');
  for (const row of rows) {
    update.run(extractChassisCode(row.vin), row.id);
  }
}

migrateSchemaColumns();

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error if already aborted
    }
    throw err;
  }
}

export function newId(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export function resolveSafeUploadPath(filePath: string): string | null {
  const resolved = path.resolve(UPLOADS_DIR, path.basename(filePath));
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function seedAdditionalShowcaseOrders(): void {
  const insertOrder = db.prepare(
    `INSERT OR IGNORE INTO orders (id, vehicle_model, vehicle_color, vin, customer_name, customer_email, origin, destination, current_stage, customs_status, customs_code, bill_of_lading, invoice_amount, created_at, updated_at, day_of_azar, image_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertLog = db.prepare(
    `INSERT INTO stage_logs (order_id, stage, title, actor, date, note) VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insertDoc = db.prepare(
    `INSERT OR IGNORE INTO order_documents (id, order_id, title, type, uploaded_at, file_size, file_path, mime_type) VALUES (?, ?, ?, ?, ?, ?, NULL, 'application/pdf')`
  );
  const insertPay = db.prepare(
    `INSERT OR IGNORE INTO order_payments (id, order_id, title, amount, date, status) VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insertShp = db.prepare(
    `INSERT OR IGNORE INTO shipments (id, tracking_code, type, route, order_id, status, date) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertNotif = db.prepare(
    `INSERT OR IGNORE INTO notifications (id, user_email, channel, title, message, order_id, timestamp, read) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertAct = db.prepare(
    `INSERT OR IGNORE INTO audit_activities (id, order_id, title, subtitle, date, tone) VALUES (?, ?, ?, ?, ?, ?)`
  );

  // Order 4 — Porsche Cayenne Turbo GT for سارا راد
  const ord4 = insertOrder.run(
    'ORD-1403-0045',
    'پورشه کاین توربو GT',
    'خاکستری گرافیتی',
    'WP1ZZZ9YZPDA41822',
    'سارا راد',
    'sara@example.com',
    'دبی',
    'حمل دریایی',
    3,
    'green',
    '1403-GM-89112',
    'MSCU1287410',
    '۵۸۰,۰۰۰ درهم',
    '۱۴۰۳/۰۸/۲۵',
    '۱۴۰۳/۰۹/۱۴',
    '14',
    SEED_IMAGE_PATHS.PORSCHE_CAYENNE
  );
  if (ord4.changes > 0) {
    insertLog.run('ORD-1403-0045', 1, '۱. ثبت و تأیید سفارش', 'مریم کاظمی — کارشناس فروش', '۱۴۰۳/۰۸/۲۵', null);
    insertLog.run('ORD-1403-0045', 2, '۲. خرید و ارسال از دبی', 'سهیل امینی — دفتر دبی', '۱۴۰۳/۰۹/۰۳', null);
    insertLog.run('ORD-1403-0045', 3, '۳. حمل بین‌المللی و رسیدن به بندر (مرحله جاری)', 'خط کشتیرانی جبل‌علی به بندرعباس', '۱۴۰۳/۰۹/۱۴', 'کانتینر اختصاصی در اسکله شهید رجایی پهلو گرفت');
    insertDoc.run('doc-7', 'ORD-1403-0045', 'پیش‌فاکتور رسمی پورشه کاین', 'PDF', '۱۴۰۳/۰۸/۲۵', '۱.۶ مگابایت');
    insertDoc.run('doc-8', 'ORD-1403-0045', 'بارنامه دریایی جبل‌علی', 'PDF', '۱۴۰۳/۰۹/۰۳', '۲.۱ مگابایت');
    insertPay.run('pay-7', 'ORD-1403-0045', 'پیش‌پرداخت خرید از دبی', '۳۵۰,۰۰۰ درهم', '۱۴۰۳/۰۸/۲۵', 'paid');
    insertPay.run('pay-8', 'ORD-1403-0045', 'تسویه حمل دریایی و بیمه', '۲۳۰,۰۰۰ درهم', '۱۴۰۳/۰۹/۰۳', 'paid');
    insertShp.run('shp-4', 'بارنامه MSCU1287410', 'sea', 'مبدأ: دبی (جبل‌علی) ← مقصد: بندر شهید رجایی', 'ORD-1403-0045', 'in_transit', '۱۴۰۳/۰۹/۱۴');
    insertNotif.run('notif-5', 'sara@example.com', 'bale', 'ورود پورشه کاین به اسکله بندرعباس', 'کانتینر سفارش ORD-1403-0045 در بندر شهید رجایی پهلو گرفت و آماده اظهار گمرکی است.', 'ORD-1403-0045', '۱۴۰۳/۰۹/۱۴ — ۱۱:۲۰', 0);
    insertAct.run('act-4', 'ORD-1403-0045', 'ORD-1403-0045 — حمل بین‌المللی', 'پورشه کاین توربو GT · سارا راد', '۱۴۰۳/۰۹/۱۴', 'primary');
  }

  // Order 5 — Range Rover Autobiography for امیرحسین کیانی
  const ord5 = insertOrder.run(
    'ORD-1403-0047',
    'رنج‌روور اتوبیوگرافی ۲۰۲۴',
    'مشکی متالیک',
    'SALGA2BE7RA782105',
    'امیرحسین کیانی',
    'amir@example.com',
    'دبی',
    'ارسال از دبی',
    2,
    'yellow',
    '1403-GM-89540',
    'MSCU1290044',
    '۶۴۰,۰۰۰ درهم',
    '۱۴۰۳/۰۹/۰۱',
    '۱۴۰۳/۰۹/۱۶',
    '16',
    SEED_IMAGE_PATHS.HERO_CAR
  );
  if (ord5.changes > 0) {
    insertLog.run('ORD-1403-0047', 1, '۱. ثبت و تأیید سفارش', 'مریم کاظمی — کارشناس فروش', '۱۴۰۳/۰۹/۰۱', null);
    insertLog.run('ORD-1403-0047', 2, '۲. خرید و ارسال از دبی (مرحله جاری)', 'سهیل امینی — دفتر دبی', '۱۴۰۳/۰۹/۱۶', 'بازرسی فنی کامل شد و خودرو آماده بارگیری روی کشتی است');
    insertDoc.run('doc-9', 'ORD-1403-0047', 'سند مالکیت و گواهی مبدأ دبی', 'PDF', '۱۴۰۳/۰۹/۱۰', '۱.۸ مگابایت');
    insertPay.run('pay-9', 'ORD-1403-0047', 'پرداخت مرحله اول قرارداد', '۴۰۰,۰۰۰ درهم', '۱۴۰۳/۰۹/۰۱', 'paid');
    insertPay.run('pay-10', 'ORD-1403-0047', 'باقی‌مانده خرید و کرایه حمل', '۲۴۰,۰۰۰ درهم', '۱۴۰۳/۰۹/۱۶', 'pending');
    insertShp.run('shp-5', 'بارنامه MSCU1290044', 'sea', 'مبدأ: دبی (جبل‌علی) ← مقصد: بندر شهید رجایی', 'ORD-1403-0047', 'customs', '۱۴۰۳/۰۹/۱۶');
    insertNotif.run('notif-6', 'amir@example.com', 'sms', 'تکمیل بازرسی فنی رنج‌روور در دبی', 'سفارش ORD-1403-0047 در دفتر دبی آماده ارسال دریایی شد.', 'ORD-1403-0047', '۱۴۰۳/۰۹/۱۶ — ۰۹:۱۰', 0);
    insertAct.run('act-5', 'ORD-1403-0047', 'ORD-1403-0047 — خرید از دبی', 'رنج‌روور اتوبیوگرافی ۲۰۲۴ · امیرحسین کیانی', '۱۴۰۳/۰۹/۱۶', 'warning');
  }

  syncUserOrderCount('ali@example.com');
  syncUserOrderCount('sara@example.com');
  syncUserOrderCount('amir@example.com');
}

export function seedInitialData(forceReset = false): void {
  withTransaction(() => {
    if (forceReset) {
      db.exec(`
        DELETE FROM stage_logs;
        DELETE FROM order_documents;
        DELETE FROM order_payments;
        DELETE FROM shipments;
        DELETE FROM notifications;
        DELETE FROM orders;
        DELETE FROM tickets;
        DELETE FROM password_reset_requests;
        DELETE FROM audit_activities;
        DELETE FROM settings;
      `);
    }

    const insertUser = db.prepare(
      `INSERT OR IGNORE INTO users (id, name, subtitle, email, phone, role, role_label, password_hash, invite_token_hash, bale_connected, orders_count, avatar_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`
    );

    const userCount = (db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number }).cnt;
    if (userCount === 0) {
      insertUser.run('usr-1', 'علی محمدی', 'ali@example.com • ۳ سفارش', 'ali@example.com', '۰۹۱۲۳۴۵۶۷۸۹', 'customer', 'مشتری', null, 1, 3, SEED_IMAGE_PATHS.AVATAR_ALI, '۱۴۰۳/۰۷/۲۰');
      insertUser.run('usr-6', 'سارا راد', 'sara@example.com • ۱ سفارش', 'sara@example.com', '۰۹۱۲۸۸۷۷۶۶۵', 'customer', 'مشتری', null, 1, 1, SEED_IMAGE_PATHS.AVATAR_SARA, '۱۴۰۳/۰۸/۰۵');
      insertUser.run('usr-7', 'امیرحسین کیانی', 'amir@example.com • ۱ سفارش', 'amir@example.com', '۰۹۳۵۴۴۱۳۳۲۲', 'customer', 'مشتری', null, 1, 1, SEED_IMAGE_PATHS.AVATAR_DUBAI, '۱۴۰۳/۰۸/۲۲');
      insertUser.run('usr-2', 'رضا تهرانی', 'مدیر ارشد — دسترسی کامل مدیریتی', 'admin@import.ir', '۰۹۱۲۰۰۰۰۱۰۱', 'admin', 'مدیر', null, 1, 0, SEED_IMAGE_PATHS.AVATAR_ADMIN, '۱۴۰۳/۰۷/۰۱');
      insertUser.run('usr-3', 'مریم کاظمی', 'ثبت سفارش و دعوت مشتری', 'sales@import.ir', '۰۹۱۲۰۰۰۰۱۰۲', 'sales', 'کارشناس فروش', null, 1, 0, SEED_IMAGE_PATHS.AVATAR_SARA, '۱۴۰۳/۰۷/۰۵');
      insertUser.run('usr-4', 'سهیل امینی', 'دبی — خرید و ارسال', 'dubai@import.ir', '+۹۷۱۵۰۱۲۳۴۵۶۷', 'dubai_agent', 'نماینده دبی', null, 1, 0, SEED_IMAGE_PATHS.AVATAR_DUBAI, '۱۴۰۳/۰۷/۰۵');
      insertUser.run('usr-5', 'فرهاد رضایی', 'بندرعباس / تهران', 'logistics@import.ir', '۰۹۱۲۰۰۰۰۱۰۵', 'transport_operator', 'اپراتور حمل', null, 1, 0, SEED_IMAGE_PATHS.AVATAR_ALI, '۱۴۰۳/۰۷/۰۵');
    }

    const orderCount = (db.prepare('SELECT COUNT(*) AS cnt FROM orders').get() as { cnt: number }).cnt;
    if (orderCount === 0) {
      const insertOrder = db.prepare(
        `INSERT INTO orders (id, vehicle_model, vehicle_color, vin, customer_name, customer_email, origin, destination, current_stage, customs_status, customs_code, bill_of_lading, invoice_amount, created_at, updated_at, day_of_azar, image_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insertLog = db.prepare(
        `INSERT INTO stage_logs (order_id, stage, title, actor, date, note) VALUES (?, ?, ?, ?, ?, ?)`
      );
      const insertDoc = db.prepare(
        `INSERT INTO order_documents (id, order_id, title, type, uploaded_at, file_size, file_path, mime_type) VALUES (?, ?, ?, ?, ?, ?, NULL, 'application/pdf')`
      );
      const insertPay = db.prepare(
        `INSERT INTO order_payments (id, order_id, title, amount, date, status) VALUES (?, ?, ?, ?, ?, ?)`
      );

      // Order 1
      insertOrder.run(
        'ORD-1403-0042',
        'تویوتا لندکروزر ۲۰۲۴',
        'سفید',
        'JTMHV05J123456789',
        'علی محمدی',
        'ali@example.com',
        'دبی',
        'ترخیص گمرکی',
        4,
        'yellow',
        '1403-GM-88421',
        'MSCU1234567',
        '۳۲۰,۰۰۰ درهم',
        '۱۴۰۳/۰۸/۲۰',
        '۱۴۰۳/۰۹/۱۵',
        '15',
        SEED_IMAGE_PATHS.LAND_CRUISER
      );
      insertLog.run('ORD-1403-0042', 1, '۱. ثبت و تأیید سفارش', 'مریم کاظمی — کارشناس فروش', '۱۴۰۳/۰۸/۲۰', null);
      insertLog.run('ORD-1403-0042', 2, '۲. خرید و ارسال از دبی', 'سهیل امینی — بندر جبل‌علی', '۱۴۰۳/۰۸/۲۸', null);
      insertLog.run('ORD-1403-0042', 3, '۳. حمل بین‌المللی و رسیدن به بندر', 'اسکله شهید رجایی بندرعباس', '۱۴۰۳/۰۹/۰۶', null);
      insertLog.run('ORD-1403-0042', 4, '۴. ترخیص گمرکی (مرحله جاری)', 'گمرک شهید رجایی', '۱۴۰۳/۰۹/۱۵', 'وضعیت گمرکی: زرد — در حال ارزیابی و صدور ترخیصیه');

      insertDoc.run('doc-1', 'ORD-1403-0042', 'پیش‌فاکتور رسمی خرید دبی', 'PDF', '۱۴۰۳/۰۸/۲۰', '۱.۲ مگابایت');
      insertDoc.run('doc-2', 'ORD-1403-0042', 'بارنامه بین‌المللی و گمرک', 'PDF', '۱۴۰۳/۰۹/۰۶', '۲.۴ مگابایت');
      insertDoc.run('doc-3', 'ORD-1403-0042', 'پروانه و اظهارنامه گمرکی EPL', 'PDF', '۱۴۰۳/۰۹/۱۵', '۸۹۰ کیلوبایت');

      insertPay.run('pay-1', 'ORD-1403-0042', 'پیش‌پرداخت خرید از دبی', '۲۰۰,۰۰۰ درهم', '۱۴۰۳/۰۸/۲۰', 'paid');
      insertPay.run('pay-2', 'ORD-1403-0042', 'تسویه حمل دریایی و بیمه', '۱۲۰,۰۰۰ درهم', '۱۴۰۳/۰۸/۲۸', 'paid');
      insertPay.run('pay-3', 'ORD-1403-0042', 'عوارض گمرکی و ترخیصیه', '۱,۴۵۰,۰۰۰,۰۰۰ تومان', '۱۴۰۳/۰۹/۱۵', 'pending');

      // Order 2
      insertOrder.run(
        'ORD-1403-0038',
        'لکسوس LX600',
        'مشکی',
        'JTJHY7AX8N4319820',
        'علی محمدی',
        'ali@example.com',
        'دبی',
        'تهران',
        5,
        'green',
        '1403-GM-87104',
        'IR-992014',
        '۴۱۰,۰۰۰ درهم',
        '۱۴۰۳/۰۸/۱۰',
        '۱۴۰۳/۰۹/۱۲',
        '12',
        SEED_IMAGE_PATHS.LEXUS_LX600
      );
      insertLog.run('ORD-1403-0038', 1, '۱. ثبت و تأیید سفارش', 'مریم کاظمی — کارشناس فروش', '۱۴۰۳/۰۸/۱۰', null);
      insertLog.run('ORD-1403-0038', 2, '۲. خرید و ارسال از دبی', 'سهیل امینی — بندر جبل‌علی', '۱۴۰۳/۰۸/۱۸', null);
      insertLog.run('ORD-1403-0038', 3, '۳. حمل بین‌المللی و رسیدن به بندر', 'اسکله شهید رجایی بندرعباس', '۱۴۰۳/۰۸/۲۷', null);
      insertLog.run('ORD-1403-0038', 4, '۴. ترخیص گمرکی', 'گمرک شهید رجایی — مسیر سبز', '۱۴۰۳/۰۹/۰۵', null);
      insertLog.run('ORD-1403-0038', 5, '۵. حمل داخلی (مرحله جاری)', 'فرهاد رضایی — کریر اختصاصی', '۱۴۰۳/۰۹/۱۲', 'خودرو از بندرعباس به سمت تهران بارگیری شد');

      insertDoc.run('doc-4', 'ORD-1403-0038', 'پیش‌فاکتور خرید لکسوس LX600', 'PDF', '۱۴۰۳/۰۸/۱۰', '۱.۴ مگابایت');
      insertDoc.run('doc-5', 'ORD-1403-0038', 'برگ سبز گمرکی و ترخیصیه', 'PDF', '۱۴۰۳/۰۹/۰۵', '۱.۹ مگابایت');

      insertPay.run('pay-4', 'ORD-1403-0038', 'تسویه کامل خودرو و حمل', '۴۱۰,۰۰۰ درهم', '۱۴۰۳/۰۸/۱۸', 'paid');
      insertPay.run('pay-5', 'ORD-1403-0038', 'ترخیص گمرکی و حمل داخلی', '۱,۸۲۰,۰۰۰,۰۰۰ تومان', '۱۴۰۳/۰۹/۰۵', 'paid');

      // Order 3 — Mercedes-Benz GLE 53 AMG
      insertOrder.run(
        'ORD-1403-0035',
        'بنز GLE 53 AMG',
        'نقره‌ای متالیک',
        'W1N1671491A812940',
        'علی محمدی',
        'ali@example.com',
        'دبی',
        'تحویل نهایی',
        6,
        'green',
        '1403-GM-85210',
        'IR-991840',
        '۳۶۵,۰۰۰ درهم',
        '۱۴۰۳/۰۷/۲۵',
        '۱۴۰۳/۰۹/۱۰',
        '10',
        SEED_IMAGE_PATHS.MERCEDES_GLE
      );
      insertLog.run('ORD-1403-0035', 1, '۱. ثبت و تأیید سفارش', 'مریم کاظمی — کارشناس فروش', '۱۴۰۳/۰۷/۲۵', null);
      insertLog.run('ORD-1403-0035', 2, '۲. خرید و ارسال از دبی', 'سهیل امینی — بندر جبل‌علی', '۱۴۰۳/۰۸/۰۲', null);
      insertLog.run('ORD-1403-0035', 3, '۳. حمل بین‌المللی و رسیدن به بندر', 'اسکله شهید رجایی بندرعباس', '۱۴۰۳/۰۸/۱۴', null);
      insertLog.run('ORD-1403-0035', 4, '۴. ترخیص گمرکی', 'گمرک شهید رجایی — مسیر سبز', '۱۴۰۳/۰۸/۲۶', null);
      insertLog.run('ORD-1403-0035', 5, '۵. حمل داخلی', 'فرهاد رضایی — اپراتور حمل', '۱۴۰۳/۰۹/۰۴', null);
      insertLog.run('ORD-1403-0035', 6, '۶. تحویل نهایی', 'تایید تحویل مشتری در تهران', '۱۴۰۳/۰۹/۱۰', 'خودرو و مدارک کامل تحویل داده شد');

      insertDoc.run('doc-6', 'ORD-1403-0035', 'پکیج کامل مدارک تحویل و سند', 'PDF', '۱۴۰۳/۰۹/۱۰', '۴.۱ مگابایت');
      insertPay.run('pay-6', 'ORD-1403-0035', 'تسویه کامل قرارداد و گمرک', '۳۶۵,۰۰۰ درهم', '۱۴۰۳/۰۹/۱۰', 'paid');
    }

    const shpCount = (db.prepare('SELECT COUNT(*) AS cnt FROM shipments').get() as { cnt: number }).cnt;
    if (shpCount === 0) {
      const insertShp = db.prepare(
        `INSERT INTO shipments (id, tracking_code, type, route, order_id, status, date) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      insertShp.run('shp-1', 'بارنامه MSCU1234567', 'sea', 'مبدأ: دبی (جبل‌علی) ← مقصد: بندر شهید رجایی', 'ORD-1403-0042', 'customs', '۱۴۰۳/۰۹/۰۶');
      insertShp.run('shp-2', 'حمل داخلی IR-992014', 'domestic', 'مبدأ: بندرعباس ← مقصد: تهران', 'ORD-1403-0038', 'in_transit', '۱۴۰۳/۰۹/۱۲');
      insertShp.run('shp-3', 'حمل داخلی IR-991840', 'domestic', 'مبدأ: بندرعباس ← مقصد: تهران', 'ORD-1403-0035', 'delivered', '۱۴۰۳/۰۹/۱۰');
    }

    const notifCount = (db.prepare('SELECT COUNT(*) AS cnt FROM notifications').get() as { cnt: number }).cnt;
    if (notifCount === 0) {
      const insertNotif = db.prepare(
        `INSERT INTO notifications (id, user_email, channel, title, message, order_id, timestamp, read) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insertNotif.run('notif-1', 'ali@example.com', 'sms', 'به‌روزرسانی ترخیص گمرکی', 'سفارش ORD-1403-0042 (تویوتا لندکروزر ۲۰۲۴) وارد مرحله ۴ ترخیص گمرکی شد. کد رهگیری: 1403-GM-88421', 'ORD-1403-0042', '۱۴۰۳/۰۹/۱۵ — ۱۰:۳۰', 0);
      insertNotif.run('notif-2', 'ali@example.com', 'bale', 'شروع حمل داخلی لکسوس LX600', 'خودروی شما با کد سفارش ORD-1403-0038 از بندرعباس به سمت تهران بارگیری شد.', 'ORD-1403-0038', '۱۴۰۳/۰۹/۱۲ — ۱۴:۱۵', 0);
      insertNotif.run('notif-3', 'ali@example.com', 'email', 'بارگذاری ترخیصیه بنز GLE 53 AMG', 'تحویل نهایی سفارش ORD-1403-0035 با موفقیت ثبت و مدارک در پرونده شما آرشیو شد.', 'ORD-1403-0035', '۱۴۰۳/۰۹/۱۰ — ۰۹:۰۰', 1);
      insertNotif.run('notif-4', 'ali@example.com', 'sms', 'ورود کشتی به اسکله شهید رجایی', 'محموله بارنامه MSCU1234567 مربوط به سفارش ORD-1403-0042 در بندرعباس تخلیه شد.', 'ORD-1403-0042', '۱۴۰۳/۰۹/۰۶ — ۱۶:۴۵', 1);
    }

    const tktCount = (db.prepare('SELECT COUNT(*) AS cnt FROM tickets').get() as { cnt: number }).cnt;
    if (tktCount === 0) {
      db.prepare(
        `INSERT INTO tickets (id, user_email, subject, category, description, response, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        'tkt-1',
        'ali@example.com',
        'استعلام کد گمرکی 1403-GM-88421',
        'امور گمرکی و ترخیص',
        'لطفاً آخرین وضعیت ارزیابی مسیر زرد در گمرک شهید رجایی را اعلام بفرمایید.',
        'پاسخ کارشناس: پرونده در نوبت ارزیابی گمرک شهید رجایی است و نتیجه تا فردا اعلام می‌شود.',
        'pending',
        '۱۴۰۳/۰۹/۱۴'
      );
    }

    const settingsCount = (db.prepare('SELECT COUNT(*) AS cnt FROM settings').get() as { cnt: number }).cnt;
    if (settingsCount === 0) {
      db.prepare(
        `INSERT INTO settings (id, customs_template, bale_template, sms_template, epl_auto_sync, bale_bot_connected, sms_count_sent) VALUES (1, ?, ?, ?, 1, 1, 1240)`
      ).run(
        'سفارش {order_code} وارد مرحله ترخیص گمرکی شد.',
        'مشتری گرامی، وضعیت سفارش {order_code} به «{stage_name}» تغییر یافت.',
        'رهگیری واردات خودرو: سفارش {order_code} در مرحله {stage_name} قرار گرفت.'
      );
    }

    const actCount = (db.prepare('SELECT COUNT(*) AS cnt FROM audit_activities').get() as { cnt: number }).cnt;
    if (actCount === 0) {
      const insertAct = db.prepare(
        `INSERT INTO audit_activities (id, order_id, title, subtitle, date, tone) VALUES (?, ?, ?, ?, ?, ?)`
      );
      insertAct.run('act-1', 'ORD-1403-0042', 'ORD-1403-0042 — ترخیص گمرکی', 'تویوتا لندکروزر ۲۰۲۴ • علی محمدی', '۱۴۰۳/۰۹/۱۵', 'warning');
      insertAct.run('act-2', 'ORD-1403-0038', 'ORD-1403-0038 — حمل داخلی', 'لکسوس LX600 • ثبت توسط فرهاد رضایی', '۱۴۰۳/۰۹/۱۲', 'primary');
      insertAct.run('act-3', 'ORD-1403-0035', 'ORD-1403-0035 — تحویل نهایی', 'بنز GLE 53 AMG • تایید تحویل مشتری', '۱۴۰۳/۰۹/۱۰', 'success');
    }

    // Upgrade existing SQLite databases smoothly once (user_version < 2) or on forceReset
    const currentVersion = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (forceReset || currentVersion < 2) {
      insertUser.run('usr-6', 'سارا راد', 'sara@example.com • ۱ سفارش', 'sara@example.com', '۰۹۱۲۸۸۷۷۶۶۵', 'customer', 'مشتری', null, 1, 1, SEED_IMAGE_PATHS.AVATAR_SARA, '۱۴۰۳/۰۸/۰۵');
      insertUser.run('usr-7', 'امیرحسین کیانی', 'amir@example.com • ۱ سفارش', 'amir@example.com', '۰۹۳۵۴۴۱۳۳۲۲', 'customer', 'مشتری', null, 1, 1, SEED_IMAGE_PATHS.AVATAR_DUBAI, '۱۴۰۳/۰۸/۲۲');

      // Backfill realistic names & avatars for existing seed users if still missing
      db.prepare('UPDATE users SET avatar_url = ? WHERE email = ? AND avatar_url IS NULL').run(SEED_IMAGE_PATHS.AVATAR_ALI, 'ali@example.com');
      db.prepare('UPDATE users SET avatar_url = ? WHERE email = ? AND avatar_url IS NULL').run(SEED_IMAGE_PATHS.AVATAR_ADMIN, 'admin@import.ir');
      db.prepare('UPDATE users SET avatar_url = ? WHERE email = ? AND avatar_url IS NULL').run(SEED_IMAGE_PATHS.AVATAR_SARA, 'sales@import.ir');
      db.prepare('UPDATE users SET avatar_url = ? WHERE email = ? AND avatar_url IS NULL').run(SEED_IMAGE_PATHS.AVATAR_DUBAI, 'dubai@import.ir');
      db.prepare('UPDATE users SET avatar_url = ? WHERE email = ? AND avatar_url IS NULL').run(SEED_IMAGE_PATHS.AVATAR_ALI, 'logistics@import.ir');

      db.prepare('UPDATE users SET name = ? WHERE email = ? AND name = ?').run('رضا تهرانی', 'admin@import.ir', 'مدیر ارشد سامانه');
      db.prepare('UPDATE users SET name = ? WHERE email = ? AND name = ?').run('مریم کاظمی', 'sales@import.ir', 'کارشناس فروش تهران');
      db.prepare('UPDATE users SET name = ? WHERE email = ? AND name = ?').run('سهیل امینی', 'dubai@import.ir', 'نماینده دفتر دبی');
      db.prepare('UPDATE users SET name = ? WHERE email = ? AND name = ?').run('فرهاد رضایی', 'logistics@import.ir', 'اپراتور حمل‌ونقل');

      // Ensure Mercedes GLE order gets its studio image
      db.prepare('UPDATE orders SET image_url = ?, vehicle_model = ? WHERE id = ? AND image_url IS NULL').run(
        SEED_IMAGE_PATHS.MERCEDES_GLE,
        'بنز GLE 53 AMG',
        'ORD-1403-0035'
      );

      seedAdditionalShowcaseOrders();

      if (currentVersion < 2) {
        db.exec('PRAGMA user_version = 2;');
      }
    }

    // Backfill showcase orders' technical specifications once if missing (user_version < 3)
    const afterV2 = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (forceReset || afterV2 < 3) {
      const seedSpecs: Record<string, VehicleTechnicalSpecs> = {
        'ORD-1403-0042': {
          source: 'fueleconomy',
          vehicleId: '47762',
          make: 'Toyota',
          model: 'Land Cruiser',
          year: '2024',
          trim: 'i-FORCE MAX Hybrid 4WD',
          bodyClass: 'Standard Sport Utility Vehicle 4WD',
          engine: '2.4L 4-Cyl Turbo Hybrid (SIDI & PFI)',
          cylinders: '4',
          displacementL: '2.4',
          horsepower: '326',
          transmission: 'Automatic (S8)',
          driveType: '4-Wheel Drive',
          fuelType: 'Premium Gasoline / Hybrid',
          cityMpg: '22',
          highwayMpg: '25',
          combinedMpg: '23',
          co2Gpm: '380',
          forcedInduction: 'Turbocharged',
          plantCountry: 'JAPAN',
        },
        'ORD-1403-0038': {
          source: 'fueleconomy',
          make: 'Lexus',
          model: 'LX 600',
          year: '2024',
          trim: 'VIP / Ultra Luxury AWD',
          bodyClass: 'Standard Sport Utility Vehicle 4WD',
          engine: '3.4L V6 Twin-Turbo DOHC',
          cylinders: '6',
          displacementL: '3.4',
          horsepower: '409',
          transmission: 'Automatic (S10)',
          driveType: '4-Wheel Drive',
          fuelType: 'Premium Gasoline',
          cityMpg: '17',
          highwayMpg: '22',
          combinedMpg: '19',
          co2Gpm: '468',
          forcedInduction: 'Twin-Turbocharged',
          plantCountry: 'JAPAN',
        },
        'ORD-1403-0035': {
          source: 'fueleconomy',
          make: 'Mercedes-Benz',
          model: 'AMG GLE 53 4MATIC+',
          year: '2024',
          trim: '4MATIC+ Coupe / SUV',
          bodyClass: 'Standard Sport Utility Vehicle 4WD',
          engine: '3.0L Inline-6 Turbo Mild-Hybrid',
          cylinders: '6',
          displacementL: '3.0',
          horsepower: '429',
          transmission: 'AMG SPEEDSHIFT TCT 9G',
          driveType: 'All-Wheel Drive',
          fuelType: 'Premium Gasoline / MHEV',
          cityMpg: '18',
          highwayMpg: '23',
          combinedMpg: '20',
          co2Gpm: '445',
          forcedInduction: 'Turbocharged',
          plantCountry: 'UNITED STATES (USA)',
        },
        'ORD-1403-0045': {
          source: 'fueleconomy',
          make: 'Porsche',
          model: 'Cayenne Turbo GT',
          year: '2024',
          trim: 'Turbo GT AWD',
          bodyClass: 'Standard Sport Utility Vehicle 4WD',
          engine: '4.0L V8 Twin-Turbo',
          cylinders: '8',
          displacementL: '4.0',
          horsepower: '650',
          transmission: '8-Speed Tiptronic S',
          driveType: 'All-Wheel Drive',
          fuelType: 'Premium Gasoline',
          cityMpg: '15',
          highwayMpg: '20',
          combinedMpg: '17',
          co2Gpm: '520',
          forcedInduction: 'Twin-Turbocharged',
          plantCountry: 'SLOVAKIA',
        },
        'ORD-1403-0047': {
          source: 'fueleconomy',
          make: 'Land Rover',
          model: 'Range Rover',
          year: '2024',
          trim: 'Autobiography LWB P530',
          bodyClass: 'Standard Sport Utility Vehicle 4WD',
          engine: '4.4L V8 Twin-Turbo MHEV',
          cylinders: '8',
          displacementL: '4.4',
          horsepower: '523',
          transmission: '8-Speed Automatic',
          driveType: '4-Wheel Drive',
          fuelType: 'Premium Gasoline / MHEV',
          cityMpg: '16',
          highwayMpg: '22',
          combinedMpg: '18',
          co2Gpm: '489',
          forcedInduction: 'Twin-Turbocharged',
          plantCountry: 'UNITED KINGDOM',
        },
      };
      const updateSpecsStmt = db.prepare(
        'UPDATE orders SET vehicle_specs_json = ? WHERE id = ? AND vehicle_specs_json IS NULL'
      );
      for (const [oid, specs] of Object.entries(seedSpecs)) {
        updateSpecsStmt.run(JSON.stringify(specs), oid);
      }
      if (afterV2 < 3) {
        db.exec('PRAGMA user_version = 3;');
      }
    }
  });
}

seedInitialData(false);
backfillChassisCodes();

interface OrderRow {
  id: string;
  vehicle_model: string;
  vehicle_color: string;
  vin: string;
  chassis_code: string | null;
  customer_name: string;
  customer_email: string;
  origin: string;
  destination: string;
  current_stage: number;
  customs_status: 'green' | 'yellow' | 'red';
  customs_code: string;
  bill_of_lading: string;
  invoice_amount: string;
  created_at: string;
  updated_at: string;
  day_of_azar: string;
  image_url: string | null;
  vehicle_specs_json: string | null;
}

function parseVehicleSpecs(raw: string | null): VehicleTechnicalSpecs | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return undefined;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.make !== 'string' || typeof obj.model !== 'string' || typeof obj.year !== 'string') {
      return undefined;
    }
    return parsed as VehicleTechnicalSpecs;
  } catch {
    return undefined;
  }
}

function hydrateOrder(row: OrderRow): VehicleOrder {
  const logs = db
    .prepare('SELECT stage, title, actor, date, note FROM stage_logs WHERE order_id = ? ORDER BY stage ASC')
    .all(row.id) as unknown as StageLog[];
  const docs = db
    .prepare(
      'SELECT id, title, type, uploaded_at AS uploadedAt, file_size AS fileSize, file_path AS filePath, mime_type AS mimeType FROM order_documents WHERE order_id = ?'
    )
    .all(row.id) as unknown as Array<OrderDocument & { filePath?: string | null }>;
  const pays = db
    .prepare('SELECT id, title, amount, date, status FROM order_payments WHERE order_id = ?')
    .all(row.id) as unknown as OrderPayment[];
  const customerRow = db
    .prepare('SELECT avatar_url FROM users WHERE lower(email) = lower(?) LIMIT 1')
    .get(row.customer_email) as { avatar_url: string | null } | undefined;

  return {
    id: row.id,
    vehicleModel: row.vehicle_model,
    vehicleColor: row.vehicle_color,
    vin: row.vin,
    chassisCode: row.chassis_code ?? extractChassisCode(row.vin),
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerAvatarUrl: customerRow?.avatar_url ?? undefined,
    origin: row.origin,
    destination: row.destination,
    currentStage: row.current_stage,
    customsStatus: row.customs_status,
    customsCode: row.customs_code,
    billOfLading: row.bill_of_lading,
    invoiceAmount: row.invoice_amount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    dayOfAzar: row.day_of_azar,
    imageUrl: row.image_url ?? undefined,
    vehicleSpecs: parseVehicleSpecs(row.vehicle_specs_json),
    stageLogs: logs.map((l) => ({
      stage: l.stage,
      title: l.title,
      actor: l.actor,
      date: l.date,
      note: l.note ?? undefined,
    })),
    documents: docs.map((d) => ({
      id: d.id,
      title: d.title,
      type: d.type,
      uploadedAt: d.uploadedAt,
      fileSize: d.fileSize,
      hasFile: Boolean(d.filePath),
      mimeType: d.mimeType ?? undefined,
    })),
    payments: pays,
  };
}

export function listOrders(filterEmail?: string): VehicleOrder[] {
  const rows = filterEmail
    ? (db.prepare('SELECT * FROM orders WHERE lower(customer_email) = lower(?) ORDER BY rowid DESC').all(filterEmail) as unknown as OrderRow[])
    : (db.prepare('SELECT * FROM orders ORDER BY rowid DESC').all() as unknown as OrderRow[]);
  return rows.map(hydrateOrder);
}

export function getOrderById(orderId: string): VehicleOrder | null {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as unknown as OrderRow | undefined;
  return row ? hydrateOrder(row) : null;
}

export function findOrderByChassisCode(code: string): VehicleOrder | null {
  const row = db
    .prepare('SELECT * FROM orders WHERE chassis_code = ? ORDER BY rowid DESC LIMIT 1')
    .get(code) as unknown as OrderRow | undefined;
  return row ? hydrateOrder(row) : null;
}

export function listNotifications(userEmail?: string): AppNotification[] {
  const rows = userEmail
    ? (db.prepare('SELECT id, channel, title, message, order_id AS orderId, timestamp, read FROM notifications WHERE lower(user_email) = lower(?) OR user_email = ? ORDER BY rowid DESC').all(userEmail, 'all') as unknown as Array<Omit<AppNotification, 'read'> & { read: number }>)
    : (db.prepare('SELECT id, channel, title, message, order_id AS orderId, timestamp, read FROM notifications ORDER BY rowid DESC').all() as unknown as Array<Omit<AppNotification, 'read'> & { read: number }>);
  return rows.map((r) => ({
    ...r,
    read: Boolean(r.read),
  }));
}

export function listTickets(userEmail?: string): SupportTicket[] {
  const rows = userEmail
    ? (db.prepare('SELECT id, subject, category, description, response, status, created_at AS createdAt FROM tickets WHERE lower(user_email) = lower(?) ORDER BY rowid DESC').all(userEmail) as unknown as SupportTicket[])
    : (db.prepare('SELECT id, subject, category, description, response, status, created_at AS createdAt FROM tickets ORDER BY rowid DESC').all() as unknown as SupportTicket[]);
  return rows;
}

export function listShipments(): ShipmentItem[] {
  return db
    .prepare('SELECT id, tracking_code AS trackingCode, type, route, order_id AS orderId, status, date FROM shipments ORDER BY rowid DESC')
    .all() as unknown as ShipmentItem[];
}

export function listDemoCustomerAccounts(): Array<{
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  ordersCount: number;
}> {
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.avatar_url AS avatarUrl, COUNT(o.id) AS ordersCount
       FROM users u
       LEFT JOIN orders o ON lower(o.customer_email) = lower(u.email)
       WHERE u.role = 'customer'
       GROUP BY u.id
       ORDER BY u.rowid ASC
       LIMIT 6`
    )
    .all() as unknown as Array<{
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    ordersCount: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    avatarUrl: r.avatarUrl ?? undefined,
    ordersCount: Number(r.ordersCount),
  }));
}

export function listUsersPublic(): SystemUser[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.subtitle, u.email, u.phone, u.role, u.role_label AS roleLabel,
              u.avatar_url AS avatarUrl,
              (u.password_hash IS NOT NULL) AS hasPassword,
              COUNT(o.id) AS ordersCount
       FROM users u
       LEFT JOIN orders o ON lower(o.customer_email) = lower(u.email)
       GROUP BY u.id
       ORDER BY u.rowid ASC`
    )
    .all() as unknown as Array<{
    id: string;
    name: string;
    subtitle: string;
    email: string;
    phone: string;
    role: SystemUser['role'];
    roleLabel: string;
    avatarUrl: string | null;
    hasPassword: number;
    ordersCount: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    subtitle: r.role === 'customer' ? `${r.email} • ${toPersianDigits(r.ordersCount)} سفارش` : r.subtitle,
    email: r.email,
    phone: r.phone,
    role: r.role,
    roleLabel: r.roleLabel,
    ordersCount: Number(r.ordersCount),
    hasPassword: Boolean(r.hasPassword),
    avatarUrl: r.avatarUrl ?? undefined,
  }));
}

export function syncUserOrderCount(email: string): void {
  const row = db
    .prepare('SELECT COUNT(*) AS cnt FROM orders WHERE lower(customer_email) = lower(?)')
    .get(email) as { cnt: number };
  db.prepare('UPDATE users SET orders_count = ? WHERE lower(email) = lower(?)').run(row.cnt, email);
}

export function getSettings(): SystemSettings {
  const row = db
    .prepare('SELECT customs_template, bale_template, sms_template, epl_auto_sync, bale_bot_connected, sms_count_sent FROM settings WHERE id = 1')
    .get() as unknown as {
    customs_template: string;
    bale_template: string;
    sms_template: string;
    epl_auto_sync: number;
    bale_bot_connected: number;
    sms_count_sent: number;
  };
  return {
    customsTemplate: row.customs_template,
    baleTemplate: row.bale_template,
    smsTemplate: row.sms_template,
    eplAutoSync: Boolean(row.epl_auto_sync),
    baleBotConnected: Boolean(row.bale_bot_connected),
    smsCountSent: row.sms_count_sent,
  };
}

export function listAuditActivities(): AuditActivity[] {
  return db
    .prepare('SELECT id, order_id AS orderId, title, subtitle, date, tone FROM audit_activities ORDER BY rowid DESC LIMIT 10')
    .all() as unknown as AuditActivity[];
}

export function getAdminStats(): AdminDashboardStats {
  const totalRow = db
    .prepare(
      `SELECT
         COUNT(*) AS totalOrders,
         SUM(CASE WHEN current_stage < 6 THEN 1 ELSE 0 END) AS activeOrders,
         SUM(CASE WHEN current_stage = 4 THEN 1 ELSE 0 END) AS customsPending,
         SUM(CASE WHEN customs_status = 'red' OR (current_stage = 4 AND customs_status = 'yellow') THEN 1 ELSE 0 END) AS delayedAlerts,
         SUM(CASE WHEN current_stage = 6 THEN 1 ELSE 0 END) AS deliveredOrders,
         SUM(CASE WHEN customs_status = 'green' THEN 1 ELSE 0 END) AS greenCount,
         SUM(CASE WHEN customs_status = 'yellow' THEN 1 ELSE 0 END) AS yellowCount,
         SUM(CASE WHEN customs_status = 'red' THEN 1 ELSE 0 END) AS redCount
       FROM orders`
    )
    .get() as Record<string, number | null>;

  const totalOrders = Number(totalRow.totalOrders ?? 0);
  const stageRows = db
    .prepare('SELECT current_stage AS stage, COUNT(*) AS cnt FROM orders GROUP BY current_stage')
    .all() as unknown as Array<{ stage: number; cnt: number }>;

  const stageCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  for (const r of stageRows) {
    if (r.stage >= 1 && r.stage <= 6) stageCounts[r.stage] = Number(r.cnt);
  }

  const green = Number(totalRow.greenCount ?? 0);
  const yellow = Number(totalRow.yellowCount ?? 0);
  const red = Number(totalRow.redCount ?? 0);
  const pct = (val: number) => (totalOrders > 0 ? Math.round((val / totalOrders) * 100) : 0);

  const shipRow = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'customs' THEN 1 ELSE 0 END) AS customs,
         SUM(CASE WHEN status = 'in_transit' THEN 1 ELSE 0 END) AS inTransit,
         SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered
       FROM shipments`
    )
    .get() as Record<string, number | null>;

  const userRow = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN role = 'customer' THEN 1 ELSE 0 END) AS customers,
         SUM(CASE WHEN role != 'customer' THEN 1 ELSE 0 END) AS staff
       FROM users`
    )
    .get() as Record<string, number | null>;

  const deliveredOrders = Number(totalRow.deliveredOrders ?? 0);
  const delayedAlerts = Number(totalRow.delayedAlerts ?? 0);
  const onTimeRatePct =
    totalOrders > 0 ? Math.max(0, Math.round(((totalOrders - red) / totalOrders) * 100)) : 100;

  return {
    totalOrders,
    activeOrders: Number(totalRow.activeOrders ?? 0),
    customsPending: Number(totalRow.customsPending ?? 0),
    delayedAlerts,
    deliveredOrders,
    stageCounts,
    customsCounts: {
      green,
      yellow,
      red,
      greenPct: pct(green),
      yellowPct: pct(yellow),
      redPct: pct(red),
    },
    shipmentCounts: {
      total: Number(shipRow.total ?? 0),
      customs: Number(shipRow.customs ?? 0),
      inTransit: Number(shipRow.inTransit ?? 0),
      delivered: Number(shipRow.delivered ?? 0),
    },
    userCounts: {
      total: Number(userRow.total ?? 0),
      customers: Number(userRow.customers ?? 0),
      staff: Number(userRow.staff ?? 0),
    },
    onTimeRatePct,
  };
}

export function filterOrdersByPersianDateRange(
  orders: VehicleOrder[],
  fromDate?: string,
  toDate?: string
): VehicleOrder[] {
  const fromNorm = fromDate ? normalizePersianDateForCompare(fromDate) : '';
  const toNorm = toDate ? normalizePersianDateForCompare(toDate) : '';
  return orders.filter((o) => {
    const orderDate = normalizePersianDateForCompare(o.createdAt);
    const updated = normalizePersianDateForCompare(o.updatedAt);
    const cmp = orderDate || updated;
    if (!cmp) return true;
    if (fromNorm && cmp < fromNorm) return false;
    if (toNorm && updated > toNorm) return false;
    return true;
  });
}

export function getReportSummary(fromDate?: string, toDate?: string): ReportSummary {
  const all = listOrders();
  const filtered = filterOrdersByPersianDateRange(all, fromDate, toDate);
  const total = filtered.length;
  const customsDelayCount = filtered.filter((o) => o.customsStatus !== 'green').length;
  const deliveredCount = filtered.filter((o) => o.currentStage === 6).length;
  const redCount = filtered.filter((o) => o.customsStatus === 'red').length;

  const reachedDubai = filtered.filter((o) => o.currentStage >= 2).length;
  const clearedCustoms = filtered.filter((o) => o.currentStage >= 5 || o.customsStatus === 'green').length;
  const domesticReached = filtered.filter((o) => o.currentStage >= 5).length;

  const pct = (val: number) => (total > 0 ? Math.round((val / total) * 100) : 0);

  return {
    fromDate: fromDate || '۱۴۰۳/۰۷/۰۱',
    toDate: toDate || getCurrentPersianDate(),
    totalOrders: total,
    customsDelayCount,
    deliveredCount,
    avgCustomsDays: total > 0 ? Math.max(4, 9 + customsDelayCount * 2) : 0,
    onTimeRatePct: total > 0 ? Math.max(0, Math.round(((total - redCount) / total) * 100)) : 100,
    dubaiStageCompletionPct: pct(reachedDubai),
    customsClearancePct: pct(clearedCustoms),
    domesticTransitPct: pct(domesticReached),
    filteredOrdersCount: total,
  };
}
