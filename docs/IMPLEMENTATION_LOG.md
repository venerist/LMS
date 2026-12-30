# Implementation Log — LMS Internal

## Current direction (2026-12-27)
- User changed the product scope from a commercial LMS to a private/internal LMS.
- `docs/BACKEND_ARCHITECTURE_BLUEPRINT.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/API_CONTRACT.md`, `docs/DATA_MODEL.md`, `docs/SECURITY_REVIEW.md`, `README.md`, and `PROJECT_NOTES.md` now describe the internal-only product.
- Removed payment/product/entitlement application routes and modules, checkout UI, product admin UI, Midtrans configuration, and payment-specific unit tests.
- Removed package free/premium toggles. All published packages are visible and startable by authenticated internal users.
- `/register` no longer signs users up and directs users to contact the administrator.
- Admin-only `/admin/users` now sends internal Auth invitations, assigns the approved `student` role server-side, and records the action in the admin audit log.
- Migration `20261227145328_internal_lms_access` was applied to Supabase LMS. It removes entitlement gating from the start flow and revokes application-level access to the old webhook/payment tables.
- Migration `20261227145801_internal_account_approval` was applied. New Auth users now receive a profile but no role; RLS and exam start require an approved internal role. Server guards reject users without an assigned role.
- Inventory before that migration showed 0 rows in `products`, `product_packages`, `payments`, `payment_webhook_events`, `subscriptions`, and `package_entitlements`.
- Explicit user approval was obtained for permanent cleanup. Migration `20261227150617_remove_legacy_commercial_schema` dropped the six empty commercial tables, two enum types, and retired Midtrans webhook RPC. Verification confirmed all are absent; the admin account remains and the database had no packages, attempts, or results to alter.
- Migration `20261227152821_internal_rpc_role_guards` was applied after the Supabase security advisor identified authenticated-callable `SECURITY DEFINER` RPCs. The four attempt/result RPCs now require an active `admin` or `student` role; authenticated execution remains because the session-based app calls these functions. Verification confirmed all four role guards are present and grants remain intact.
- A read-only SQL simulation with an authenticated identity that has no internal role confirmed all four protected RPCs reject the call before reading or changing attempt data.
- Migration `20261227153336_index_uncovered_foreign_keys` added indexes for the 12 foreign keys identified by Supabase Advisor. The post-migration performance advisor no longer reports unindexed foreign keys; it reports unused indexes, expected while the related tables have little or no workload.
- Added `SUPABASE_SECRET_KEY` as a server-only placeholder in `.env.example`; the matching local value is now configured in ignored `.env.local`.
- Configured the existing Supabase secret key in the ignored local `.env.local` via the dashboard copy control. Verified only its expected `sb_secret_` format and presence; the value was not printed or added to tracked files.
- Added global response headers to block MIME sniffing and framing, limit referrer detail, and disable unused camera/microphone/geolocation browser permissions.
- Checked the Email Auth provider settings. Leaked-password protection is off and marked Pro-plan-only; no billing or plan changes were made.

## Remaining work
- Per-user in-process rate limits now cover exam start, answer save, submit, admin user invitation, and question CSV import endpoints. These limits are best-effort within a warm server instance and do not replace deployment edge rules.
- Public signups are disabled in Supabase Auth project settings; Email Auth remains enabled for internal users.
- Configure and verify deployment edge rate limiting for auth and exam mutations.
- Set up observability, verify production Auth redirect allowlists, and confirm deployments cannot be used by unapproved users.
- Verify Supabase backups and complete a restore drill.
- Run typecheck, unit/integration/security/concurrency tests, and build when Node.js/npm are available.
- `SUPABASE_SECRET_KEY` is configured locally; keep it server-only and out of Git.
- Import reviewed question CSV at the end.


## Pre-deployment verification (2026-12-29)
- Confirmed env variable names in `src/lib/env.ts` and `.env.example` match Vercel Production (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY`).
- Confirmed `.gitignore` ignores `.env.local`, `*.csv`, `*.pdf`, and `*.zip`.
- Fixed TypeScript/webpack compilation issues:
  - Removed duplicate `NextResponse` import in `src/lib/security/rate-limit.ts`.
  - Fixed `option.option_label.charCodeAt(0)` in `src/app/(admin)/admin/questions/question-bank-client.tsx` (with bounds check).
  - Typed `cookiesToSet` with `CookieOptions` in `src/lib/supabase/server.ts` and `src/lib/supabase/update-session.ts`.
  - Added `src/app/not-found.tsx` to resolve Next.js 15 `_not-found` build trace `ENOENT`.
- Fixed missing empty `poin_e` column comma in `tests/unit/question-csv-import.test.ts` fixtures.
- Verified:
  - `npm run typecheck` (`tsc --noEmit`): passed (0 errors).
  - `npm run build` (`next build`): passed (25/25 static pages, 35 routes, middleware compiled).
  - Unit tests (`tests/unit/*.test.ts`): 16/16 passed via TypeScript compilation + `node --test`.

## Post-deploy cleanup (2026-12-29)
- Removed leftover `public.todos` connection-check query and placeholder cards from `src/app/page.tsx`.
- Updated `src/app/dashboard/page.tsx` to use `requireUser()` (preventing unhandled `INTERNAL_ACCESS_REQUIRED` 500 error for unapproved signed-in users and redirecting them cleanly to `/access-denied`) and replaced placeholder cards with working links to `/exams`, `/results`, `/admin/questions`, `/admin/packages`, and `/admin/users`.
