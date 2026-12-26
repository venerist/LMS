export type AppRole = "student" | "admin";
export type ExamStatus = "draft" | "published" | "archived";
export type AttemptStatus = "in_progress" | "submitted" | "expired";
export type EntitlementStatus = "active" | "expired" | "revoked";
export type QuestionStatus = "draft" | "published" | "archived";

export interface Profile {
  id: string;
  display_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  user_id: string;
  role: AppRole;
  created_at: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
}

export interface Topic {
  id: string;
  subject_id: string;
  name: string;
  slug: string;
}

export interface ExamPackage {
  id: string;
  title: string;
  description: string | null;
  duration_seconds: number;
  is_free: boolean;
  status: ExamStatus;
  published_at: string | null;
  created_at: string;
}

export interface ExamAttempt {
  id: string;
  user_id: string;
  package_id: string;
  status: AttemptStatus;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  created_at: string;
}

export interface ExamResult {
  attempt_id: string;
  user_id: string;
  total_score: number;
  correct_count: number;
  answered_count: number;
  calculated_at: string;
}
