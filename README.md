# Learning Hub — Starter Project

Commercial-oriented LMS starter built with Next.js App Router, TypeScript, Supabase and Vercel.

## Included
- Next.js app skeleton and dashboard landing page
- Supabase SSR client helpers
- Protected exam API route examples
- PostgreSQL schema, indexes, RLS policies and exam RPC functions
- Premium entitlement model (subscriptions + package access)
- Environment template and staged implementation guide

## Important scope
This is a secure-oriented starter, not a finished commercial platform. Payment gateway callbacks, production email flows, complete admin UI, question import pipeline, audit dashboards, and load testing remain implementation tasks. Do not launch paid access until payment webhook verification and entitlement reconciliation are implemented and tested.

## Requirements
- Node.js 20.9+
- Supabase project
- Vercel account
- GitHub repository

## Local setup
1. Create a Supabase project.
2. Run `supabase/migrations/0001_initial_schema.sql` in the Supabase SQL Editor (or use Supabase CLI migrations).
3. Copy `.env.example` to `.env.local` and fill in the Supabase URL and publishable key.
4. Install and run:

```bash
npm install
npm run dev
```

5. Create a user through Supabase Auth. A `profiles` row is created automatically.
6. To create an admin, use the SQL Editor with a trusted operator account:

```sql
insert into public.user_roles (user_id, role)
values ('AUTH_USER_UUID', 'admin')
on conflict (user_id) do update set role = excluded.role;
```

Never expose the service-role/secret key to the browser. This starter does not require it for ordinary user flows.

## Deploy to Vercel
1. Push the repository to GitHub.
2. Import it into Vercel.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or publishable key) to the required Vercel environments.
4. Set the Supabase Auth Site URL and redirect URLs to your production domain.
5. Deploy.

## Exam scoring
The database stores answer selections separately from answer keys. The browser never receives answer-key rows. Submission is handled by a database function which locks the attempt, checks ownership and deadline, calculates berbagai kategori pembelajaran scores, and finalizes the attempt in one transaction.

Scoring assumptions in this starter:
- GENERAL and LOGIC: correct = 5, incorrect/unanswered = 0.
- PRACTICAL: option points are stored per option (1–5); unanswered = 0.
- The configured package contains a fixed snapshot of questions.
- This schema is a technical implementation baseline; confirm the official year's rules, question mix, thresholds and special-form rules before publishing a real exam.

## Security checklist before production
- Review every RLS policy against real user roles.
- Keep answer keys inaccessible to authenticated client roles.
- Keep admin writes behind server-side authorization and database policy.
- Add rate limiting/WAF protection to login, start, answer and submit routes.
- Add idempotent, signature-verified payment webhooks before selling premium plans.
- Add audit logs for admin actions and entitlement changes.
- Add backup/restore tests and database migration review.
- Add automated tests for concurrent submits, expiry, duplicate answers and cross-user access.
- Perform load tests at expected concurrent exam volume.
- Configure Supabase Auth email templates, password recovery and production redirect URLs.

## Suggested next steps
See `docs/IMPLEMENTATION_PLAN.md` for staged delivery.
