# Learning Hub — LMS Internal

Private LMS and exam simulation app for the owner and approved internal users. Built with Next.js App Router, TypeScript, Supabase Auth/Postgres/Storage, and Vercel.

The active product has no pricing, premium tier, checkout, payment, subscription, or transaction-based entitlement features. All published exam packages are available to authenticated internal users.

## Requirements
- Node.js 20.9+
- Supabase project
- Vercel account for deployment

## Local setup
1. Set up the Supabase project and apply migrations in timestamp order.
2. Copy `.env.example` to `.env.local` and configure the Supabase URL, publishable key, and server-only secret key used by admin operations.
3. Install dependencies and run `npm run dev`.
4. In Supabase Auth, turn off public signups. Configure the local Site URL and add `http://localhost:3000/auth/callback` to Redirect URLs; add the deployed callback URL for each approved app origin.
5. An admin can invite internal accounts at `/admin/users`. The application `/register` page does not permit self-registration.
6. Confirm the admin role is assigned only by a trusted admin process.

Never expose the Supabase secret/service key to the browser.

## Question bank and CSV

Admins manage the question bank at `/admin/questions`: subjects/topics, question content, options, answer keys, human review, CSV preview/import, and private question images. Source categories map TWK → GENERAL, TIU → LOGIC, and TKP → PRACTICAL. Only `TERVERIFIKASI` questions can be published; PRACTICAL publication requires all five option weights.

CSV uses `sumber_file, nomor, kategori, soal, opsi_a..opsi_e, kunci, pembahasan, poin_a..poin_e, status, catatan`. Keep source files and answer keys out of Git and frontend bundles. Do not upload source PDF/ZIP or run OCR. Import the reviewed CSV at the end.

## Packages, exams, and results

Admins compose packages at `/admin/packages`. Every published package is available to any authenticated internal user. Attempts use a server-authoritative timer and persist answers for resume. Scoring is server-side and versioned. The current baseline is GENERAL/LOGIC correct = 5, incorrect/unanswered = 0; PRACTICAL uses human-entered option weights. Verify any official year-specific scoring rules before using them.

Question image files use private `question-media` Storage; signed URLs are created only after attempt access is verified. Results are available at `/results` and explanations follow each package's setting.

## Deployment and production readiness

Use `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and server-only `SUPABASE_SECRET_KEY` as needed. Set Auth callback URLs for each environment. Before internal production use, run lint, typecheck, unit/integration/security/concurrency tests, build, RLS checks, backup/restore drill, and smoke tests.

See [the internal backend blueprint](docs/BACKEND_ARCHITECTURE_BLUEPRINT.md), [implementation plan](docs/IMPLEMENTATION_PLAN.md), [data model](docs/DATA_MODEL.md), [API contract](docs/API_CONTRACT.md), and [security review](docs/SECURITY_REVIEW.md).
