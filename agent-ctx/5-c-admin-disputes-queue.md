# Task 5-c — Admin Disputes Queue (vodda universal app)

Agent: admin-disputes frontend agent
Scope: /home/z/my-project/frontend/src/universal-app/features/admin/ (+ i18n fragment)
Constraints honored: no push, no deploy, no server restart, no test code.

## What was built

Admin disputes queue section for the in-app admin panel, modeled on
`AdminWithdrawalsSection` (same fetch/pagination/filter/sheet/error-state skeleton
and visual language).

## Files changed (line deltas)

1. `features/admin/api.ts` (+91 / -0)
   - `AdminDisputeRow` type (id, sessionId, openedBy, openedByRole, reason,
     description, status, resolution, refundAmount, compensation, teacherShare,
     handledBy, sessionTitle, openedByName, createdAt, updatedAt, session{id,title,price,status,scheduledAt}|null).
   - `parseDispute()` — tolerant parsing; `session_title` falls back to `session.title`;
     role normalized to "learner"|"teacher"; session only when `session.id > 0`.
   - `fetchAdminDisputes(runtime, status?, limit=30, offset=0)` → `AdminList<AdminDisputeRow>`
     (GET `/admin/disputes?status=&limit=&offset=` via `listFrom` envelope parsing).
   - `resolveAdminDispute(runtime, id, {resolution, refundAmount, compensation, teacherShare, reject})`
     → void (POST `/admin/disputes/:id/resolve`, snake_case body). Returns void on
     purpose — section refreshes the list after success (mirrors `processAdminWithdrawal`).

2. `features/admin/sections/AdminDisputesSection.tsx` (NEW, ~330 lines)
   - Filter chips: همه("") / در انتظار رسیدگی("open") / رسیدگی‌شده("resolved") / ردشده("rejected"); default "open".
   - Stat tiles: total in view (gold), pending on page (clay), "ترتیب عمل: رسیدگی ← اعمال" (olive).
   - Queue rows: session title, #id + faDateTime(created), status badge
     (open/in_review=gold, resolved=green, rejected=rose), reason label
     (غیبت استاد/غیبت قرآن‌آموز/کیفیت جلسه/درخواست بازگشت وجه/موضوع دیگر),
     session price (faToman) when session present, reporter line
     (opened_by_name + قرآن‌آموز/استاد). Row tap → detail Sheet.
   - Detail Sheet: reason headline + badges, KV rows (شناسه اعتراض، گزارش‌دهنده، جلسه، قیمت جلسه، تاریخ گزارش)،
     full description box; for open/in_review rows: teacher-absent preset button
     («الگوی غیبت استاد: بازگشت کامل + ۱۰٪ پاداش» → refund=price, compensation=round(price*10/100)),
     resolution textarea (maxLength 1000, min 3 chars validated), three money inputs
     prefilled 0 (بازگشت وجه به قرآن‌آموز / پاداش دلجویی پلتفرم / سهم استاد — digitsOnly +
     localizedDigits, inputMode numeric), compliance note (مبالغ دقیقاً همان چیزی هستند که به کیف پول‌ها اعمال می‌شود...),
     actions «ثبت تأیید و اعمال» (reject=false) / «رد ادعا» (reject=true), both behind
     confirmDialog (danger on reject). For resolved/rejected rows: read-only summary
     (پاسخ رسیدگی، مبلغ بازگشتی، کمک هزینه، سهم استاد، تاریخ رسیدگی).
   - After resolve: sheet closes + list refetch (`fetchRows(0,false)`).
   - Loading skeletons / AdminError with retry / AdminEmpty (shield icon) per AdminUI conventions.

3. `features/admin/AdminDashboardScreen.tsx` (+4 / -1 placement edits)
   - `AdminSectionKey` union: added `"disputes"` after `"withdrawals"`.
   - `SECTIONS`: added `{ key: "disputes", label: "اختلاف جلسات", description: "صف اعتراض‌های جلسات، رسیدگی و اعمال مالی", icon: "megaphone" }` right after withdrawals.
   - Import + render switch line `{section === "disputes" ? <AdminDisputesSection /> : null}` after withdrawals.

4. `features/admin/AdminUI.tsx` (+1)
   - `AdminTileIcon` union extended with `"megaphone"` (hub tile icon; Icon glyph already existed).

5. `i18n/fragments/session-lifecycle.ts` (+37)
   - Appended "صف اختلاف جلسات ادمین" block with all new Persian strings → English
     (اختلاف جلسات، در انتظار رسیدگی، رسیدگی‌شده-چip reuses existing، الگوی غیبت استاد…,
      money input labels, compliance note, confirm messages, empty-state text, etc.).
   - phrases.ts registration untouched (fragment already registered).
   - Reused existing translations instead of duplicating: همه، جزئیات، رسیدگی‌شده، ردشده،
     در حال ثبت…، قرآن‌آموز، استاد، جلسه بدون عنوان، نوع مشکل، غیبت استاد، کیفیت جلسه،
     درخواست بازگشت وجه، موضوع دیگر، در حال بررسی، مبلغ بازگشتی، کمک هزینه، سهم استاد، ترتیب عمل.

## Tab label added
«اختلاف جلسات» — placed immediately after «برداشت‌ها».

## API methods added
- `fetchAdminDisputes(runtime, status?, limit=30, offset=0): Promise<AdminList<AdminDisputeRow>>`
- `resolveAdminDispute(runtime, id, input): Promise<void>`
- (+ `AdminDisputeRow` type, `parseDispute`)

## Verification
- `npx tsc --noEmit -p .` → exit 0.
- `bun run lint` (eslint --max-warnings=0) → clean.

## Intentionally skipped
- No pending-count badge on the hub tab (allowed by task; no such pattern exists on admin hub tiles).
- `in_review` rows appear only under «همه» filter — the pending chip sends `status=open`
  only (backend takes a single status; per task guidance).
- `handled_by` not rendered (raw admin id, no name in contract).
- No local row mutation after resolve — full list refetch instead (rows must re-sort/
  re-filter server-side; matches task "After resolve: refresh list").
- Did not add an in_review filter chip (no backend multi-status filter).
