import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { uuidParamSchema } from "@/modules/exams/schemas";
import { startExamAttempt } from "@/modules/exams/service";
import { userRateLimitResponse } from "@/lib/security/rate-limit";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase, user } = await requireApiUser();
    const limited = userRateLimitResponse({ userId: user.id, action: "exam-start", limit: 5, windowMs: 60_000 });
    if (limited) return limited;
    const { id } = await context.params;
    const parsedId = uuidParamSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid package ID" }, { status: 400 });
    }

    const attempt = await startExamAttempt(supabase, parsedId.data);
    return NextResponse.json({ attempt }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "Unable to start exam");
  }
}
