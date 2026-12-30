import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { getQuestionImportHistoryById } from "@/modules/questions/service";
import { buildImportErrorReportCsv } from "@/modules/questions/csv-import";

const idSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: "Invalid import ID" }, { status: 400 });
    }

    const record = await getQuestionImportHistoryById(parsedId.data);
    const errors = Array.isArray(record.error_report)
      ? (record.error_report as Array<{ rowNumber?: number; message: string }>)
      : [];
    const duplicates = Array.isArray(record.duplicate_report)
      ? (record.duplicate_report as Array<{ rowNumber?: number; reason: string }>)
      : [];

    const csv = buildImportErrorReportCsv(errors, duplicates);
    const safeName = record.filename.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.csv$/i, "");

    return new Response(`\uFEFF${csv}`, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeName || "import"}_error_report.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error, "Unable to download error report");
  }
}
