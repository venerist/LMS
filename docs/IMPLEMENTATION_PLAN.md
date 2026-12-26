# Implementation Plan

## Phase 0 — Foundation
- Create Supabase and Vercel projects.
- Apply schema migration.
- Configure Auth URLs and email templates.
- Add environment variables.
- Verify RLS with two normal users and one admin.

Acceptance: user A cannot read or modify user B's profile, attempts, answers, results or entitlements.

## Phase 1 — Authentication and roles
- Build login, registration, email verification and password reset.
- Build admin-only server guards.
- Add admin audit events for role and content changes.
- Do not allow users to self-assign admin roles.

Acceptance: all protected pages and APIs reject anonymous users; student cannot access admin functions.

## Phase 2 — Question bank
- Build admin CRUD for subjects, topics, questions and options.
- Add CSV import with validation and preview.
- Publish questions only after required fields and answer key are reviewed.
- Add image upload validation and private/public storage policy as appropriate.

Acceptance: student can fetch only published content; answer key is never returned by student APIs.

## Phase 3 — assessment exam engine
- Build package configuration and fixed question order.
- Start attempt through `start_exam_attempt`.
- Fetch questions only for the authenticated attempt and package.
- Save answer via `save_exam_answer`.
- Build server-authoritative expiry and submit.
- Add recovery after refresh and network interruption.

Important: add a dedicated `get_attempt_questions` RPC or server query that validates attempt ownership and returns only question text/options. Never join answer keys into this response.

Acceptance: reload preserves answers; expired attempts cannot accept new answers; cross-user access fails; duplicate submit is safe.

## Phase 4 — Scoring and result
- Verify official scoring configuration per selection year.
- Keep score rules versioned by exam package or scoring profile.
- Add per-subject result breakdown and answer review.
- Reveal explanations only after submission if the package setting allows it.

Acceptance: scoring tests cover correct, incorrect, unanswered and PRACTICAL weighted choices.

## Phase 5 — Premium and payments
- Add product/plan catalog and checkout session creation.
- Integrate payment provider from server only.
- Verify webhook signature, amount, currency, order ID and final payment status.
- Make webhook processing idempotent.
- Grant entitlements only after verified successful payment.
- Reconcile pending/failed/refunded/chargeback states.
- Never trust a client redirect as proof of payment.

Acceptance: forged webhook, replayed webhook and client-side premium flag cannot grant access.

## Phase 6 — Production readiness
- Add rate limiting for auth, start, answer, submit and checkout.
- Add observability and error reporting.
- Configure backups and test restoration.
- Run concurrency/load tests using realistic question and answer volume.
- Review database indexes and query plans.
- Set Vercel production environment and custom domain.
- Run security review and privacy policy/terms review.

## Suggested delivery order
1. Auth + RLS
2. Admin question bank
3. Exam package
4. assessment engine
5. Scoring and result
6. Premium entitlement
7. Payment integration
8. Analytics and leaderboard

Do not start with leaderboard or gamification. The exam engine, correctness of scoring, and security of question keys are the product's core.
