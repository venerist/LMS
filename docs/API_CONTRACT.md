# API Contract — LMS Internal

Routes return JSON. Errors follow `{ error: string, code?: string }` with generic messages where needed. All routes are authenticated except the Auth callback. Admin routes require role `admin`. There are no payment, product, checkout, or webhook APIs.

## Learner and exam endpoints

| Method | Endpoint | Auth | Request | Response | Errors |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/api/exams` | User | — | `{ packages[] }` (published packages visible to internal users) | `401`, `500` |
| `POST` | `/api/exams/[id]/start` | User | Package UUID | `{ attempt: { id, package_id, package_version_id, started_at, expires_at, status, server_time } }` | `400`, `401`, `500` |
| `GET` | `/api/exams/[id]/questions?attemptId=` | Attempt owner | Package UUID and attempt UUID | Exam questions/options without answer keys | `400`, `401`, `403` |
| `PUT` | `/api/exams/[id]/answer` | Attempt owner | `{ attemptId, questionId, optionId: UUID | null }` | `{ saved: true }` | `400`, `401` |
| `POST` | `/api/exams/[id]/submit` | Attempt owner | `{ attemptId }` | Server-calculated result | `400`, `401` |
| `GET` | `/api/results` | User | `page`, `pageSize` (max 50) | `{ items[], page, pageSize, total }` | `400`, `401`, `500` |
| `GET` | `/api/results/[id]` | Owner / Admin | Attempt UUID | Result summary and permitted review | `400`, `401`, `404` |

## Admin endpoints

| Method | Endpoint | Auth | Request | Response | Errors |
| --- | --- | --- | --- | --- | --- |
| `GET`, `POST` | `/api/admin/subjects` | Admin | Subject query / `{ code, name }` | Subject collection / created subject | `400`, `401`, `403`, `409` |
| `GET`, `POST` | `/api/admin/topics` | Admin | Topic query / `{ subject_id, name, slug }` | Topic collection / created topic | `400`, `401`, `403`, `409` |
| `GET`, `POST` | `/api/admin/questions` | Admin | Pagination/filter / question + options | Question collection / created question | `400`, `401`, `403` |
| `GET`, `PUT` | `/api/admin/questions/[id]` | Admin | Question UUID and update payload | Question with admin-only key / updated status | `400`, `401`, `403`, `404` |
| `POST` | `/api/admin/questions/import` | Admin | JSON `{ csv, dryRun, mode?: "strict" \| "partial", filename? }` or `multipart/form-data` (`file`, `dryRun`, `mode`, max 5 MB `.csv`) | Full metrics (`totalRows`, `validCount`, `invalidCount`, `duplicateCount`, `importedCount`, `status`, `importId`, `errors[]`, `duplicates[]`, `preview[]`) | `400`, `401`, `403`, `422`, `429` |
| `GET` | `/api/admin/questions/import/template` | Admin | — | Downloadable UTF-8 CSV template (`question_import_template.csv`) | `401`, `403` |
| `GET` | `/api/admin/questions/import/history` | Admin | `page`, `pageSize` (max 50) | Paginated import history records | `400`, `401`, `403` |
| `GET` | `/api/admin/questions/import/history/[id]/errors` | Admin | Import history UUID | Downloadable CSV error & duplicate report | `400`, `401`, `403`, `404` |
| `GET`, `POST` | `/api/admin/packages` | Admin | Pagination / package metadata and `questions[]` | Package collection / created version | `400`, `401`, `403` |
| `GET`, `PUT` | `/api/admin/packages/[id]` | Admin | Package UUID and update | Package / new version id | `400`, `401`, `403`, `404` |
| `GET` | `/api/admin/users` | Admin | Pagination and optional role | Internal users with roles | `400`, `401`, `403` |
| `POST` | `/api/admin/users` | Admin | `{ email }` | `{ user_id, role: "student", invited: true }` | `400`, `401`, `403`, `409`, `500` |

## Auth

Login, email confirmation callback, password recovery, and reset are supported. Application self-registration is closed. Public signups must also be disabled in Supabase Auth settings.
