<div align="center">

<img src="src/assets/images/hero_car_top_1796631116197.jpg" alt="Car Import Tracker Banner" width="100%" style="max-height: 320px; object-fit: cover; border-radius: 12px;" />

# Smart Car Import Tracker | سامانه هوشمند رهگیری واردات خودرو

**Full-Stack Luxury Vehicle Import Operations, 6-Stage Customs Pipeline & Customer Tracking Platform**  
*Dubai (UAE) → Bandar Abbas / Tehran (Iran)*

[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.18-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)

[English Documentation](#-english-documentation) · [مستندات فارسی](#-مستندات-فارسی)

</div>

---

## 🌐 English Documentation

### Overview

**Smart Car Import Tracker** is an end-to-end, full-stack web application designed for luxury automotive importers operating between **Dubai (UAE)** and **Iran**. It unifies a **Customer Tracking Portal** with a **Role-Based Operations & Admin Console**, backed by a real Express REST API and an embedded **SQLite (`node:sqlite`)** database.

Designed natively in **Persian (`dir="rtl"`)** with the **Vazirmatn** typeface, adaptive **Dark & Light themes**, and responsive layouts from mobile bottom-navigation drawers up to wide desktop operational tables.

---

### ✨ Key Features

#### 1. Customer Tracking Portal
- **Executive Dashboard:** Personalized greeting with user portrait avatar, quick VIN / Order Code lookup, live fleet KPI summary, and high-res luxury vehicle cards.
- **6-Stage Vertical Timeline:** Real-time visibility across procurement, sea freight, customs clearance, domestic carrier transport, and final handover.
- **Document & Payment Vault:** Inspect and download Proforma Invoices, International Bills of Lading, Customs Clearance Certificates (PDF/JPG/PNG), and installment settlement statuses.
- **Notifications & Support Desk:** Read/mark-all-read event alerts (SMS & Bale Bot channels) and create customer support tickets with staff replies.
- **Profile & Quick Persona Switching:** Change profile portrait avatars, toggle Bale Bot notification preferences, change password, or switch test customer personas in one click.

#### 2. Admin & Operations Console (RBAC)
- **Operational Analytics Dashboard:** Active orders, customs backlog, delayed alerts, on-time delivery rate, stage distribution funnel, and customs channel breakdown (Green / Yellow / Red).
- **Order Lifecycle Management:**
  - 3-step Order Creation & Edit Wizard with live draft card preview and luxury vehicle image selector.
  - Stage progression with actor audit logs, custom notes, automatic customer notifications, and super-admin stage rollback.
  - Binary document upload (up to `5 MB` PDF/JPG/PNG stored safely on disk) and payment installment status toggling.
- **Shipments & Logistics Tracker:** Manage maritime (`MSCU...`) and domestic carrier dispatches with status cycling (`Customs` → `In Transit` → `Delivered`).
- **Reports & CSV Export:** Filterable performance reports by Persian date range with UTF-8 BOM CSV export.
- **User & Access Management:** Create staff or customer accounts, issue one-time activation invite codes, assign roles, and configure notification templates & EPL/Bale sync settings.

#### 3. Security & Engineering Architecture
- **Password Security:** `scrypt` salted password hashing with constant-time comparisons (`timingSafeEqual`).
- **Session & CSRF Protection:** Server-persisted 7-day sessions via both `HttpOnly; Secure; SameSite=None; Partitioned` cookies and Bearer tokens, plus origin checks on cookie-mutating requests and auth rate limiting.
- **Path-Traversal Safe Storage:** Uploaded documents live in `data/uploads/` with canonical path validation.
- **Strict Role Enforcement:** Demo login is strictly locked to `role = 'customer'`; privileged endpoints verify server-side role permissions on every request.

---

### 🛣️ 6-Stage Import Pipeline & Customs Channels

| Stage | Persian Title | Owner / Role | Description |
| :---: | :--- | :--- | :--- |
| **1** | ثبت و تأیید سفارش | `sales` / `admin` | Order registration, proforma invoice & customer onboarding |
| **2** | خرید و ارسال از دبی | `dubai_agent` | Vehicle inspection, UAE export docs & Jebel Ali dispatch |
| **3** | حمل بین‌المللی و رسیدن به بندر | `dubai_agent` / `transport_operator` | Maritime container shipping to Shahid Rajaee Port |
| **4** | ترخیص گمرکی | `transport_operator` / `sales` / `admin` | Customs evaluation (**Green**, **Yellow**, or **Red** pathway) |
| **5** | حمل داخلی به مقصد نهایی | `transport_operator` | Domestic insured car-carrier transport to Tehran / destination |
| **6** | تحویل نهایی به مشتری | `transport_operator` / `admin` | Final handover & completion certificate |

---

### 🔐 Role-Based Access Control (RBAC)

| Role Key | Label | Capabilities |
| :--- | :--- | :--- |
| `admin` | مدیر ارشد | Full access: create/edit/delete orders, revert stages, manage users/roles, settings, reset demo data |
| `sales` | کارشناس فروش | Create/edit orders, manage customs status & payments, view users, reply to support tickets |
| `dubai_agent` | نماینده دبی | Update order stages **1 → 3**, upload documents, manage shipments |
| `transport_operator` | اپراتور حمل | Update order stages **3 → 6**, update customs status, upload documents, manage shipments |
| `customer` | مشتری | View owned orders, download documents, view notifications, manage own profile & support tickets |

---

### 🧱 Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Material Symbols Outlined, Vazirmatn Font |
| **Backend** | Node.js (`>=22.18`), Express 4, Native TypeScript execution (`tsx` in dev, `node` type-stripping in prod) |
| **Database** | Embedded SQLite via Node built-in `node:sqlite` (`WAL` mode + foreign keys + automated schema migrations) |
| **Security** | `node:crypto` (`scrypt`, `randomBytes`, `timingSafeEqual`), sliding-window rate limiter, MIME/extension upload checks |

---

### 📁 Project Structure

```text
├── server.ts                  # Express entrypoint (Vite middleware in dev, dist static in prod)
├── server/
│   ├── db.ts                  # SQLite schema, migrations (user_version), rich seed data & queries
│   ├── routes.ts              # REST API routes, RBAC guards, file uploads & CSV export
│   └── security.ts            # scrypt hashing, invite tokens, cookies, CSRF & rate limiter
├── src/
│   ├── api/client.ts          # Typed fetch wrapper & authenticated binary blob downloader
│   ├── assets/images/         # Studio luxury vehicle photos & realistic user avatars
│   ├── components/            # Sidebar, Drawer, BottomNav, Modal, UserAvatar, SafeImage, Skeletons
│   ├── constants/assets.ts    # Centralized image & preset registries
│   ├── context/               # NavigationContext, AuthContext, WorkspaceContext, AppContext
│   ├── screens/               # 16 responsive Customer & Admin screens
│   ├── shared/persian.ts      # Shared Persian numerals, Jalali date utilities & domain labels
│   └── types.ts               # Shared TypeScript interfaces across client & server
├── .env.example               # Environment configuration template
├── vite.config.ts             # Vite build config & static asset preservation plugin
└── package.json               # Scripts & dependencies
```

---

### 🔌 REST API Reference

<details>
<summary><strong>Click to expand API endpoints</strong></summary>

#### Health & Authentication
- `GET /api/health` — Database health & order count
- `GET /api/auth/status` — Check if admin password has been claimed (`adminClaimed`, `hasEnvAdminCode`)
- `GET /api/auth/demo-accounts` — List available non-secret test customer profiles
- `POST /api/auth/demo-customer` — Instant sign-in for customer demo accounts (`role = 'customer'` only)
- `POST /api/auth/login` — Email & password authentication
- `POST /api/auth/admin-claim` — First-run admin password setup or passcode login
- `POST /api/auth/register` — Self-service customer registration
- `POST /api/auth/accept-invite` — Activate invited account with one-time invite code
- `POST /api/auth/forgot-password` — Request password reset notification
- `GET /api/auth/me` · `POST /api/auth/change-password` · `POST /api/auth/logout`

#### Customer Endpoints (Authenticated)
- `GET /api/orders` · `GET /api/orders/lookup?q=` · `GET /api/orders/:id`
- `GET /api/orders/:id/documents/:docId/download`
- `GET /api/notifications` · `PATCH /api/notifications/:id/read` · `POST /api/notifications/read-all`
- `GET /api/tickets` · `POST /api/tickets`
- `GET /api/profile/summary` · `PATCH /api/profile/bale` · `PATCH /api/profile/avatar`

#### Admin & Operations Endpoints (RBAC Protected)
- `GET /api/admin/dashboard` · `GET /api/admin/stats`
- `POST /api/admin/orders` · `PATCH /api/admin/orders/:id` · `DELETE /api/admin/orders/:id`
- `POST /api/admin/orders/:id/stage` · `POST /api/admin/orders/:id/revert-stage`
- `PATCH /api/admin/orders/:id/customs`
- `POST /api/admin/orders/:id/documents` · `DELETE /api/admin/orders/:id/documents/:docId`
- `PATCH /api/admin/orders/:id/payments/:paymentId`
- `GET|POST|PATCH|DELETE /api/admin/shipments`
- `GET|POST|PATCH|DELETE /api/admin/users`
- `GET /api/admin/reports` · `GET /api/admin/reports/export`
- `GET|PUT /api/admin/settings`
- `POST /api/admin/tickets/:id/reply` · `POST /api/admin/reset-demo`

</details>

---

### 🚀 Getting Started

#### Prerequisites
- **Node.js `>= 22.18.0`** (required for built-in `node:sqlite` and native `.ts` execution in production)
- **npm `>= 10`**

#### Installation & Development

```bash
# 1. Clone the repository
git clone https://github.com/Mhabib70/transport-app.git
cd transport-app

# 2. Install dependencies
npm install

# 3. Configure environment variables (optional)
cp .env.example .env

# 4. Start full-stack development server (port 3000)
npm run dev
```

#### Production Build & Start

```bash
# Build React frontend + copy static assets into dist/
npm run build

# Run Express production server
NODE_ENV=production npm start
```

#### Type Checking

```bash
npm run lint
```

#### Environment Variables (`.env`)

| Variable | Required | Description |
| :--- | :---: | :--- |
| `PORT` | No | Server HTTP port (defaults to `3000`) |
| `ADMIN_ACCESS_CODE` | No | Optional static server-side passcode for staff/admin login. Leave empty to set the admin password via the first-run UI modal. |
| `APP_URL` | No | Public deployment URL if hosted behind a reverse proxy |
| `GEMINI_API_KEY` | No | Reserved for optional future AI integrations |

---

### 🧪 Showcase Test Accounts

The SQLite database auto-seeds realistic test personas and **5 luxury SUV orders** (Toyota Land Cruiser 2024, Lexus LX600, Mercedes-Benz GLE 53 AMG, Porsche Cayenne Turbo GT, Range Rover Autobiography 2024):

- **Quick Customer Testing (1-click sign-in on Login / Profile screens):**
  - `ali@example.com` — علی محمدی (3 active/completed orders)
  - `sara@example.com` — سارا راد (Porsche Cayenne Turbo GT)
  - `amir@example.com` — امیرحسین کیانی (Range Rover Autobiography)
- **Admin First-Run Setup:**
  - Click **«ورود به پنل مدیریت»** on the Login page or Header to set your own custom password (`>= 6` characters) for `admin@import.ir` on first launch.

---

<div dir="rtl">

## 🇮🇷 مستندات فارسی

### معرفی سامانه

**سامانه هوشمند رهگیری واردات خودرو** یک پلتفرم جامع و تمام‌عیار (Full-Stack) برای مدیریت و رهگیری لحظه‌ای واردات خودروهای لوکس از مبدأ **دبی (امارات متحده عربی)** به **ایران (بندرعباس و تهران)** است. این سامانه دو بخش یکپارچه **پورتال مشتریان** و **پنل عملیات و مدیریت (مبتنی بر نقش)** را با بک‌اند Express و پایگاه‌داده پایدار **SQLite (`node:sqlite`)** در اختیار می‌گذارد.

طراحی رابط کاربری به‌صورت بومی راست‌به‌چپ (`RTL`) با فونت **وزیرمتن (Vazirmatn)**، پشتیبانی کامل از **حالت شب و روز (Dark / Light Mode)** و چیدمان کاملاً واکنش‌گرا برای موبایل و دسکتاپ پیاده‌سازی شده است.

---

### ✨ امکانات و قابلیت‌های کلیدی

#### ۱. پورتال مشتریان
- **داشبورد هوشمند مشتری:** نمایش تصویر پروفایل واقعی، جستجوی سریع با کد سفارش یا شماره شاسی (`VIN`)، خلاصه وضعیت ناوگان و کارت‌های تصویری خودروهای لوکس.
- **خط زمانی ۶ مرحله‌ای زنده:** مشاهده وضعیت دقیق هر پرونده از ثبت سفارش تا خرید در دبی، حمل دریایی، مسیر گمرکی، حمل داخلی و تحویل نهایی.
- **مرکز مدارک و مالی:** مشاهده و دانلود فایل مدارک (پیش‌فاکتور، بارنامه بین‌المللی، ترخیصیه گمرکی با فرمت PDF/JPG/PNG) و پیگیری اقساط پرداختی.
- **اعلان‌ها و پشتیبانی:** دریافت هشدارهای پیامکی و ربات بله، مدیریت اعلان‌های خوانده‌شده و ثبت تیکت پشتیبانی همراه با پاسخ کارشناسان.
- **پروفایل و تعویض سریع کاربر تست:** تغییر تصویر پروفایل، تنظیمات ربات بله، تغییر رمز عبور و جابه‌جایی تک‌کلیکی بین مشتریان آزمایشی برای تست راحت‌تر.

#### ۲. پنل مدیریت و عملیات (RBAC)
- **داشبورد مدیریتی:** پایش شاخص‌های کلیدی (کل سفارش‌ها، پرونده‌های در جریان، مسیرهای گمرکی سبز/زرد/قرمز، نرخ تحویل به‌موقع و آخرین فعالیت‌ها).
- **مدیریت کامل سفارش‌ها:**
  - ویزارد ۳ مرحله‌ای ثبت و ویرایش سفارش همراه با پیش‌نمایش زنده پرونده و انتخابگر تصویر خودروی لوکس.
  - ارتقای مرحله سفارش همراه با ثبت یادداشت، ثبت تاریخچه عامل و ارسال اعلان خودکار به مشتری (و قابلیت بازگشت مرحله ویژه مدیر ارشد).
  - آپلود واقعی فایل مدارک (تا سقف ۵ مگابایت) و تغییر وضعیت تسویه پرداخت‌ها.
- **مدیریت محموله‌ها، گزارش‌ها و کاربران:** ردیابی بارنامه‌های دریایی و داخلی، گزارش‌گیری در بازه تاریخی شمسی با خروجی اکسل/CSV، مدیریت کاربران و صدور کد دعوت یک‌بارمصرف، و تنظیمات الگوهای پیامک و بله.

---

### 🔐 سطوح دسترسی کاربران (RBAC)

| نقش | عنوان فارسی | دسترسی‌ها |
| :--- | :--- | :--- |
| `admin` | مدیر ارشد | دسترسی کامل به همه بخش‌ها، حذف سفارش، بازگشت مرحله، مدیریت کاربران/نقش‌ها، تنظیمات و بازنشانی داده‌های نمونه |
| `sales` | کارشناس فروش | ثبت و ویرایش سفارش، تنظیم مسیر گمرکی و وضعیت پرداخت‌ها، مشاهده کاربران و پاسخ به تیکت‌ها |
| `dubai_agent` | نماینده دبی | ثبت و به‌روزرسانی مراحل **۱ تا ۳** (دبی و حمل دریایی)، آپلود مدارک و مدیریت محموله |
| `transport_operator` | اپراتور حمل | ثبت و به‌روزرسانی مراحل **۳ تا ۶** (بندر تا تحویل)، تغییر وضعیت گمرکی و مدیریت ناوگان حمل |
| `customer` | مشتری | مشاهده و رهگیری سفارش‌های شخصی، دانلود مدارک، مدیریت پروفایل و ثبت تیکت پشتیبانی |

---

### 🚀 راهنمای نصب و اجرا

#### پیش‌نیازها
- **Node.js نسخه `22.18` یا بالاتر** (الزامی برای ماژول داخلی `node:sqlite` و اجرای TypeScript)
- **npm**

#### اجرای محیط توسعه

```bash
git clone https://github.com/Mhabib70/transport-app.git
cd transport-app
npm install
cp .env.example .env
npm run dev
```

سپس مرورگر را روی آدرس `http://localhost:3000` باز کنید.

#### ساخت و اجرای نسخه نهایی (Production)

```bash
npm run build
NODE_ENV=production npm start
```

---

### 🧪 داده‌های نمونه و اولین ورود به پنل مدیریت

دیتابیس در اولین اجرا به‌صورت خودکار با **۷ کاربر با تصاویر پروفایل واقعی** و **۵ سفارش خودروی لوکس** (تویوتا لندکروزر ۲۰۲۴، لکسوس LX600، بنز GLE 53 AMG، پورشه کاین توربو GT و رنج‌روور اتوبیوگرافی) مقداردهی می‌شود:

- **تست سریع پورتال مشتری (ورود تک‌کلیکی از صفحه ورود و پروفایل):**
  - `ali@example.com` (علی محمدی)
  - `sara@example.com` (سارا راد)
  - `amir@example.com` (امیرحسین کیانی)
- **ورود به پنل مدیریت (`admin@import.ir`):**
  - در اولین کلیک روی دکمه **«ورود به پنل مدیریت»**، پنجره **تنظیم اولیه رمز مدیر** باز می‌شود و می‌توانید رمز دلخواه خود (حداقل ۶ کاراکتر) را ثبت و ذخیره کنید.

</div>
