import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { saveAnswerSchema, uuidParamSchema } from "@/modules/exams/schemas";
import { saveExamAnswer } from "@/modules/exams/service";
import { userRateLimitResponse } from "@/lib/security/rate-limit";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    const limited = userRateLimitResponse({ userId: user.id, action: "exam-answer", limit: 120, windowMs: 60_000 });
    if (limited) return limited;
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid package ID" }, { status: 400 });
    }

    const parsed = saveAnswerSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const { data: attempt, error: attemptError } = await supabase.from("exam_attempts").select("package_id").eq("id", parsed.data.attemptId).maybeSingle();
    if (attemptError || !attempt || attempt.package_id !== parsedId.data) return NextResponse.json({ error: "Attempt unavailable" }, { status: 404 });

    const data = await saveExamAnswer(supabase, parsed.data);
    return NextResponse.json({ saved: true, data });
  } catch (error) {
    return toErrorResponse(error, "Unable to save answer");
  }
}
