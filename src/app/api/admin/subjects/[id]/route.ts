import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { createSubjectSchema } from "@/modules/questions/schemas";
import { deleteSubject, updateSubject } from "@/modules/questions/service";

const idSchema = z.string().uuid();

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin();
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    const parsed = createSubjectSchema.safeParse(await request.json().catch(() => null));
    if (!parsedId.success || !parsed.success) return NextResponse.json({ error: "Invalid subject update" }, { status: 400 });
    return NextResponse.json({ subject: await updateSubject(user.id, parsedId.data, parsed.data) });
  } catch (error) { return toErrorResponse(error, "Unable to update subject"); }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin();
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) return NextResponse.json({ error: "Invalid subject ID" }, { status: 400 });
    await deleteSubject(user.id, parsedId.data);
    return NextResponse.json({ success: true });
  } catch (error) { return toErrorResponse(error, "Unable to delete subject"); }
}
