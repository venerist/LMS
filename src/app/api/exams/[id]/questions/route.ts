import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { questionsQuerySchema, uuidParamSchema } from "@/modules/exams/schemas";
import { getAttemptQuestions } from "@/modules/exams/service";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase } = await requireApiUser();
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid package ID" }, { status: 400 });
    }

    const url = new URL(request.url);
    const parsed = questionsQuerySchema.safeParse({
      attemptId: url.searchParams.get("attemptId"),
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const exam = await getAttemptQuestions(supabase, parsed.data.attemptId) as {
      package_id?: string;
      questions?: Array<{ question_image_path?: string | null; question_image_url?: string | null }>;
    };
    if (exam.package_id !== parsedId.data) return NextResponse.json({ error: "Attempt unavailable" }, { status: 404 });
    if (exam && Array.isArray(exam.questions) && exam.questions.some((question) => question.question_image_path)) {
      const storage = createAdminClient().storage.from("question-media");
      const signedPaths = await Promise.all(exam.questions.map(async (question) => {
        const path = question.question_image_path;
        if (!path) return null;
        if (!path.startsWith("questions/")) return null;
        const { data, error } = await storage.createSignedUrl(path, 4 * 60 * 60);
        return error ? null : data.signedUrl;
      }));
      exam.questions = exam.questions.map((question, index) => ({
        ...question,
        question_image_url: signedPaths[index],
      }));
    }
    return NextResponse.json({ exam });
  } catch (error) {
    return toErrorResponse(error, "Unable to load exam questions");
  }
}
