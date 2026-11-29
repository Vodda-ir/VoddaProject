# Task 5-b — Web transparency page (/transparency) + preview mocks (economic model, بند ۷)

Agent: 5-b (web transparency agent)
Scope: `frontend/src/app/transparency/**` (new), `frontend/src/lib/api.ts` (one method + one type), `frontend/src/components/web/sections.tsx` (footer link), `frontend/src/lib/server/preview-mock.ts` (extensions), `frontend/src/app/api/backend/[...path]/route.ts` (one whitelist line — allowed exception). `src/universal-app/` and `backend/` untouched. No push, no deploy, no dev-server restart, no test code.

## Summary of changes per file

### 1. `frontend/src/lib/api.ts`
- Exported new type `PlatformEconomics` (commission_percent, refund_full_hours, refund_half_hours, no_show_compensation_percent, withdrawal_review_hours, settlement_max_days, refund_tiers[]) placed right after `ListResponse`.
- Exported standalone `platformEconomics(): Promise<{ data: PlatformEconomics }>` placed after the `auth` helper; body is exactly `request<{ data: PlatformEconomics }>('/platform/economics', { cache: 'no-store' })` (server-safe: server BASE = `SERVER_API_URL || http://backend:3420/api/v1`, browser BASE = BFF `/api/backend`).

### 2. `frontend/src/app/api/backend/[...path]/route.ts` (whitelist only)
- `isPublicRequest` now includes: `if (method === 'GET' && path[0] === 'platform' && path[1] === 'economics' && path.length === 2) return true;` with a «بند ۷» comment, so logged-out visitors' BFF calls don't 401.

### 3. `frontend/src/app/transparency/page.tsx` (NEW, ~330 lines)
- Server component, async; zero client components. Mirrors `/content-policy` structure: `Nav` + `PublicPageHero` (kicker «شفافیت مالی», title «مدل اقتصادی و شفافیت وُدّا», icon "coins") + `main.public-container.public-content` + `.legal-layout` (`.legal-side` sidebar + `.legal-document` article of 6 `.legal-section`s with `.legal-index` Persian numerals) + `Footer`.
- Fetch: `let econ: PlatformEconomics | null = null; try { econ = (await platformEconomics()).data; } catch {}` then `const economics = econ ?? DEFAULT_ECONOMICS;` — hardcoded fallback 15/12/4/10/48/7 + the three refund tiers, so the page renders offline.
- Sections: (۱) کارمزد پلتفرم — big ۴۴px «۱۵٪» + explanation + one flex split bar (85% `--olive-600` labeled «۸۵٪ سهم استاد» / 15% `--sand-150` labeled «۱۵٪») with `role="img"` aria-label + dot legend + benchmark note box (italki/Verbling ۱۵٪، Preply تا ۳۳٪); (۲) سیاست لغو و بازگشت وجه — the three API `refund_tiers` rendered as rows (percent badge colored full/half/none, title from API, condition line derived from `min_hours_before` boundaries) + fixed fourth row «لغو توسط استاد → بازگشت ۱۰۰٪ وجه به قرآن‌آموز در هر شرایطی» (olive accent, Icon "shield") + hours mentioned from `refund_full_hours`/`refund_half_hours`; (۳) غیبت استاد و جبران — full refund + «پاداش دلجویی ۱۰٪ از سمت پلتفرم (اعتباری)» chips + bullets; (۴) تسویه و برداشت — `withdrawal_review_hours` ساعت / `settlement_max_days` روز کاری / بدون کارمزد برداشت / گزارش تسویهٔ ماهانه؛ (۵) امتیازدهی شفاف — three factor chips (کیفیت آموزش / رعایت وقت / تعامل و برخورد) + scale chips ۵ عالی … ۱ ناکافی + rules bullets; (۶) حق اعتراض — workflow chips «ثبت‌شده → در حال بررسی → تأیید یا رد با توضیح مدیریت» (chevronL arrows) + ledger traceability bullet.
- Ends with `.public-inline-cta` + `WebBtn href="/app" icon="arrowL"` «ورود به اپ» + muted `.legal-links-row` pills to `/content-policy` and `/terms`.
- All numerals Persian via `toFaDigits`; inline styles reuse the site tokens (`--olive-*`, `--sand-*`, `--ink*`); no emojis; accessible labels on the split bar.

### 4. `frontend/src/components/web/sections.tsx`
- Footer `legalLinks` array gained exactly: `['مدل اقتصادی و شفافیت', '/transparency'],`.

### 5. `frontend/src/lib/server/preview-mock.ts` (all inside `previewMockResponse`, guarded by `previewMockEnabled()`)
- New module state: `canceledMockSessions` Set; `mockReschedules`/`mockMovedSessions` Maps (`MockRescheduleProposal`); `mockDisputes` list + `mockDisputeSeq` (first id = 501); `MOCK_ECONOMICS` defaults object; `mockTokenRole(request)` helper (cookie/Authorization JWT payload role, same pattern as the GET /me branch).
- POST branches added: `teacher/sessions/:id/cancel` (marks canceled, returns mock session); `sessions/:id/reschedule` (stores proposal, `new_at` body value or next week +7d, `proposed_by` = token role or 'learner', returns mutated mock session); `sessions/:id/reschedule/respond` (accept=true moves session time via `mockMovedSessions`, clears proposal; reject clears); `sessions/:id/reschedule/withdraw` (clears); `sessions/:id/dispute` (id 501+, status "open", `opened_by_role` from token, pushed to shared list); `reviews` (returns id 601 + rating/quality_score/punctuality_score/interaction_score/text).
- GET branches added: `platform/economics` (MOCK_ECONOMICS); `teacher/settlement` (this_month gross 9,200,000 / commission −1,380,000 / net 7,820,000 / adjust 0; all_time 64,400,000 / −9,660,000 / 54,740,000 / adjust 150,000; withdrawals pending 3,000,000×1, paid 30d 8,000,000×2; review 48h; max 7d; wallet 2,400,000; generated_at now); `sessions/:id/refund-preview` (one branch: ≥12h → tier "full", 100%, refund = price, teacher_share/commission 0, title «بازگشت کامل وجه»; else tier "half", 50%, commission = price×15/100, teacher_share = remainder, title «بازگشت ۵۰٪ + سهم رزرو وقت استاد»); `sessions/:id/disputes` (filtered by session); `disputes?limit=30` (shared list, limit respected); `wallet/transactions` (role-aware ledger — teacher: «درآمد ناخالص جلسه …» earning / «کارمزد پلتفرم» commission / تعدیل / برداشت; learner: charge / session payment / «بازگشت وجه جلسهٔ لغوشده»).
- `mockTeacher()`: added `rating_breakdown: { quality: 4.9, punctuality: 4.7, interaction: 4.8, rated_factors: 41 }` (flows into teacher detail too).
- `mockSession()`: reads `mockMovedSessions` (accepted reschedule shifts `scheduled_at` + derived `local_*`), status becomes `canceled` after teacher cancel, and adds neutral `reschedule_new_at: null` / `reschedule_proposed_by: ''` / `reschedule_proposed_at: null` fields that populate from `mockReschedules` after a proposal.

## Verification
- `cd frontend && npx tsc --noEmit -p .` → **EXIT 0, zero errors** (final run; an earlier mid-session error in `src/universal-app/features/sessions/LearnerSessionsScreen.tsx` came from the parallel universal-app agent's in-flight `SessionReviewInput` change and was fixed by them; not from this task's files).
- Live SSR curl of `/transparency` was attempted but the sandbox frontend dev server (port 3421, which the root port-3000 proxy forwards ALL routes to per root `next.config.ts`) is not running in this sandbox session — `/`, `/content-policy` and every route return 500 through that proxy; `frontend/` has no local `node_modules` and symlink/installs are disallowed (AGENTS.md), so no separate verification instance could be started without violating the no-restart/no-install constraints. The page is structurally guaranteed SSR-only: async server component, no `'use client'`, no hooks/browser APIs; composed of the same server-rendered pieces as `/content-policy` plus `WebBtn` (already used by server-rendered `/about`) and pure utils; backend fetch is wrapped in try/catch with fallback constants.
- Temp artifacts of the verification attempt (process on :3431, `frontend/.next`) were removed; no dev server was touched or restarted.

## Notes for next agents
- `/transparency` footer entry + BFF whitelist are in place; backend must keep `GET /api/v1/platform/economics` public.
- Preview mock now covers economics/settlement/refund-preview/reschedule/disputes/three-factor reviews/wallet ledger — web panel pages that need these shapes can call through the existing BFF.
