import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { updatePackageSchema } from "@/modules/packages/schemas";
import { getAdminPackage, updatePackage } from "@/modules/packages/service";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const idParsed = idSchema.safeParse(id);
    if (!idParsed.success) return NextResponse.json({ error: "Invalid package ID" }, { status: 400 });
    return NextResponse.json({ package: await getAdminPackage(idParsed.data) });
  } catch (error) { return toErrorResponse(error, "Unable to load package"); }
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
      return NextResponse.json({ error: "Invalid package ID" }, { status: 400 });
    }

    const parsed = updatePackageSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid package update payload" }, { status: 400 });
    }

    const result = await updatePackage(user.id, idParsed.data, parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error, "Unable to update package");
  }
}
