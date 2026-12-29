import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { submitAttemptSchema, uuidParamSchema } from "@/modules/exams/schemas";
import { submitExamAttempt } from "@/modules/exams/service";
import { userRateLimitResponse } from "@/lib/security/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    const limited = userRateLimitResponse({ userId: user.id, action: "exam-submit", limit: 10, windowMs: 60_000 });
    if (limited) return limited;
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid package ID" }, { status: 400 });
    }

    const parsed = submitAttemptSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const { data: attempt, error: attemptError } = await supabase.from("exam_attempts").select("package_id").eq("id", parsed.data.attemptId).maybeSingle();
    if (attemptError || !attempt || attempt.package_id !== parsedId.data) return NextResponse.json({ error: "Attempt unavailable" }, { status: 404 });

    const result = await submitExamAttempt(supabase, parsed.data.attemptId);
    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error, "Unable to submit exam");
  }
}
