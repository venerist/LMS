-- Add leading-column indexes for foreign keys identified by Supabase Advisor.
create index if not exists idx_admin_audit_logs_actor_user_id
  on public.admin_audit_logs (actor_user_id);
create index if not exists idx_exam_answers_question_id
  on public.exam_answers (question_id);
create index if not exists idx_exam_answers_question_option
  on public.exam_answers (question_id, selected_option_id);
create index if not exists idx_exam_attempts_package_id
  on public.exam_attempts (package_id);
create index if not exists idx_exam_package_questions_question_id
  on public.exam_package_questions (question_id);
create index if not exists idx_exam_package_versions_scoring_profile_id
  on public.exam_package_versions (scoring_profile_id);
create index if not exists idx_exam_packages_current_version_id
  on public.exam_packages (current_version_id);
create index if not exists idx_exam_packages_scoring_profile_id
  on public.exam_packages (scoring_profile_id);
create index if not exists idx_exam_results_scoring_profile_id
  on public.exam_results (scoring_profile_id);
create index if not exists idx_exam_results_user_id
  on public.exam_results (user_id);
create index if not exists idx_question_answer_keys_correct_option_fk
  on public.question_answer_keys (question_id, correct_option_id);
create index if not exists idx_questions_topic_id
  on public.questions (topic_id);
