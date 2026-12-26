import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { getExamResultForUser } from "@/modules/results/service";

const idSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase } = await requireApiUser();
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid attempt ID" }, { status: 400 });
    }

    const result = await getExamResultForUser(supabase, parsedId.data);
    return NextResponse.json({ result });
  } catch (error) {
    return toErrorResponse(error, "Unable to load exam result");
  }
}
