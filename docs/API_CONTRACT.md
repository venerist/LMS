# API Contract — Learning Hub Backend

All routes live under `src/app/api/` and return JSON. Errors follow `{ error: string, code?: string }` with generic messages to prevent information leakage.

## Authentication & Authorization Legend
- **User**: Authenticated Supabase user validated server-side via `supabase.auth.getUser()` (`requireApiUser()`).
- **Admin**: Authenticated user with `role = 'admin'` in `public.user_roles` (`requireAdmin()`).
- **Webhook**: Server-to-server callback verified via constant-time SHA-512 signature (`MIDTRANS_SERVER_KEY`).

---

## Learner & Exam Endpoints

| Method | Endpoint | Auth | Request / Query | Response | Errors |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/exams` | User | — | `{ packages: Array<{ id, title, description, duration_seconds, is_free, show_explanation_after_submit, published_at, has_access }> }` | `401`, `500` |
| `POST` | `/api/exams/[id]/start` | User | Path `id`: package UUID | `201 { attempt: { id, package_id, package_version_id, started_at, expires_at, status, server_time } }` | `400`, `401`, `500` |
| `GET` | `/api/exams/[id]/questions?attemptId=` | User | Path `id`: package UUID; Query `attemptId`: UUID | `{ exam: { attempt_id, package_id, started_at, expires_at, server_time, questions[] } }` (excludes answer keys/explanations; includes `selected_option_id`) | `400`, `401`, `403` |
| `PUT` | `/api/exams/[id]/answer` | User | Path `id`: package UUID; Body `{ attemptId, questionId, optionId: UUID \| null }` | `{ saved: true, data: true }` | `400`, `401` |
| `POST` | `/api/exams/[id]/submit` | User | Path `id`: package UUID; Body `{ attemptId }` | `{ result: { attempt_id, total_score, correct_count, answered_count, subject_breakdown, status } }` (idempotent) | `400`, `401` |

## Results Endpoints

| Method | Endpoint | Auth | Request / Query | Response | Errors |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/results` | User | Query `page`, `pageSize` (max 50) | `{ items[], page, pageSize, total }` | `400`, `401`, `500` |
| `GET` | `/api/results/[id]` | User (owner) / Admin | Path `id`: attempt UUID | `{ result: { attempt_id, package_id, status, total_score, correct_count, answered_count, subject_breakdown, calculated_at, show_explanation, review[] } }` | `400`, `401`, `404` |

## Payment Endpoints

| Method | Endpoint | Auth | Request | Response | Errors |
| --- | --- | --- | --- | --- | --- |
| `POST` | `/api/payments/checkout` | User | Body `{ productId: UUID }` (price read from DB) | `201 { payment: { id, order_id, amount_idr, currency, status, created_at }, product, gatewayConfigured }` | `400`, `401`, `404`, `500` |
| `POST` | `/api/payments/webhook` | Webhook | Midtrans payload (`order_id`, `status_code`, `gross_amount`, `signature_key`, `transaction_status`, optional `transaction_id`, `fraud_status`, `currency`) | `{ handled: true, duplicate: boolean, ignored?: boolean, status?: string }` | `400`, `401`, `404`, `500`, `503` |

## Admin Endpoints

| Method | Endpoint | Auth | Request / Query | Response | Errors |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/admin/subjects` | Admin | — | `{ subjects[] }` | `401`, `403`, `500` |
| `POST` | `/api/admin/subjects` | Admin | `{ code, name }` | `201 { subject }` | `400`, `401`, `403`, `409` |
| `GET` | `/api/admin/topics` | Admin | Query `subjectId?` | `{ topics[] }` | `400`, `401`, `403` |
| `POST` | `/api/admin/topics` | Admin | `{ subject_id, name, slug }` | `201 { topic }` | `400`, `401`, `403`, `409` |
| `GET` | `/api/admin/questions` | Admin | Query `page`, `pageSize` (max 100), `status?`, `subjectId?` | `{ items[], page, pageSize, total }` (no answer keys in list) | `400`, `401`, `403` |
| `POST` | `/api/admin/questions` | Admin | Question + `options[]` + `correct_option_label` (required when publishing) | `201 { question, options }` | `400`, `401`, `403` |
| `PUT` | `/api/admin/questions/[id]` | Admin | Path `id`: UUID; partial question update | `{ id, status }` | `400`, `401`, `403`, `404`, `409` |
| `POST` | `/api/admin/questions/import` | Admin | `{ csv, dryRun: boolean }` (imports as `draft`) | `{ dryRun, validCount, errorCount, errors[], preview[], importedIds[] }` | `400`, `401`, `403` |
| `GET` | `/api/admin/packages` | Admin | Query `page`, `pageSize` (max 100) | `{ items[], page, pageSize, total }` | `400`, `401`, `403` |
| `POST` | `/api/admin/packages` | Admin | Package metadata + `questions[]` | `201 { package, version_id }` | `400`, `401`, `403` |
| `PUT` | `/api/admin/packages/[id]` | Admin | Path `id`: UUID; partial package update | `{ id, status, version_id }` | `400`, `401`, `403`, `404` |
| `GET` | `/api/admin/users` | Admin | Query `page`, `pageSize` (max 100), `role?` | `{ items[], page, pageSize, total }` | `400`, `401`, `403` |
