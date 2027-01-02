import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { addQuestionsToPackage } from "@/modules/packages/service";

const idSchema = z.string().uuid();
const bodySchema = z.object({
  questionIds: z.array(z.string().uuid()).min(1).max(200),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAdmin();
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid package ID" }, { status: 400 });
    }

    const parsedBody = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsedBody.success) {
      return NextResponse.json({ error: "Invalid questionIds payload" }, { status: 400 });
    }

    const result = await addQuestionsToPackage(
      user.id,
      parsedId.data,
      parsedBody.data.questionIds
    );
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error, "Unable to add questions to package");
  }
}
