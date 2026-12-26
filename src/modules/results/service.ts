import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/errors/api-error";

export async function getExamResultForUser(
  supabase: SupabaseClient,
  attemptId: string
) {
  const { data, error } = await supabase.rpc("get_exam_result", {
    p_attempt_id: attemptId,
  });

  if (error) {
    throw new ApiError("Result unavailable", 404, "RESULT_UNAVAILABLE");
  }
  return data;
}

export async function listResultHistoryForUser(
  supabase: SupabaseClient,
  userId: string,
  params: { page?: number; pageSize?: number } = {}
) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await supabase
    .from("exam_results")
    .select(
      "attempt_id, total_score, correct_count, answered_count, subject_breakdown, calculated_at",
      { count: "exact" }
    )
    .eq("user_id", userId)
    .order("calculated_at", { ascending: false })
    .range(from, to);

  if (error) {
    throw new ApiError("Unable to load result history", 500, "DB_ERROR");
  }

  return {
    items: data ?? [],
    page,
    pageSize,
    total: count ?? 0,
  };
}
