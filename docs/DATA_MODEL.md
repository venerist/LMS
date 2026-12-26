# Data Model

- `profiles`: public-facing user profile, keyed to `auth.users`.
- `user_roles`: student/admin role mapping.
- `subjects`, `topics`: content taxonomy.
- `questions`, `question_options`: question content visible to eligible learners.
- `question_answer_keys`: protected answer key and explanation.
- `exam_packages`, `exam_package_questions`: published exam composition and ordering.
- `subscriptions`, `package_entitlements`: premium access state.
- `exam_attempts`, `exam_answers`: immutable ownership-bound exam session and answer state.
- `exam_results`: server-calculated score snapshot.
- `admin_audit_logs`: traceability for privileged actions.

## Commercial notes
The current schema supports active subscriptions and package-specific grants. For a real payment integration, add a `payments` table with unique provider transaction identifiers and webhook event IDs. Payment state must be reconciled from verified provider notifications, not browser callbacks.

## Exam configuration
Do not hardcode the official question counts or cut-off thresholds globally. Configure package composition and a versioned scoring profile so the platform can support changes in official selection rules.
