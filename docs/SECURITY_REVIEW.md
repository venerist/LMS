# Security Review — LMS Internal

## Implemented controls
- Server-side Supabase Auth verification on protected routes.
- Admin/student role guards; role changes require admin authorization and audit.
- RLS and ownership checks for profiles, attempts, answers, and results.
- Answer keys and explanations are excluded from in-progress attempt question responses.
- Exam time, expiry, final submission, and scoring are controlled by RPC/database.
- Published package and scoring snapshots keep in-progress attempts consistent.
- Private question-media bucket and access-checked signed URLs.
- Admin question/package actions are audited without secrets.
- Next.js responses set `nosniff`, deny framing, restrict referrer details, and disable unused camera/microphone/geolocation permissions.
- App self-registration UI is closed; `/register` provides an internal-account notice, and Supabase public signups are disabled in project Auth settings.
- Admin invitation is server-only, origin-checked, assigns a student role after the admin action, and records an audit event.
- `20261227145328_internal_lms_access.sql` replaces entitlement gating with authenticated access to published packages and revokes access to the former empty commercial tables and webhook RPC.
- `20261227145801_internal_account_approval.sql` prevents new Auth users from receiving `student` automatically and restricts published package/subject/topic visibility to users with an assigned role.
- `20261227150617_remove_legacy_commercial_schema.sql` removes the inventoried empty commercial tables/types and retired webhook RPC. Verification confirmed the tables, enum types, and webhook RPC are absent.
- `20261227152821_internal_rpc_role_guards.sql` requires an active internal role inside the attempt/question/answer/submit/result `SECURITY DEFINER` RPCs. The functions remain executable by `authenticated` because Next.js calls them with the user session; a read-only SQL simulation confirmed roleless authenticated calls are rejected.
- `20261227153336_index_uncovered_foreign_keys.sql` adds leading-column indexes for the 12 foreign keys reported by Supabase Advisor. After applying it, the performance advisor no longer reports unindexed foreign keys. Its remaining unused-index findings are expected before the question bank and exam tables accumulate normal workload.

## Required Supabase configuration
- Keep public signups disabled in Supabase Auth and verify invited accounts complete the callback flow on the production origin.
- Keep redirect allowlists limited to the local and approved internal deployment origins.
- Provision only approved internal accounts and assign roles through trusted admin flows.
- `SUPABASE_SECRET_KEY` is configured in the ignored local `.env.local`; it remains server-only and must not be copied into client configuration or Git.

## Remaining risks / checks
- Per-user in-process limits cover exam start, answer save, submit, admin invitation, and CSV import. They are best-effort within a warm function instance.
- Run Node.js lint, typecheck, unit tests, integration/security/concurrency tests, and production build; Node/npm are not available on the current PATH.
- Verify RLS with an admin and two internal users, including cross-user attempt/result access.
- Configure Vercel WAF/edge rate limiting for login and exam mutations; in-process limits do not share state across serverless instances.
- Verify backups and perform a restore drill.
- Confirm no public or preview deployment is reachable by unapproved users.
- Keep CSV source data and answer keys out of Git and frontend bundles.
- Supabase's security advisor still reports leaked-password protection as disabled. The Auth provider dialog says this feature is available on Pro and above; no plan change was made. Enabling it can reject weak existing passwords at sign-in.
- The advisor continues to flag authenticated-callable `SECURITY DEFINER` functions because the session-based application intentionally calls these RPCs. Role and attempt-ownership guards are enforced inside the functions; review again if the app's RPC access pattern changes.
