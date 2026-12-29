# Data Model — LMS Internal

## Active tables
- `profiles`: user profile attached to `auth.users`.
- `user_roles`: `student` and `admin` roles.
- `subjects`, `topics`: content taxonomy.
- `questions`, `question_options`: reviewed content, option weights, import provenance, and human review state.
- `question_answer_keys`: protected answer key and explanation.
- `exam_packages`, `exam_package_questions`: package status, duration, composition, and ordering.
- `scoring_profiles`, `exam_package_versions`: immutable scoring and package configuration snapshots.
- `exam_attempts`, `exam_answers`: ownership-bound sessions and answer state.
- `exam_results`: server-calculated result snapshot.
- `admin_audit_logs`: traceability for privileged actions.

## Access model
There are no product, payment, subscription, or transaction entitlement tables in the active schema. Every authenticated internal user may start any published package. Draft and archived packages are not visible to learners.

## Scoring
Do not hardcode official question counts or cutoffs globally. Keep scoring rules versioned by profile/package. Current baseline: GENERAL/LOGIC correct = 5, incorrect/unanswered = 0; PRACTICAL uses reviewed per-option weights.

## Historical migration note
Older applied migrations created commercial tables. `20261227145328_internal_lms_access.sql` removes entitlement gating, `20261227145801_internal_account_approval.sql` restricts package visibility/start to approved internal roles, and `20261227150617_remove_legacy_commercial_schema.sql` removes the verified-empty commercial tables, types, and webhook RPC. Historical migration files remain so a fresh migration replay reaches the current internal-only schema.
