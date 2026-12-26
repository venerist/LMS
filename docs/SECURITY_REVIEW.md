# Security Review & Production Readiness — Learning Hub

**Last Updated:** 2026-12-27  
**Review Scope:** Phases 0–7 static design & code review (no live runtime pentest executed yet).

---

## 1. Security Controls Implemented

| Control | Implementation |
| --- | --- |
| Server-side identity verification | All protected routes call `supabase.auth.getUser()` via `requireApiUser()` / `requireAdmin()`. |
| Least-privilege RBAC | `student` and `admin` roles in `public.user_roles`; no self-update policy; `requireAdmin()` enforces admin routes. |
| Answer key isolation | `question_answer_keys`, `questions`, `question_options`, and `exam_package_questions` are revoked from `anon`/`authenticated`. Learner RPC `get_attempt_questions` omits answer keys and explanations. |
| RPC privilege hardening (`0007`) | `PUBLIC` and `anon` `EXECUTE` revoked on all `SECURITY DEFINER` and trigger functions; `can_access_package` revoked from `authenticated` to prevent probing other users' entitlements. |
| Version snapshot immutability (`0007`) | `get_attempt_questions`, `save_exam_answer`, `submit_exam_attempt`, and `get_exam_result` read `exam_package_versions.question_snapshot` when `package_version_id` is set. |
| Exam concurrency & expiry | `save_exam_answer` locks `exam_attempts` `FOR SHARE`; `submit_exam_attempt` locks `FOR UPDATE` and is idempotent; both enforce server-side `expires_at > now()`. |
| Secret isolation | `SUPABASE_SECRET_KEY` and `MIDTRANS_SERVER_KEY` are only accessed through `getServerEnv()` with `typeof window !== "undefined"` guards. |
| Payment integrity | Order amount/currency sourced exclusively from `public.products`; webhook checks SHA-512 signature (`timingSafeEqual`), exact integer-IDR amount, currency, idempotency key (including `fraud_status`), valid state transitions, and revokes entitlements on refund/chargeback. |
| Audit logging | Admin question, subject, topic, and package mutations call `logAdminAction()` without sensitive payloads. |
| CSRF & rate-limit helpers | Added `src/lib/security/origin.ts` and `src/lib/security/rate-limit.ts` (edge WAF recommended for distributed enforcement). |

---

## 2. Static Audit Findings Fixed in Phase 7

1. **Default `PUBLIC` RPC execution:** PostgreSQL grants `EXECUTE` to `PUBLIC` by default; `0007_production_hardening.sql` revokes `PUBLIC`/`anon` on all functions and revokes `authenticated` on `can_access_package`.
2. **Live package edit affecting in-progress attempts:** `get_attempt_questions`, `save_exam_answer`, `submit_exam_attempt`, and `get_exam_result` previously read live `exam_package_questions`; updated in `0007` to use `exam_package_versions.question_snapshot` when present.
3. **Concurrent save/submit race:** Added `FOR SHARE` row lock to `save_exam_answer` in `0007`.
4. **Midtrans `gross_amount` rounding bug:** Replaced `Math.round(Number(...))` with strict regex/integer equality (`matchesExactIdrAmount`) so values like `"99000.49"` are rejected.
5. **Midtrans `event_key` collision on `capture`:** Added `fraud_status` to `event_key` so `capture/challenge` → `capture/accept` is processed rather than dropped as duplicate.
6. **Out-of-order payment webhook regression:** Added `canTransitionPaymentStatus()` so delayed `pending`/`expire` webhooks cannot downgrade `paid` or resurrect `refunded`/`chargeback`.

---

## 3. Known Issues & Remaining Risks Register

| Severity | Item | Mitigation / Action Required |
| --- | --- | --- |
| **High (Blocker)** | No runtime execution performed | Install Node.js 20.9+, run `npm install`, `npm run lint`, `npm run typecheck`, unit tests, and `npm run build`. |
| **High (Blocker)** | Migrations `0001`–`0007` untested against live PostgreSQL | Apply sequentially in a disposable Supabase project and verify RLS with Student A, Student B, and Admin accounts. |
| **Medium** | Distributed rate limiting not active | Configure Vercel Firewall / WAF rate-limit rules on `/login`, `/api/exams/*/start`, `/api/exams/*/answer`, `/api/exams/*/submit`, and `/api/payments/checkout`. |
| **Medium** | Multi-step admin question option replacement is non-transactional | Wrap option/key replacement in a PostgreSQL RPC if concurrent admin edits become likely. |
| **Medium** | `Origin` check helper not yet wired globally | Wire `isAllowedOrigin()` into cookie-authenticated mutation routes if cross-origin browser access becomes a concern. |
| **Medium** | Midtrans Snap token creation not yet connected | Connect server-side Snap API call only after sandbox credentials are configured and tested. |
| **Low** | Student exam-taking UI & result dashboard UI | Build frontend pages consuming `/api/exams/*` and `/api/results/*`. |
| **Low** | `[id]` package match in `/api/exams/[id]/{questions,answer,submit}` | RPCs enforce ownership/question membership, but adding an explicit `attempt.package_id === id` check adds defense-in-depth. |

---

## 4. Production Deployment Checklist

- [ ] Node.js 20.9+ toolchain verified: `npm run lint`, `npm run typecheck`, unit tests, and `npm run build` all pass.
- [ ] Migrations `0001_initial_schema.sql` through `0007_production_hardening.sql` applied to staging and production Supabase projects in order.
- [ ] RLS & RPC isolation verified with two student users, one admin, and anonymous requests.
- [ ] Concurrency tests run (duplicate save, duplicate submit, save during submit, save after expiry).
- [ ] Load test performed at expected peak concurrent exam volume; Vercel region co-located with Supabase region.
- [ ] Supabase Auth Site URL, redirect URLs, email verification, and password recovery templates configured for production domain.
- [ ] Separate env vars configured in Vercel (Development / Preview / Production); zero secret keys prefixed with `NEXT_PUBLIC_`.
- [ ] Midtrans sandbox end-to-end test passed (forged signature rejected, replay ignored, mismatch rejected, refund revokes entitlement) before enabling `MIDTRANS_IS_PRODUCTION=true`.
- [ ] Vercel Firewall / WAF rate limiting and error monitoring/logging enabled.
- [ ] Automated Supabase backups enabled and restore drill successfully verified.
- [ ] Privacy policy and terms of service published before commercial launch.
