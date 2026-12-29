import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { createTopicSchema } from "@/modules/questions/schemas";
import { deleteTopic, updateTopic } from "@/modules/questions/service";

const idSchema = z.string().uuid();

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin();
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    const parsed = createTopicSchema.safeParse(await request.json().catch(() => null));
    if (!parsedId.success || !parsed.success) return NextResponse.json({ error: "Invalid topic update" }, { status: 400 });
    return NextResponse.json({ topic: await updateTopic(user.id, parsedId.data, parsed.data) });
  } catch (error) { return toErrorResponse(error, "Unable to update topic"); }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin();
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) return NextResponse.json({ error: "Invalid topic ID" }, { status: 400 });
    await deleteTopic(user.id, parsedId.data);
    return NextResponse.json({ success: true });
  } catch (error) { return toErrorResponse(error, "Unable to delete topic"); }
}
