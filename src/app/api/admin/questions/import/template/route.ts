import { requireAdmin } from "@/lib/security/guards";
import { toErrorResponse } from "@/lib/errors/api-error";
import { CSV_TEMPLATE_CONTENT } from "@/modules/questions/csv-import";

export async function GET() {
  try {
    await requireAdmin();
    return new Response(`\uFEFF${CSV_TEMPLATE_CONTENT}`, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="question_import_template.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error, "Unable to download CSV template");
  }
}
