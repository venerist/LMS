import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { updateQuestionSchema } from "@/modules/questions/schemas";
import { getAdminQuestion, updateQuestion } from "@/modules/questions/service";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const idParsed = idSchema.safeParse(id);
    if (!idParsed.success) return NextResponse.json({ error: "Invalid question ID" }, { status: 400 });
    const question = await getAdminQuestion(idParsed.data);
    return NextResponse.json({ question });
  } catch (error) {
    return toErrorResponse(error, "Unable to load question");
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAdmin();
    const { id } = await context.params;
    const idParsed = idSchema.safeParse(id);
    if (!idParsed.success) {
      return NextResponse.json({ error: "Invalid question ID" }, { status: 400 });
    }

    const parsed = updateQuestionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid question update payload" }, { status: 400 });
    }

    const result = await updateQuestion(user.id, idParsed.data, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error, "Unable to update question");
  }
}
