import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { createSubjectSchema } from "@/modules/questions/schemas";
import { createSubject, listSubjects } from "@/modules/questions/service";

export async function GET() {
  try {
    await requireAdmin();
    const subjects = await listSubjects();
    return NextResponse.json({ subjects });
  } catch (error) {
    return toErrorResponse(error, "Unable to load subjects");
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireAdmin();
    const parsed = createSubjectSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }
    const subject = await createSubject(user.id, parsed.data);
    return NextResponse.json({ subject }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error, "Unable to create subject");
  }
}
