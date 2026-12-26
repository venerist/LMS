import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { submitAttemptSchema, uuidParamSchema } from "@/modules/exams/schemas";
import { submitExamAttempt } from "@/modules/exams/service";

export async function POST(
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

    const parsed = submitAttemptSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const result = await submitExamAttempt(supabase, parsed.data.attemptId);
    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error, "Unable to submit exam");
  }
}
