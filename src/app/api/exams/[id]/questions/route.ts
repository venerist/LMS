import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { questionsQuerySchema, uuidParamSchema } from "@/modules/exams/schemas";
import { getAttemptQuestions } from "@/modules/exams/service";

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

    const exam = (await getAttemptQuestions(supabase, parsed.data.attemptId)) as {
      package_id?: string;
    };
    if (exam.package_id !== parsedId.data) {
      return NextResponse.json({ error: "Attempt unavailable" }, { status: 404 });
    }

    return NextResponse.json({ exam });
  } catch (error) {
    return toErrorResponse(error, "Unable to load exam questions");
  }
}
