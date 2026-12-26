import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { csvImportRequestSchema } from "@/modules/questions/schemas";
import { importQuestionsFromCsv } from "@/modules/questions/service";

export async function POST(request: Request) {
  try {
    const { user } = await requireAdmin();
    const parsed = csvImportRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid CSV import request" }, { status: 400 });
    }

    const result = await importQuestionsFromCsv(
      user.id,
      parsed.data.csv,
      parsed.data.dryRun
    );
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error, "Unable to process CSV import");
  }
}
