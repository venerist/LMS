import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "@/lib/errors/api-error";

export async function startExamAttempt(supabase: SupabaseClient, packageId: string) {
  const { data, error } = await supabase.rpc("start_exam_attempt", {
    p_package_id: packageId,
  });

  if (error) {
    throw new ApiError("Unable to start exam", 400, "START_ATTEMPT_FAILED");
  }
  return data;
}

export async function getAttemptQuestions(supabase: SupabaseClient, attemptId: string) {
  const { data, error } = await supabase.rpc("get_attempt_questions", {
    p_attempt_id: attemptId,
  });

  if (error) {
    throw new ApiError("Unable to load exam questions", 403, "ATTEMPT_UNAVAILABLE");
  }

  // Generate short-lived signed URLs for image-based questions strictly AFTER
  // get_attempt_questions has verified attempt ownership and active status.
  const exam = data as {
    questions?: Array<{ question_image_path?: string | null; question_image_url?: string | null }>;
  } | null;

  if (exam?.questions && exam.questions.some((q) => Boolean(q.question_image_path))) {
    const admin = createAdminClient();
    await Promise.all(
      exam.questions.map(async (q) => {
        if (!q.question_image_path || !q.question_image_path.startsWith("questions/")) return;
        const { data: signed } = await admin.storage
          .from("question-media")
          .createSignedUrl(q.question_image_path, 4 * 60 * 60);
        q.question_image_url = signed?.signedUrl ?? null;
      })
    );
  }

  return data;
}

export async function saveExamAnswer(
  supabase: SupabaseClient,
  params: { attemptId: string; questionId: string; optionId: string | null }
) {
  const { data, error } = await supabase.rpc("save_exam_answer", {
    p_attempt_id: params.attemptId,
    p_question_id: params.questionId,
    p_option_id: params.optionId,
  });

  if (error) {
    throw new ApiError("Unable to save answer", 400, "SAVE_ANSWER_FAILED");
  }
  return data;
}

export async function submitExamAttempt(supabase: SupabaseClient, attemptId: string) {
  const { data, error } = await supabase.rpc("submit_exam_attempt", {
    p_attempt_id: attemptId,
  });

  if (error) {
    throw new ApiError("Unable to submit exam", 400, "SUBMIT_ATTEMPT_FAILED");
  }
  return data;
}
