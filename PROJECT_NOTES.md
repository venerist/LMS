# Learning Hub — LMS Internal

Learning Hub is a private LMS and assessment app for the owner and approved internal users.

## Domain
- Admin-managed subjects, topics, reviewed questions, and exam packages.
- Every authenticated internal user can access published packages.
- Answer keys stay server-side until a submitted result is allowed to show review.
- Server-side/database RPC determines exam timing, submission, and scoring.

## Access
- Public self-registration is closed in the application.
- Disable public signups in Supabase Auth and provision internal accounts through a trusted admin process.
- Keep admin/student roles, RLS, and owner checks active.

## Excluded scope
- No pricing, products, premium tiers, checkout, payments, subscriptions, or transaction-based entitlements.
- Historical database migrations may still contain retired commercial tables; do not use them for new code or data.

## Outstanding checks
- Confirm Supabase public signups are disabled.
- Apply and verify internal-access migration after review.
- Run typecheck, tests, build, and security checks with Node.js available.
- Import reviewed question CSV at the end.
