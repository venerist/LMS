import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { saveAnswerSchema, uuidParamSchema } from "@/modules/exams/schemas";
import { saveExamAnswer } from "@/modules/exams/service";

export async function PUT(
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

    const parsed = saveAnswerSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const data = await saveExamAnswer(supabase, parsed.data);
    return NextResponse.json({ saved: true, data });
  } catch (error) {
    return toErrorResponse(error, "Unable to save answer");
  }
}
